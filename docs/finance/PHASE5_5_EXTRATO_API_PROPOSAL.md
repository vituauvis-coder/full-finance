# Fase 5.5 — Proposta de contrato (Extrato)

**Recomendação:** estender `GET /api/finance/calendar/read-only` para **v2** com bloco opcional `ledger`, mantendo compatibilidade v1 (clientes atuais ignoram campos novos).

**Alternativa:** `GET /api/finance/statement/read-only` v1 com mesmo builder — somente se payload v2 do calendário ficar acima do limite prático na homologação.

## Query (extensão v2)

Parâmetros existentes **inalterados:** `period`, `civilYear`, `throughDay`, `view`, `detailDay`, `semantics`.

| Parâmetro novo | Obrigatório | Valores | Default |
|----------------|-------------|---------|---------|
| `includeLedger` | não | `0` \| `1` | `0` |
| `ledgerScope` | se `includeLedger=1` | `day` \| `month` \| `year` | `month` |
| `ledgerDay` | se `ledgerScope=day` | 1–31 | `detailDay` |

**Regra:** `semantics` para ledger fixo em **`extrato`** (ignorar `cashFlow` no bloco `ledger`; heatmap continua respeitando `semantics` da query).

## Builder canônico (novo wrapper)

Arquivo sugerido: `platform/finance-canonical/src/frentes/statement/financeStatementReadPresentation.ts` (ou submódulo de `calendar/`).

```text
buildFinanceStatementLedgerPresentation(data, {
  year, monthIndex, ledgerScope, filterDay?, civilYear?, now
})
  → buildMonthLedgerItems | buildYearLedgerItems (extrato: true, splitRequests)
  → enrichLedgerExtratoItems(ForYear) (paridade web)
  → serialize: ids estáveis, flags booleanas, amount 2 casas string
```

**Não** reimplementar regras em `back/` — só chamar dist/canonical.

## Shape JSON (v2 meta + ledger)

```typescript
meta: {
  version: 2; // calendar read presentation version bump
  // ... campos v1 ...
  ledger?: {
    scope: 'day' | 'month' | 'year';
    semantics: 'extrato';
    lineCount: number;
  };
}
ledger?: {
  carry: { amount: string; kind: 'gain' | 'expense' } | null;
  lines: Array<{
    id: string;
    day: number;
    monthIndex?: number;
    civilDate: string;
    kind: 'gain' | 'expense' | string;
    title: string;
    amount: string;
    bank: string;
    tag: string;
    status: string;
    pending: boolean;
    bucket: string; // visual bucket pós enrichLedgerItems
    estornoExpectativa?: boolean;
    rateioPendente?: boolean;
    paidFromCofrinho?: boolean;
    cardInvoicePayment?: boolean;
    cashOutConfirm?: { expenseId: string; periodKey: string; batch?: ... };
    movementRef?: { type: 'expense' | 'gain'; id: string };
  }>;
  dayBalances?: Array<{ day: number; balance: string }>; // opcional fase 2 se necessário no Apple
};
```

Campos v1 `month`, `year`, `dayDetail` **permanecem** para calendário Apple já integrado.

## Justificativa arquitetural

1. **Um motor** — `monthLedger` + `ledgerExtratoEnrichment` já são a web; API só serializa.
2. **Evita presentation v3** — extrato não infla ledgers de Saídas (TD-08, homolog 5.4).
3. **Reuso Apple** — `FinanceCalendarReadPresentation` store ganha decode de `ledger`; `FinanceStatementScreen` passa a consumir `includeLedger=1` sem mock remoto.
4. **Cofrinhos / faturas** — deep links para rotas 5.1 / 5.4; ledger não copia cronograma de parcelas completo (evita payload duplicado).

## Filtros busca (web)

Permanecem **100% cliente** na v1 backend (query opcional `q` adiada). Buckets `hidden` no filter ribbon não precisam de parâmetro API.

## Testes (gate antes de homolog)

| Teste | Assert |
|-------|--------|
| Novo `finance-statement-read-presentation.test.js` | Paridade linha a linha com `buildMonthLedgerItems`+enrich em fixture sintética |
| Regressão `finance-calendar-read-presentation.test.js` | v1 payload idêntico com `includeLedger=0` |
| `finance-read-only.test.js` | fingerprint + contrato v2 opcional |
| Cross | `detailDay` + extrato ≡ subset de `ledgerScope=month` |

## Implementação backend (próximo PR — após revisão)

1. Bump `FINANCE_CALENDAR_READ_PRESENTATION_VERSION` ou subversão documentada.
2. Rota existente: parse novos query params.
3. Serialização monetária `canonicalMoneyAmount`.
4. Docs homolog + rollback (`git push origin <sha-anterior>:develop`).

## Apple (após homolog backend)

- DTO `FinanceStatementReadPresentation` ou extensão de `FinanceCalendarReadPresentation`.
- `FinanceStatementScreen`: remoto via store; mock intacto offline.
- **Sem** alterar layouts Figma; apenas fonte de dados.
- Calendário: já usa API — validar que `includeLedger` não quebra decode v1.

## Fora de escopo 5.5

- Escrita / confirm cash-out pela API (continua web writable).
- Gráficos anuais (5.6+).
- Notificações / próximos compromissos (5.2.1 / TD-29).