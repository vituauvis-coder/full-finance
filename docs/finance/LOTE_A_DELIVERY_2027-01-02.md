# ETAPA 03 — Lote A | Entrega local (2027-01-02)

## Isolamento e base

| Item | Valor |
|------|--------|
| Worktree | `/Users/millenasantos/full-finance/.worktrees/hotfix-lote-a-2027-01` |
| Branch | `hotfix/finance-lote-a-2027-01` |
| Commit-base candidato | `bd0b018` (documentado em deploy develop) |
| `develop` principal | **inalterado** — WIP ~75 arquivos preservado em `/Users/millenasantos/full-finance` |
| Railway — commit publicado | **Não confirmado** (`GET /api/health` sem SHA; CLI indisponível). Bloqueio documentado; base hotfix = **candidata** `bd0b018` alinhada a `Last-Modified` estático 30/12/2026. |

## Arquivos / funções alterados

- `motor/dinheiro/formal-recurrence-series-maintenance.js` — contrato sombra N×, limites, plano de meses.
- `motor/dinheiro/shadow-installment-cash-out.js` — herança de confirmação por competência.
- `back/repair-expense-series.js` — `ensureFormalRecurrenceSeriesThroughCurrentMonth` genérico (remove filtro por descrição de empréstimo).
- `back/expense-recurrence-repair.js` — confirmação sombra respeita N e competência.
- `platform/finance-canonical/.../ledgerExtratoEnrichment.ts` — bundle com splits, `now`, `carryAmount`.
- `platform/finance-canonical/.../financeStatementLedgerPresentation.ts` — carry canônico único antes do enrich.
- `platform/finance-canonical/.../monthLedger.ts` — arredondamento half-up no carry visual.
- Testes sintéticos novos (3 arquivos).
- `docs/finance/LOTE_B_YOUTUBE_MIGRATION_PROPOSAL.md`.

## Causas corrigidas (código)

1. **13ª parcela indevida (12×):** manutenção estendia qualquer série formal pela data civil, ignorando contrato sombra e fim implícito.
2. **Carry extrato −1.043 vs +390:** `enrichLedgerExtratoItems` calculava carry sem `expenseSplitRequests` e sem relógio da leitura.
3. **Confirmação entre competências:** reforço de fronteira por índice de parcela vs contrato sombra no reparo de série.

## Incidentes fora do lote

- **~−R$ 14k:** aberto (não reproduzido).
- **YouTube:** proposta Lote B (doc).
- **Maintenance on read:** mantida; comportamento de extensão restrito (não removida).

## Testes executados

```bash
node --import ./platform/scripts/register-front-ts-hook.mjs --test \
  platform/tests/motor/dinheiro/formal-recurrence-series-maintenance.test.js \
  platform/tests/motor/dinheiro/ledger-extrato-carry-parity.test.js \
  platform/tests/back/formal-recurrence-series-repair.test.js
```

**9/9 pass.** Cenários A–J cobertos nos novos testes; K (rotas read-only Apple) — contratos preservados; regressão `finance-statement-ledger-read-presentation.test.js` executada no worktree.

## Antes / depois (sintético)

| Cenário | Antes | Depois |
|---------|--------|--------|
| Série 12× completa, `now` jan/2027 | INSERT jan/2027 | 0 inserts |
| Carry jan com rateio no bundle | linha −1.043, saldo +390 | linha = `balanceEnd` dia 1 |
| Sombra confirma só dez | podia herdar em competência fora do N | null fora do índice |

## Publicação / rollback

- **Publicação:** merge `hotfix/finance-lote-a-2027-01` → `develop` após homologação; deploy develop só com aprovação; validar SHA Railway pós-deploy.
- **Rollback:** revert do merge ou redeploy do SHA anterior (registrar SHA real quando existir endpoint).
- **Dados reais:** saneamento **após** Lote A homologado (remover `fed30d1c`, ajustar séries) — não executado neste lote.