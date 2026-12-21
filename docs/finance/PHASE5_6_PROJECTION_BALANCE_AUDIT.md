# Fase 5.6 — Auditoria: saldo projetado 2027 e `sumProjectedGainsForCalendarMonth`

**Escopo:** verificação pontual pré-Apple — **sem alteração de motor** nesta entrega.

## 1. Duas pernas em `balanceEnd` (`chart-month-balance.js`)

```
fetchYearChartBalanceSeries(civilYear, now, fetchBalance, userGains, …)
```

Para cada mês civil `mo`:

| Condição | Cálculo | Regra de entradas |
|----------|---------|-------------------|
| `mo.end <= hoje` | `fetchBalance(mo.start, mo.end)` | API 5.6: `computeWalletSaldoThroughCivilDay` + **`calendarWalletGains`** → `gainsWithSyntheticExpectedSplits` / `filterGainsInPeriod` (**homologado** 5.2–5.5) |
| `mo.end > hoje` | Saldo em hoje + loop `projected += inc - out` | `inc = sumProjectedGainsForCalendarMonth(mo, **userGains brutos**)` |

### O que `sumProjectedGainsForCalendarMonth` faz

```4:10:motor/dinheiro/projected-gains.js
export function sumProjectedGainsForCalendarMonth(mo, userGains) {
    let sum = 0;
    for (const t of userGains || []) {
        const d = movementDateToJsDate(t.date);
        if (d >= mo.start && d <= mo.end) sum += Number(t.amount) || 0;
    }
    return sum;
}
```

- Inclui linhas cuja **data civil** cai no mês (incl. `referenceOnly: true` se existir linha com data naquele mês).
- **Não** chama `appendProjectedGainsInRange` / `filterGainRowsForCivilYear` — **não** materializa séries Salário/VR **não persistidas**.

### Regra oficial homologada (calendário / carteira / extrato)

- `calendarWalletGains` → `gainsWithSyntheticExpectedSplits` → `filterGainsInPeriod` + `buildSyntheticExpectedSplitGainsRows` + projeção de série (`gain-list-period.js`, `filterGainRowsForCivilYear`).

Teste motor que evidencia a lacuna (sintético, sem PII):

`platform/tests/motor/dinheiro/projected-gains-chart-balance.test.js`

## 2. Formação do saldo projetado 2027 (visão conceitual)

Para mês **futuro** relativo a `now` (ex. Jun/2027 com `now` em Dez/2026):

| Componente | Fonte | Inclui benefício / VR / série? |
|------------|-------|--------------------------------|
| **Base** | Saldo wallet em **hoje** | Caixa real + regras conta principal; ganhos do dia via `calendarWalletGains` |
| **+ Receitas mês a mês** | `sumProjectedGainsForCalendarMonth` | Só linhas **datadas** no mês; **não** projeção automática de série |
| **− Despesas mês a mês** | `sumOutflowsProjectedForCalendarMonth` | Parcelas cartão/empréstimo futuras, recorrência indefinida, cash-out civil; rateio líquido |

**Benefícios (VR, etc.):** entram no trecho wallet se categorizados e projetados via `filterGainsInPeriod`; no trecho **só `sumProjectedGains`**, só se houver **linha com data** naquele mês (ou `referenceOnly` persistido).

**Por que homolog 5/5 pode coincidir mesmo assim**

- Meses 2027 já **encerrados** em relação a `now` na sessão de teste → perna **wallet** (regra completa).
- Linhas `referenceOnly` / futuras já **gravadas** no banco para 2027.
- Diferença abaixo do limiar de comparação amostral.

## 3. Conclusão e correção pontual proposta (não implementada)

| Classificação | Trecho wallet (`mo.end <= hoje`) | Trecho projeção futura (`sumProjectedGains` + ganhos brutos) |
|---------------|----------------------------------|-------------------------------------------------------------|
| vs regra oficial | **Alinhado** | **Lacuna potencial** para séries não persistidas |

**Correção mínima sugerida** (aguarda aprovação — **pode alterar** `balanceEnd` futuros):

Em `buildBalanceEndSeries` (`financeFluxReadPresentation.ts`), passar a `fetchYearChartBalanceSeries` uma lista de ganhos equivalente à projeção do painel, por exemplo:

```typescript
const gainsForBalanceProj = gainsWithSyntheticExpectedSplits({
    period: CIVIL_YEAR_PERIOD,
    civilYear,
    gains: gainsRaw,
    expenses,
    accounts,
    splitBundle: data.expenseSplitRequests,
    now
});
// usar gainsForBalanceProj no 4º argumento em vez de gains brutos
```

Paridade com legado: `gainsForBalanceProj` em `reports.js` (totais expandidos antes de `sumProjectedGainsForCalendarMonth`).

**Não** é refatoração arquitetural — uma troca de array na chamada já existente.

**Gate:** re-homologar Jan/Jun/Dez 2027 `balanceEnd` se valores mudarem.

## 4. Integração Apple

- Consumir **`balanceEnd` da API** (já homologado Web × API na perna wallet).
- Se a correção acima for aprovada e publicada, Apple herda o mesmo contrato sem lógica paralela.
- Ver [PHASE5_6_APPLE_INTEGRATION_GATE.md](./PHASE5_6_APPLE_INTEGRATION_GATE.md).