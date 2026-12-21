# Fase 5.5 — Homologação final Web × API (backend)

**Develop:** `05eeaaa` (motor `9abe354`) · **Rollback:** `4c6f292`  
**Data de aprovação titular:** 21 dez 2026 · **Sem PII neste documento.**

## Resultado autenticado

| Competência | Lançamentos | Saldos diários | Observações |
|-------------|-------------|----------------|-------------|
| **Nov/2026** | **49/49** | **20/20** | Sem timeout |
| **Dez/2026** | **29/29** | **12/12** | Status fixas preservados |
| **Jan/2027** | **12/12** | **7/7** | Dia **15** (projeção) OK |

## Critérios transversais

| Critério | Resultado |
|----------|-----------|
| Identificadores únicos (nov+dez+jan) | **90/90** |
| Contradições de pagamento | **Nenhuma** |
| `pending` / `status` / `liquidated` / `cashOutPaySlot` | Semântica homologada (`4c6f292` + perf corrigido) |
| Faturas, Cofrinhos, entradas previstas | Preservados |
| Contrato `calendar/read-only` v2 + `includeLedger=1` | Homologado |

## Escopo liberado

- **Integração Apple** — Extrato remoto via ledger canônico (autorizado nesta aprovação).

## Fora de escopo (até nova aprovação)

- Escrita financeira, Fase 5.6, produção, novas otimizações de motor.

## Referências

- [PHASE5_5_POST_DEPLOY_REHOMOLOG.md](./PHASE5_5_POST_DEPLOY_REHOMOLOG.md)
- [PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md](./PHASE5_5_PERF_REGRESSION_DIAGNOSIS.md)
- [PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md](./PHASE5_5_LEDGER_LIQUIDATED_SEMANTICS.md)