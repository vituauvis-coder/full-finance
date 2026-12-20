# Fase 5.2 Calendário — deploy, rollback e homologação

**Status develop:** publicado **20 dez 2026** — homologação autenticada **pendente**.

## Revisões develop

| Papel | SHA | Notas |
|-------|-----|-------|
| **Anterior (`origin/develop`)** | `9bd7511` | Doc publish pós TZ / viagem RO |
| **Publicado** | `fa36378` | `GET /api/finance/calendar/read-only` v1 |
| Rollback imediato | `9bd7511` | Pré-calendário 5.2 |
| Rollback funcional | `e7f4a71` / `8b4c621` | Referência fases anteriores |

**Host:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.

### Publicação

```text
# Worktree feat/finance-canonical-5a-ledgers (preserva working tree do repo principal)
git push origin fa36378:develop
```

## Pré-deploy (20 dez 2026 — fa36378)

| Verificação | Resultado |
|-------------|-----------|
| Diff vs `origin/develop` (`9bd7511…fa36378`) | 12 ficheiros; **sem** migrations, `.env`, credenciais ou SQL |
| `npm run build:finance-canonical` | OK (137 módulos) |
| `npm run build:front` | OK |
| `npm run test:finance-canonical` | **50/50** (presentation v2, cofrinhos, equivalência, TZ) |
| `npm run test:finance-read-only` | **7/7** (incl. calendar + fingerprint mutação) |
| `finance-calendar-read-presentation.test.js` | **8/8** |
| Contratos Resumo/Entradas/Saídas/Cofrinhos | Sem alteração de código nos builders homologados; regressões cobertas pelos testes acima |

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
git push origin 9bd7511:develop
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