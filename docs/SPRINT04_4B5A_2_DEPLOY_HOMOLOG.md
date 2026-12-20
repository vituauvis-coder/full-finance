# Sprint 04.4B.5A.2 — Deploy develop + homologação

**Data:** 20 dez 2026  
**Aprovação:** deploy develop autorizado (commit `3480797`).

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| **Publicada (`origin/develop`)** | `3480797` | `fix(api): contrato canônico v2 — datas, liquidação e faturas (04.4B.5A.2)` |
| Anterior (rollback) | `e996da0` | Contrato v2 ledgers (5A.1) |
| Rollback legado | `9a1c052` | `meta.version` 1 homologado (04.4B.2.2) |

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Branch Railway:** `develop` (GitHub `vituauvis-coder/full-finance`).

Repositório principal `~/full-finance`: alteração local `back/wallet-linked-plastics.js` **não incluída** neste deploy.

---

## Pré-deploy (executado)

| Verificação | Resultado |
|-------------|-----------|
| `origin/develop` antes do push | `e996da0` |
| Diff `e996da0..3480797` | 7 arquivos TS/docs/testes; **sem** migrations, schema, `.env`, credenciais |
| Testes canônico + datas + read-only | **39/39** pass |
| `npm run build` | OK |
| `npm test` completo | **206/208** pass — 2 fails **pré-existentes**, sem relação com 5A.2 |

### Falhas conhecidas (`npm test`)

| Teste | Causa provável |
|-------|----------------|
| `platform/tests/back/agent-auth.test.js` | Ambiente agent/MCP |
| `platform/tests/motor/dinheiro/expense-list-period.test.js` | Dia civil exibido 10 vs 11 (motor legado) |

---

## Deploy

```text
git push origin 3480797:develop
```

Produção: **não alterada**.

---

## Pós-deploy — smoke sem sessão

| Rota | Esperado | Observado (pós-push) |
|------|----------|----------------------|
| `GET /api/health` | 200 | 200 `{"ok":true,"db":true,"front":true}` |
| `GET /` | 200 | 200 |
| `GET /api/data/core/read-only` | 401 | 401 |
| `GET /api/finance/presentation/read-only?period=month-12&civilYear=2026` | 401 | 401 |

Confirmar no painel Railway que o deploy ativo referencia `3480797` após o build concluir.

### Rollback develop

```text
git push origin e996da0:develop
```

Republicar no Railway; validar presentation com sessão.

---

## Homologação autenticada (pendente — sessão web separada)

Competências: **nov/2026**, **dez/2026**, **jan/2027**.

Para cada mês, comparar Web (UI) × `GET /api/finance/presentation/read-only` (mesmo `period` civil e `throughDay`).

### Checklist

- [ ] **KPIs v1** iguais à homologação `9a1c052` / `e996da0` (saldo em conta, entradas, fixas, faturas, extras, balanço, `summaryTotal`, `ledgerMainTotal`).
- [ ] **`meta.version`** = 2; campos v1 presentes.
- [ ] **Datas:** `competence` / `due` civis válidos (`YYYY-MM-DD` ou indisponível explícito); sem `[object Object]`.
- [ ] **Entradas:** `display` vs `statsBasis`; estornos fora de categorias; `gainCountsAsIncome`.
- [ ] **Fixas:** pagas/pendentes por **competência** (`expenseRowAppearsPaid`), não só `isPaid` global.
- [ ] **Cartão:** linhas individuais × **`invoices.bundles[]`** (gross, net, `lineIds`, status agregado).
- [ ] **Rateio:** `sharing.grossAmount` / `netAmount` quando aceito.
- [ ] **Categorias:** `scope` documentado; soma slices ≈ linhas (tolerância **0,01** por half-up).
- [ ] **Liquidação:** `settlement` só com `cashOutPaidOn`; `settlementDetail.derived` ≠ pagamento.
- [ ] **`partial`:** `dataAvailable: false` — não interpretar `0` como parcial homologado.
- [ ] **Estabilidade:** 3–5 GETs seguidos → JSON idêntico (sem sessão alternando).

### Arredondamento

Totais de bucket = soma de linhas **líquidas** arredondadas por linha (half-up 2 casas). Diferença máxima esperada entre somas independentes: **0,02** por check interno.

---

## Escopo explícito fora desta entrega

- **04.4B.5B** Apple — bloqueada até homolog assinada.
- Escrita financeira — bloqueada.
- SwiftUI — inalterado.