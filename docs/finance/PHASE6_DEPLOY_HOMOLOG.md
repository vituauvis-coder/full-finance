# Fase 6 — Homolog develop (sem deploy nesta rodada)

**Aguardar revisão titular** antes de merge/publicação em develop.

## Estabilização pós-revisão (6.1–6.3)

Correções consolidadas **sem** nova refatoração estrutural:

| Área | Correção |
|------|----------|
| Monetário | `parseCanonicalMoneyString` — ponto decimal canônico; sem ×100 |
| Competência | `webPeriodToPresentationApiQuery` — UI `month-0…11` → API `month-1…12` só na fronteira |
| Cache/hook | Invalidação → refetch; geração stale descartada; `retry` com `bypassCache`; validação `meta` |
| Listas | `merge*FromStore` preserva display canônico; ações usam `resolvePersisted*ForAction`; chips com `movementListFiltersAffectSummary` |

Checkpoint Git: commit `phase6-stabilization` sobre `7588df4` (6.3). Testes: `npm run test:phase6` (27 front + 51 canônico + 11 read-only).

## Ativar flags no browser (titular / QA)

```js
localStorage.setItem('finance.web.presentation.resumo', '1');
localStorage.setItem('finance.web.presentation.entradas', '1');
localStorage.setItem('finance.web.presentation.saidas', '1');
location.reload();
```

Rollback por superfície: remover uma chave ou `'0'`.

## Testes locais (rodada 6.3)

```bash
cd ~/full-finance/.worktrees/finance-core-read-only
npm run test:phase6
# Requer PG embutido para:
npm run test:finance-read-only
```

## Checklist homolog manual (develop)

| # | Caso |
|---|------|
| 1 | Nov/Dez/2026 e Jan/2027 — KPIs Resumo com flag vs sem flag (Δ=0 com facetas default) |
| 2 | Entradas — contagem lista = API ledger; badge «casa» em linha do parceiro |
| 3 | Saídas — totais chips = `summaryTotal` / buckets |
| 4 | Após criar/editar entrada — refresh invalida cache; sem dados zerados em erro de rede |
| 5 | Logout + outro usuário — sem vazamento de presentation cache |
| 6 | PF-101 / PF-102 — **permanecem pendentes** (não marcar homologados) |

## Deploy develop (quando aprovado)

1. Merge worktree → `develop` (titular).
2. Smoke `GET /api/finance/presentation/read-only?period=month-12&civilYear=2026` 200 autenticado.
3. Rollback: desligar flags no CDN/build `VITE_*=0` ou revert commit por checkpoint (`6.1` / `6.2` / `6.3`).