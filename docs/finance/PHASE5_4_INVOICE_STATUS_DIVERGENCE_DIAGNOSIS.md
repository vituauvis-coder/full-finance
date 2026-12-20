# Fase 5.4 — Divergência Extrato × Saídas (status da fatura)

**Data:** 20 dez 2026  
**Sintoma (pré-existente na web, reproduzido no Apple):** faturas **efetivamente pagas** aparecem **liquidadas no Extrato**, mas o cabeçalho da fatura permanece **Pendente** na aba Saídas (ex.: Nov/2026 Inter PJ; Dez/2026 Inter PF e PicPay).  
**Escopo deste documento:** diagnóstico e proposta — **sem alteração de dados reais, sem deploy**.

---

## 1. O que cada superfície usa hoje

| Superfície | Predicado de «pago» | Due usado para cartão |
|------------|---------------------|------------------------|
| **Extrato** (lista de saídas) | `expenseRowAppearsPaid` | `expenseDueInListPeriod` → `isInstallmentDuePaidForCashOut` |
| **Linhas canônicas** (`presentation` / ledger) | idem em `mapExpenseLine` | idem |
| **Cabeçalho «Faturas do mês»** (Saídas) | `buildExpenseInvoiceBundles` → `summary.isPaid` (= todas as linhas) | `expenseInvoiceLineAppearsPaid` com **`displayDateIso(m)`** |
| **API `invoices/read-only` v2** | `bundle.payment.isPaid` ← mesmo `summary.isPaid` | `invoicePayment` por compra usa `expenseInvoiceLineAppearsPaid` com datas de lista |

A confirmação efetiva de pagamento no motor é **`cashOutConfirmedPeriods`** (chaves dia `YYYY-MM-DD` e/ou mês), avaliada por `isPeriodConfirmedForDebit` dentro de `isInstallmentDuePaidForCashOut`.  
**`cashOutPaidOnByPeriod`** não define «pago»; só enriquece **data de débito no extrato** (`cashOutExtratoDebitDate` / `extratoDebitDayFromPaidOnMap`) quando já houve confirmação.

---

## 2. Causa raiz (regra compartilhada, não instituição)

### 2.1 Duas funções de «aparece pago» para a mesma compra

**Extrato** (`expenseRowAppearsPaid`, cartão com período):

```261:304:platform/finance-canonical/src/lib/expenseRowCashOut.ts
// ...
if (listPeriod && creditCard) {
    const due = expenseDueInListPeriod(m, account, userProfile, listPeriod, now);
    if (!due) return false;
    return !!isInstallmentDuePaidForCashOut(m, account, due, userProfile, now);
}
```

**Cabeçalho da fatura** (`expenseInvoiceLineAppearsPaid`):

```143:164:platform/finance-canonical/src/frentes/dinheiro/domain/expenseLedgerBuckets.ts
if (acc && isCreditCardType(acc.type)) {
    const iso = displayDateIso(m);
    const due = iso && !Number.isNaN(new Date(iso).getTime()) ? new Date(iso) : null;
    if (due) {
        return !!isInstallmentDuePaidForCashOut(expense, acc, due, userProfile, now);
    }
    return false;
}
```

O callback `displayDateIso` em **Web** e **canônico** vem de **`expenseRowDisplayDate`** → `expenseListDisplay**Label**Date` (rótulo da coluna), **não** do vencimento usado no extrato:

```52:64:platform/finance-canonical/src/lib/filterExpensesInPeriod.ts
export function expenseRowDisplayDate(...) {
    const label = expenseListDisplayLabelDate(m, account, startDate, endDate);
    if (label && !Number.isNaN(label.getTime())) return label;
    return movementDate(m);
}
```

Já o extrato usa **`expenseDueInListPeriod`**, que prioriza âncoras de parcela, `expenseListDisplay**Due**Date`, recorrência no período, etc. (`expenseRowCashOut.ts`).

