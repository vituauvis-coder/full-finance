# Fase 5.4 — Encerramento (Faturas e parcelas)

**Status:** ✅ **Homologação final aprovada** (20 dez 2026) — Millena.

## Resultado

- **Web × API × Apple:** paridade de **montantes** (14 faturas Nov/Dez 2026 + Jan/2027, `7c30ec3`) e de **status** após correção `fbd3c57` (cabeçalho ↔ Extrato no due civil + `cashOutConfirmedPeriods`).
- **Develop Railway:** `fbd3c57` (motor) + `de915b1` (documentação deploy); anterior imediato `dc19a53`.
- **Contrato:** `GET /api/finance/invoices/read-only` **v2** (`db11b49`+); ressalvas estruturais endereçadas na re-homologação estrutural.

## Artefatos

| Item | Local |
|------|--------|
| Diagnóstico | [PHASE5_4_INVOICES_DIAGNOSIS.md](./PHASE5_4_INVOICES_DIAGNOSIS.md) |
| Matriz | [PHASE5_4_EQUIVALENCE_MATRIX.md](./PHASE5_4_EQUIVALENCE_MATRIX.md) |
| API | [PHASE5_4_API_PROPOSAL.md](./PHASE5_4_API_PROPOSAL.md) |
| Status fatura | [PHASE5_4_INVOICE_STATUS_DIVERGENCE_DIAGNOSIS.md](./PHASE5_4_INVOICE_STATUS_DIVERGENCE_DIAGNOSIS.md) |
| Homolog | [PHASE5_4_HOMOLOG_WEB_API.md](./PHASE5_4_HOMOLOG_WEB_API.md), [PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md](./PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md) |
| Deploy / rollback | [PHASE5_4_DEPLOY_HOMOLOG.md](./PHASE5_4_DEPLOY_HOMOLOG.md) |
| Apple | `MeuMundoApple` — [PHASE5_4_APPLE_INTEGRATION.md](file:///Users/millenasantos/Desktop/MeuMundoApple/Docs/PHASE5_4_APPLE_INTEGRATION.md) |

## Critérios de aceite (recall)

- Motores oficiais para bruto/líquido, parcelas, assinaturas, rateios, estornos fora do bucket fatura.
- `cashOutConfirmedPeriods` como fonte de confirmação; cabeçalho agregado = todas as linhas no due do mês.
- Read-only; sem mutação de registros; sem deploy produção nesta fase.

## Próximo passo

- **Fase 5.5 — Extrato completo** — [PHASE5_5_EXTRATO_DIAGNOSIS.md](./PHASE5_5_EXTRATO_DIAGNOSIS.md). Implementação backend após revisão da proposta; Apple depois da homologação backend.