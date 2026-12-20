# Fase 5.3 Carteira — deploy, rollback e homologação

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.  
**Data:** 20 dez 2026

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| **Publicado** | `38697b7` | ressalvas: arredondamento de faturas, `facetKinds`, fuso `America/Recife` |
| Homolog autenticada | `a6bfa69` | Web × API aprovada com ressalvas |
| Rollback imediato | `006b465` | develop anterior (calendário `9735343` + docs) |
| Contrato inicial | `8b96613` | API v1 aprovada, antes dos gates de teste |

## Pré-deploy

| Verificação | Resultado |
|-------------|-----------|
| `npm run build:finance-canonical` | OK |
| `npm run build:front` | OK |
| wallet presentation | **11/11** |
| `test:finance-canonical` | **50/50** |
| `test:finance-read-only` | **8/8** |

## Smoke pós-deploy (sem sessão)

| Rota | Esperado | Observado |
|------|----------|-----------|
| `GET /api/health` | 200 | 200 `ok/db/front` |
| `GET /` | 200 | 200 |
| `GET /api/data/core/read-only` | 401 | 401 |
| `GET /api/finance/presentation/read-only?...` | 401 | 401 |
| `GET /api/finance/cofrinhos/read-only` | 401 | 401 |
| `GET /api/finance/calendar/read-only?...` | 401 | 401 |
| `GET /api/finance/wallet/read-only?...` (Nov/Dez/Jan) | 401 | 401 |
| `GET /api/trips/read-only` | 401 | 401 |
| wallet repetido 3× | 401 estável | 401 ×3 |

401 **não** é homologação financeira.

## Rollback develop

```text
git push origin 006b465:develop
```

## Homologação autenticada

**Aprovada** em `a6bfa69` para Nov/2026, Dez/2026 e Jan/2027. Ressalvas registadas em [PHASE5_3_HOMOLOG_WEB_API.md](./PHASE5_3_HOMOLOG_WEB_API.md) e corrigidas em `38697b7`. Sem valores pessoais em git.

**Apple:** integração C.6 remota em curso; validação final Simulator pendente. Sem escrita, sem produção, sem Fase 5.4.