### 2.2 Efeito

1. Usuário confirma pagamento na **chave do vencimento da fatura** (ex.: `2026-12-10` em `cashOutConfirmedPeriods`).
2. **Extrato:** `expenseDueInListPeriod` → 10/dez → `isPeriodConfirmedForDebit` → **Pago / liquidado**.
3. **Cabeçalho:** `expenseInvoiceLineAppearsPaid` testa confirmação na data do **rótulo** (ex.: data da compra, ou `listDisplay` de assinatura / próximo ciclo) → **falha** → `allPaid = false` → `summary.isPaid: false` → **Pendente**.

Isso explica:

- **Assinaturas** (label ≠ due — já homologado na API v2 com `listDisplay` vs `periodParcelDue`).
- **Compras à vista / parcelas** quando label civil ≠ due civil da parcela no mês.
- **Apple** alinhado ao contrato (`invoiceStatus` espelha `bundle.payment`), sem bug de UI Swift.

Não é «fatura paga só porque venceu» nem «todas as compras pagas ⇒ fatura paga» invertido: é **testar cashOut na data errada** no agregado da fatura.

### 2.3 Referência correta já existente no código

`collectCardInvoiceCashOutPlans` (ação «pagar fatura» no extrato) já itera **`getDueDatesForExpenseListPeriod`** + `isInstallmentDuePaidForCashOut` — mesma família que o extrato:

```68:85:platform/finance-canonical/src/frentes/dashboard/domain/ledgerInvoiceCashOut.ts
for (const due of dues) {
    if (isInstallmentDuePaidForCashOut(exp, card, due, userProfile, now)) continue;
    allPaidForCashOut = false;
    // ...
}
```

O agregado da fatura **deveria** usar a mesma regra de due/período, não `displayDateIso`.

---

## 3. Persistência: o que é «pagamento efetivo»

| Campo | Papel |
|-------|--------|
| **`cashOutConfirmedPeriods`** | Fonte de verdade para saída confirmada no saldo / cartão (`isPeriodConfirmedForDebit` no `due` correto). |
| **`cashOutPaidOnByPeriod`** | Data civil do débito exibida no extrato após confirmação; opcional. |
| **`isPaid` global** | Ignorado ou secundário em cartão parcelado; em alguns fluxos de conta fixa/recorrente ainda participa. |
| **`summary.isPaid` sintético** | Derivado apenas no bundle; **não** é persistido — hoje calculado com due errado. |

Registros legados com confirmação só em chave de mês (`YYYY-MM`) continuam válidos se o **due** usado no teste for o mesmo do extrato (`isPeriodConfirmedForDebit` aceita mês ou dia).

---

## 4. Proposta de correção (origem única)

### 4.1 Mudança recomendada (motor `platform/finance-canonical` + `motor/dinheiro`)

1. **Unificar** o predicado de linha na fatura com o do extrato:
   - Em `buildExpenseInvoiceBundles`, substituir o loop `expenseInvoiceLineAppearsPaid(..., displayDateIso, ...)` por avaliação equivalente a `expenseRowAppearsPaid(line, card, userProfile, { startDate, endDate }, now)` **ou**
   - Estender `expenseInvoiceLineAppearsPaid` para receber `listPeriod` e, em cartão, usar **`expenseDueInListPeriod` + `isInstallmentDuePaidForCashOut`** (ignorar `displayDateIso` só para pagamento).

2. **`summary.isPaid`:** `true` somente se **todas** as linhas da fatura no mês tiverem cashOut confirmado nos **vencimentos do período** (paridade `collectCardInvoiceCashOutPlans().allSettled`). Uma linha pendente → cabeçalho **pendente** (sem reintroduzir `partial` na homologação v2).

3. **Alinhar** `expenseCreditCardInvoiceFullyPaid` (fanfare web ao marcar pago) ao mesmo predicado.

4. **Web `SaidasPage`:** sem branch por banco — só passa a refletir o bundle corrigido.

