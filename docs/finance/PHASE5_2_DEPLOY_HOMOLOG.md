# Fase 5.2 Calendário — deploy, rollback e homologação

**Status:** plano apenas — **não executar deploy** até sign-off pós-backend.

## Pré-requisitos

1. Merge do branch `feat/finance-canonical-5a-ledgers` (ou PR equivalente) em `develop`.
2. `npm run build:finance-canonical` no pipeline CI verde.
3. Nenhuma migration (esta entrega não altera schema).

## Deploy (quando autorizado)

1. Push `develop` → Railway (mesmo fluxo Cofrinhos 5.1).
2. Confirmar health do backend e versão do bundle `platform/dist/finance-canonical/index.mjs` no artefato.
3. Smoke autenticado:
   - `GET /api/finance/calendar/read-only?period=month-12&civilYear=2026&detailDay=1`
   - Comparar um dia com Carteira web (entrada/saída + fatura).
   - Repetir `semantics=cashSaldo` em dia com movimento liquidado vs pendente.

## Rollback

1. Reverter deploy Railway para revisão anterior (`develop` commit anterior).
2. Endpoint ausente ou versão antiga — Apple continua mock/local até nova homologação.
3. Sem rollback de banco (read-only, sem DDL).

## Homologação autenticada (checklist)

- [ ] Dez/2026 — paridade heatmap dia a dia com web
- [ ] `throughDay` — corte em mês corrente vs fechado
- [ ] Rateio aceito / pendente / recusado no `detailDay`
- [ ] Parcela, fatura vencimento, pagamento fatura (`cashSaldo`)
- [ ] Aporte cofrinho, gasto `paidFromCofrinho`, viagem no extrato
- [ ] Estorno empréstimo folha fora de `filterGainsAsIncome`
- [ ] Usuário household vs outsider (isolamento no bundle)
- [ ] Fingerprint DB inalterado após N consultas calendar

## Fora de escopo desta homologação

- TD-29 / próximos compromissos (5.2.1)
- Swift / SwiftUI
- Escrita financeira