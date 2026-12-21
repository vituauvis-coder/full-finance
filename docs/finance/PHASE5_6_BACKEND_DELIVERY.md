# Fase 5.6 — Gráficos e fluxos (entrega backend local)

**Status:** implementação local concluída — **aguardando aprovação titular** (sem deploy Railway, sem Swift, sem 5.7, sem escrita).  
**Branch / worktree:** `feat/finance-canonical-5a-ledgers` em `full-finance/.worktrees/finance-core-read-only`  
**Data:** 20 dez 2026

Proposta aprovada com condições: [PHASE5_6_FLOW_READ_ONLY_PROPOSAL.md](./PHASE5_6_FLOW_READ_ONLY_PROPOSAL.md) (espelho Apple).

---

## 1. Contrato v1

| Item | Valor |
|------|--------|
| Rota | `GET /api/finance/flux/read-only` |
| Auth | Sessão (`requireAuth`); 401 sem usuário |
| Transação | `withReadOnlyTransaction` — sem mutação de dados |
| `meta.version` | **1** |
| `meta.semantics` | `fluxChart` |
| `readOnlyMeta.readOnly` | `true` |

### Query

| Parâmetro | Obrigatório | Default | Notas |
|-----------|-------------|---------|--------|
| `scope` | não | `year` | `year` \| `month` |
| `civilYear` | não | ano corrente | inteiro |
| `period` | sim se `scope=month` | — | ex. `month-12` |
| `throughDay` | não | fim do mês / hoje (mês corrente) | só `scope=month`; recorte visual 1..N |
| `includeBalanceSeries` | não | **desligado** | `1` / `true` / `yes`; **só** com `scope=year` |

### Semântica (`meta.semanticsDoc`)

Documentada no builder — resumo:

- **Temporal:** eixo civil `America/Recife`; ano = 12 meses; mês = dias 1..`throughDay`.
- **Ganhos:** `gainsWithSyntheticExpectedSplits` + `gainCountsAsIncome` (fixas, projetadas, rateio esperado).
- **Despesas:** `fluxExpenseBreakdown` — fixas, faturas, extras, cofrinhos; rateios líquidos.
- **Net (`series.net`):** balanço de fluxo — entradas − (fixas + faturas); **extras/cofrinhos não entram**.
- **`balanceEnd` (opcional):** saldo em conta fim do mês — motor `chart-month-balance` + `computeWalletSaldoThroughCivilDay`; **distinto** do net.
- **Projetado vs liquidado:** série de fluxo mistura competência/projeção; saldo usa `calendarWalletGains` em meses futuros.
- **Zero vs indisponível:** `amount` + `dataAvailable: true` = zero efetivo (`"0.00"`); `amount: null` + `dataAvailable: false` = não calculável.

### Payload

```json
{
  "presentation": {
    "meta": { "version": 1, "scope", "civilYear", "includeBalanceSeries", "semanticsDoc", "sources", ... },
    "series": {
      "labels": [],
      "gains": [{ "amount": "...", "dataAvailable": true }],
      "expenses": { "fixed", "invoice", "extra", "piggyBank", "total" },
      "net": [...],
      "balanceEnd?": [{ "amount", "dataAvailable", "semantics": "cashSaldoEndOfPeriod" }]
    }
  },
  "readOnlyMeta": { "readOnly": true }
}
```

**Quadrimestres:** recorte visual client-side sobre `series` anual — sem cálculo extra no backend.

---

## 2. Arquitetura (sem motores paralelos)

| Camada | Arquivo |
|--------|---------|
| Motores canônicos | `platform/finance-canonical/src/frentes/dashboard/domain/fluxSeries.ts` |
| | `platform/finance-canonical/src/frentes/dashboard/domain/fluxExpenseBreakdown.ts` |
| Reexport web | `front/src/frentes/dashboard/domain/fluxSeries.ts` → platform |
| | `front/src/frentes/dashboard/domain/fluxExpenseBreakdown.ts` → platform |
| Apresentação 5.6 | `platform/finance-canonical/src/frentes/flux/financeFluxReadPresentation.ts` |
| Params | `platform/finance-canonical/src/frentes/flux/financeFluxReadParams.ts` |
| Rota | `back/routes/finance-read-only.routes.js` |
| Loader | `backFinanceFluxReadPresentationFromBundle` em `back/finance-canonical-loader.js` |

Saldo opcional reutiliza: `fetchYearChartBalanceSeries`, `computeWalletSaldoThroughCivilDay`, `calendarWalletGains`, `acceptedOutgoingSplits`.

---

## 3. Matriz de equivalência financeira (Web × motor × API)