5. **Apple:** nenhum ajuste de regra em Swift; novo deploy **develop** após motor + testes.

### 4.2 Valores homologados

- Somas **líquidas/brutas** vêm de `getExpenseSummaryContributionAmount` / buckets — **inalteradas**.
- Só muda **rótulo** `payment.isPaid` / `invoiceStatus` quando o agregado passa a refletir cashOut já reconhecido no extrato.
- Risco de **dupla contabilização:** nenhum — não se cria nova linha de saída; só se corrige metadado de status.

### 4.3 Testes de regressão propostos

| Cenário | Fixture | Esperado |
|---------|---------|----------|
| Fatura **paga** | Todas as linhas com `cashOutConfirmedPeriods` na chave do **due** do mês (`expenseDueInListPeriod`) | `summary.isPaid` true; extrato e cabeçalho pago |
| **Divergência atual** | Confirmação em `2026-12-10`, label `listDisplay` em outro dia | Extrato pago; **hoje** cabeçalho pendente → **após fix** cabeçalho pago |
| Fatura **pendente** | Uma linha sem confirmação no due do período | Cabeçalho pendente; `lineSettlementOnInvoice.mixed` se aplicável |
| **Parcial** | 2 linhas, 1 confirmada | Cabeçalho pendente; extrato misto; sem marcar fatura como paga integral |
| Assinatura | `cashOut` no due da fatura; label próximo ciclo | Cabeçalho alinhado ao extrato |
| Parcela 6× | Só parcela de dez confirmada | Linha dez paga; fatura pendente se outra parcela no mesmo bundle (caso raro) ou paga se única linha no mês |

Arquivo sugerido: `platform/tests/motor/dinheiro/expense-invoice-bundle-payment.test.js` + assert em `finance-canonical-presentation.test.js` (bundles vs linhas).

---

## 5. Impacto em superfícies

| Superfície | Impacto |
|------------|---------|
| Web Saídas — lista faturas | Pendente → **Pago** quando extrato já mostra quitado (casos Inter/PicPay) |
| Web Extrato | Sem mudança de regra |
| `presentation/read-only` v2 | `bundles[].payment` atualizado — **re-homologar só status**, não valores |
| `invoices/read-only` v2 | `invoiceStatus` sobe com bundle — Apple corre automaticamente |
| Carteira KPI | `monthInvoices` (aberto) já usa motor de aberto; validar se algum cartão deixa de contar como «fatura pendente» quando quitado — **esperado e desejável** |
| Fase 5.5 | Fora de escopo |

---

## 6. Próximo passo (aguarda aprovação)

1. Implementar unificação em `expenseLedgerBuckets.ts` (+ testes acima).  
2. Rodar suítes `finance-canonical`, `finance-invoices`, `expense-row-cash-out`, regressão web se existir.  
3. Re-homologação **estrutural** leve (status Inter/PicPay) — **sem** repetir conferência dos 14 líquidos.  
4. Deploy develop **somente após OK explícito**.

## 7. Implementação (20 dez 2026 — aguarda deploy develop)

- `expenseInvoiceLineAppearsPaid` e `buildExpenseInvoiceBundles` passam a usar **`expenseDueInListPeriod` + `isInstallmentDuePaidForCashOut`** quando há `listPeriod` (paridade Extrato).
- `expenseCreditCardInvoiceFullyPaid` e `invoices/read-only` v2 recebem o mesmo recorte civil.
- Testes: `platform/tests/motor/dinheiro/expense-invoice-bundle-payment.test.js`.
- `buildExpenseInvoiceBundles` recebe `now` do contexto canônico (não mais `new Date()` implícito).

**Deploy develop:** publicado `fbd3c57` (20 dez 2026) — ver [PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md](./PHASE5_4_INVOICE_STATUS_DEPLOY_HOMOLOG.md). Homologação final Web × API × Apple: **aguarda OK** da titular.