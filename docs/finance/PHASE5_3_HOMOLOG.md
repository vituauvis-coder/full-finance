# Fase 5.3 — Plano de homologação (Carteira)

## Pré-requisitos

- Backend local ou develop com rota `wallet/read-only` + `npm run test:finance-canonical` e `test:finance-read-only` verdes.
- Sessão autenticada (Millena ou fixture de homolog).

## Backend automatizado

```bash
npm run build:finance-canonical
npm run test:finance-canonical
npm run test:finance-read-only   # inclui smoke wallet + paridade slices vs presentation
node --test platform/tests/motor/dinheiro/finance-wallet-read-presentation.test.js
```

## Web × API (browser)

Para cada competência **Nov/2026**, **Dez/2026**, **Jan/2027**:

1. Abrir `/dinheiro/carteira?...` com mesmo `period` / ano.
2. `GET /api/finance/wallet/read-only?period=month-N&civilYear=YYYY&throughDay=D`.
3. Conferir:
   - `accountBalance.total` e `availableCash.total` = KPIs web / presentation.
   - Contagem de grupos e `displayCash` por instituição.
   - `summaryStats.monthInvoices` vs faturas do mês na web.
   - Facets crédito: limite e fatura ≠ somados em `availableCash`.
   - Investimentos: facet presente, caixa do grupo não duplica patrimônio investido.

## Apple (após aprovação integração)

- Checkpoint Swift com DTO + store remoto.
- Simulator iPhone 17, develop ou stub local.
- Paridade visual Figma C.6 — sem alterar DS.
- Regressão: Resumo, Entradas, Saídas, Cofrinhos, Calendário (UI + testes unitários).
- MockEngine só em build de desenvolvimento.

## Critérios de aceite

- [ ] 3 competências homologadas Web × API.
- [ ] Testes CI verdes (canonical + read-only + wallet motor).
- [ ] Apple remoto sem zeros falsos em erro.
- [ ] Sem mutações financeiras durante consultas (auditoria HTTP).

**Status:** contrato implementado localmente — homolog browser e integração Apple **pendentes de aprovação para deploy/merge**.