| Domínio | Motor / seletor oficial | Cobertura testes 5.6 |
|---------|-------------------------|----------------------|
| Entradas fixas / extras / projetadas | `gainsWithSyntheticExpectedSplits` + `fluxSeries` | motor + paridade `buildYearFluxSeries` |
| Estornos / rateios | `acceptedOutgoingSplits`, breakdown líquido | `test:finance-statement` (rateio) + flux balanço dez/2026 |
| Despesas fixas / recorrência / parcelas | `fluxExpenseBreakdown` | `flux-expense-breakdown.test.js` + motor |
| Faturas cartão | breakdown `expenseInvoiceData` | idem |
| Extras / cofrinhos | `expenseExtraData`, `expenseCofrinhoData` | motor: net ignora extras |
| Pool / cofrinhos | buckets dashboard | `test:finance-canonical` regressão |
| Balanço financeiro (`net`) | `balancoFromFluxBreakdown` | motor dez/2026 + front test |
| Fluxo mensal diário | `buildSelectedMonthDailySeries` + `throughDay` | motor + rota HTTP |
| Fluxo anual | `buildYearFluxSeries` | motor + front reexport ≡ platform |
| Saldo acumulado opcional | `includeBalanceSeries=1` → `balanceEnd` | motor + rota HTTP |
| Viradas mês/ano | civil Recife, `jan/2027` throughDay | motor jan/2027 + `test:finance-statement` jan/15 |

Homologação **browser autenticada** Web × develop fica para gate pós-deploy (igual 5.5).

---

## 4. Desempenho (sintético, sem PII)

Comando: `node platform/scripts/bench-flux-read.mjs`  
Cenário: conta única, N despesas no ano, sem ganhos; média de 5 execuções após warm-up.

| N despesas | `scope=year` (sem balance) | `year` + `includeBalanceSeries=1` | `scope=month` (dez, daily) |
|------------|----------------------------|--------------------------------------|----------------------------|
| 100 | ~1,7 ms | ~103 ms | ~0,2 ms |
| 500 | ~6,2 ms | ~389 ms | ~0,5 ms |
| 2000 | ~22 ms | ~1576 ms | ~2,2 ms |

**Leitura (lição 5.5):** série anual sem saldo escala bem; **`includeBalanceSeries` domina o custo** (uma passagem de saldo por mês com `fetchYearChartBalanceSeries`). Não foram introduzidos atalhos que alterem equivalência. Perfil real (faturas, recorrências, splits) deve ser re-benchmarkado após deploy autorizado.

Teste de desempenho na suíte extrato: `test:finance-statement` inclui `desempenho sintético 100/500/2000` — **23/23** OK.

---

## 5. Testes executados (20 dez 2026)

| Comando | Resultado |
|---------|-----------|
| `npm run test:finance-flux` | **6/6** |
| `npm run test:finance-read-only` | **10/10** (incl. flux v1) |
| `npm run test:finance-statement` | **23/23** |
| `npm run test:finance-wallet` | **16/16** |
| `npm run test:finance-invoices` | **22/22** |
| `npm run test:finance-canonical` | **51/51** |
| `platform/tests/front/flux-expense-breakdown.test.js` | **1/1** |
| `npm run build:finance-canonical` | OK (151 módulos) |

Contratos homologados 5.1–5.5: rotas existentes em `finance-read-only.test.js` permanecem verdes.

---

## 6. Registro Fase 5.5 (correção documental)

Jan/2027 **dia 15:** validado em motor, homolog Web × API e testes automatizados; **não** revalidado no Simulator autenticado no Extrato remoto. Manter na **homologação integrada 5.8** — sem reabrir implementação 5.5.  
Apple: [PHASE5_5_CLOSURE.md](file:///Users/millenasantos/Desktop/MeuMundoApple/Docs/PHASE5_5_CLOSURE.md).

---

## 7. Plano de deploy (não executado)

1. **Pré-requisito:** aprovação explícita desta entrega.
2. **Merge** `feat/finance-canonical-5a-ledgers` → `develop` no repositório `full-finance`.
3. **Railway develop:** deploy somente após OK; smoke `GET /api/finance/flux/read-only?scope=year&civilYear=2026` autenticado.
4. **Homolog Web × API:** nov/2026, dez/2026, jan/2027 — comparar gráfico dashboard vs payload (net, séries mensais; saldo com flag).
5. **Apple 5.6:** integração Swift **fora** deste pacote — após contrato estável em develop.
6. **Rollback:** revert do SHA develop anterior; rota nova é aditiva (sem quebra de clientes antigos).

**Fora de escopo até nova aprovação:** produção, escrita financeira, Fase 5.7, publicação automática.

---

## 8. Checkpoint Git

Commit desta entrega na worktree `finance-core-read-only` (mensagem sugerida: `feat(finance): flux read-only v1 — gráficos e fluxos 5.6`).