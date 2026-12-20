# Fase 5.2 Calendário — deploy, rollback e homologação

**Status develop:** publicado **20 dez 2026** — re-homologação jan/2027 após `9735343`.

## Revisões develop

| Papel | SHA | Notas |
|-------|-----|-------|
| **Publicado** | `9735343` | Fix `calendarWalletGains` (projeção entradas = Carteira) |
| Rollback imediato | `3d4f29d` | Calendário v1 sem projeção (regressão jan/2027) |
| Rollback anterior | `9bd7511` | Pré-calendário 5.2 |
| Histórico | `fa36378` | Primeiro deploy endpoint calendário |
| Rollback funcional | `e7f4a71` / `8b4c621` | Referência fases anteriores |

**Host:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.

### Publicação

```text
# Worktree feat/finance-canonical-5a-ledgers (preserva working tree do repo principal)
git push origin fa36378:develop
```

## Pré-deploy (20 dez 2026 — `9735343`)

| Verificação | Resultado |
|-------------|-----------|
| Diff vs `origin/develop` (`3d4f29d…9735343`) | 7 ficheiros — só `calendarWalletGains` + testes/docs |
| `npm run build:finance-canonical` | OK (138 módulos) |
| `npm run build:front` | OK |
| `finance-calendar-read-presentation.test.js` | **14/14** (projeção jan/2027, extrato, ano, sem duplicar dez) |
| `npm run test:finance-canonical` | **50/50** |
| `npm run test:finance-read-only` | **7/7** |
| Projeção × persistido | Motor `appendProjectedGainsInRange` + testes `gain-list-period` / calendário |
| cashSaldo × previsto | Heatmap usa `walletGains`; `balanceEnd` / `totalInSettled` só liquidados (`getCashBalanceDaySnapshot`) |

## Smoke pós-deploy (sem sessão)

| Rota | Esperado | Observado (20 dez 2026) |
|------|----------|-------------------------|
| `GET /api/health` | 200 | 200 `ok/db/front` |
| `GET /` | 200 | 200 |
| `GET /api/data/core/read-only` | 401 | 401 |
| `GET /api/finance/presentation/read-only?...` | 401 | 401 |
| `GET /api/finance/cofrinhos/read-only` | 401 | 401 |
| `GET /api/finance/calendar/read-only?...` | 401 | 401 |
| Consultas calendar repetidas (3×) | 401 estável | 401 ×3 |

## Rollback develop

```text
git push origin 3d4f29d:develop
```

Confirmar no painel Railway que o deploy ativo referencia o SHA desejado após o build Nixpacks.

## Homologação autenticada

Procedimento e checklist (sem valores pessoais em git): [PHASE5_2_HOMOLOG_WEB_API.md](./PHASE5_2_HOMOLOG_WEB_API.md).

Competências: **Nov/2026**, **Dez/2026**, **Jan/2027**.

**Bloqueio Apple:** integração Swift aguarda homolog assinada + aprovação explícita.

## Fora de escopo

- TD-29 / próximos compromissos (5.2.1)
- Escrita financeira
- Integração `FinanceCalendarScreen` remota