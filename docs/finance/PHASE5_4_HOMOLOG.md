# Fase 5.4 — Plano de homologação (Faturas e parcelas)

## Pré-requisitos

- Rota `GET /api/finance/invoices/read-only` no backend local/worktree.
- `npm run build:finance-canonical` executado.
- Sessão autenticada para testes HTTP (401 ≠ homologação financeira).

## Backend automatizado (checkpoint local)

| Suíte | Esperado |
|-------|----------|
| `finance-invoices-read-presentation.test.js` | verde (fixtures sintéticas) |
| `npm run test:finance-canonical` | regressão verde |
| `npm run test:finance-read-only` | inclui invoices + fingerprint |
| `finance-wallet-read-presentation.test.js` | regressão 5.3 |

Cenários cobertos nos testes de motor:

- Fatura **parcial** — `invoicePayment` misto na mesma fatura (não por bruto≠aberto/rateio).
- Parcela **6×** — índice no mês (dez/2026 e jan/2027) e cronograma 6 entradas.
- **Assinatura** no cartão — `subscriptionOnCard`, parcela efetiva 1.
- Paridade **bundles** e linhas vs `presentation/read-only` v2.
- **Rateio** ACCEPTED — gross/net no bundle e na compra.
- KPI `monthInvoices` ≡ carteira read-only.

## Web × API (browser) — após deploy develop

Para Nov/Dez 2026 e Jan/2027:

1. Saídas → faturas do mês (mesmo `period` / `civilYear`).
2. `GET /api/finance/invoices/read-only?...` com sessão.
3. Conferir totais por cartão, compras, estados e parcelas vs UI web.

## Apple

Integração autorizada **somente** após aprovação explícita do usuário (deploy develop + DTO Swift).

## Critérios de aceite (fase 5.4 local)

- [x] Diagnóstico e proposta API documentados.
- [x] Rota e motor implementados localmente.
- [x] Testes motor + read-only (fingerprint).
- [ ] Homolog browser develop — status fatura pós `fbd3c57` ([checklist](./PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md)).
- [ ] Apple remoto (aguarda aprovação).