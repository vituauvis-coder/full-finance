# Fase 5.2 — Divergência jan/2027 (diagnóstico)

**Homologação:** cashFlow · jan/2027 — 29/31 dias OK; gaps nos dias **1** e **15** (entradas previstas).

## Causa raiz

A API usava `data.userGains` **bruto** em `buildMonthDayMapTyped`.  
A **Carteira web** (`WalletTriPanel.tsx`) usa `walletGains = gainsWithSyntheticExpectedSplits(...)`, que delega a `filterGainsInPeriod` / `filterGainRowsForListPeriod` em `@motor/dinheiro/gain-list-period.js`.

Para meses **após o último lançamento gravado** da série (Salário, VR, etc.), o motor **projeta** ocorrências mensais (`projectedGainRow`) quando:

- há ≥ 3 meses com linha na série;
- categoria permite projeção (`gainCategoryAllowsFutureProjection`);
- não é estorno de empréstimo folha finito; etc.

Janeiro/2027 é típico desse recorte: entradas previstas existem na web, mas não existiam como linhas persistidas no bundle — só após projeção.

**Não era:** migração, mutação do bundle read-only, nem bug em `buildMonthDayMapTyped` em si.

**Era:** preparação de entradas **inconsistente** com a superfície homologada (Carteira).

## Correção

`calendarWalletGains()` — mesmo pipeline que `WalletTriPanel` — alimenta mapa anual/mensal e `dayDetail` (cashFlow).

Arquivo: `platform/finance-canonical/src/frentes/calendar/calendarWalletGains.ts`.

## Regressão

Testes sintéticos em `finance-calendar-read-presentation.test.js` (séries Salário/VR, virada 2026→2027, vista anual, extrato).

Revalidar homologação browser: jan/2027 deve fechar 31/31 com a web.

**Deploy:** aguardando aprovação (checkpoint local apenas).