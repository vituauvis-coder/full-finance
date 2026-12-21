# Fase 5.6 — Gráficos e fluxos (proposta backend)

Espelho da proposta Apple: [PHASE5_6_FLOW_API_PROPOSAL.md](file:///Users/millenasantos/Desktop/MeuMundoApple/Docs/PHASE5_6_FLOW_API_PROPOSAL.md)

**Status:** proposta **aprovada** (20 dez 2026) — implementação local em [PHASE5_6_BACKEND_DELIVERY.md](./PHASE5_6_BACKEND_DELIVERY.md) (**sem deploy**).

Rota: `GET /api/finance/flux/read-only` v1. Motores: `platform/.../fluxSeries.ts`, `fluxExpenseBreakdown.ts` (web reexporta).

Testes: `npm run test:finance-flux`, bloco flux em `test:finance-read-only`, `platform/tests/front/flux-expense-breakdown.test.js`.

Fase 5.5 encerrada — ver [PHASE5_5_HOMOLOG_FINAL.md](./PHASE5_5_HOMOLOG_FINAL.md).