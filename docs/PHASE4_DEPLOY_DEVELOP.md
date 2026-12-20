# Fase 4 — deploy develop Railway

**Data:** 20 dez 2026  
**Aprovação:** publicação develop autorizada (pós-checkpoint `082d3fc`).

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| **Publicada (`origin/develop`)** | `8b4c621` → docs `ac9757f` | Fase 4; homolog autenticada registrada abaixo |
| Rollback imediato | `bf2e40b` | Último develop pré-Fase 4 (loader TS + `front/src`) |
| Rollback funcional 5A.2 | `3480797` | Sem Fase 4; canônico v2 homologado anteriormente |

**Host:** https://portal-financeiro-develop.up.railway.app  
**Branch Git:** `develop` → `vituauvis-coder/full-finance`

Repositório principal `~/full-finance`: `back/wallet-linked-plastics.js` e outros locais **não** incluídos neste push (worktree isolada).

---

## Pré-deploy

| Verificação | Resultado |
|-------------|-----------|
| Working tree worktree | Limpa em `3db493e` |
| Diff vs `bf2e40b` | Sem migrations, schema SQL, `.env`, credenciais |
| `verify-develop-baseline-equivalence.mjs` | **6/6** cenários — `bf2e40b` ≡ platform ≡ dist |
| `npm run build:finance-canonical` | OK — 0 deps `front/src` no bundle |
| `npm run build:front` | OK |
| `npm run test:finance-canonical` | **33/33** |
| `npm run test:finance-read-only` | **5/5** |
| Loader sem hook (`NODE_OPTIONS=` vazio) | OK |
| Node local | v24 (Railway/Nixpacks: **22** — build esbuild target `node22`) |

### Regressão `npm test`

**206/208** — falhas pré-existentes: `agent-auth.test.js`, `expense-list-period.test.js` (TD-18). Sem relação com Fase 4.

---

## Deploy

```text
git push origin 3db493e:develop
```

Produção: **não alterada**.

### Rollback develop

```text
git push origin bf2e40b:develop
```

Republicar; validar `GET /api/finance/presentation/read-only` com sessão.

---

## Pós-deploy — smoke (sem sessão)

| Rota | Esperado | Observado (20 dez 2026) |
|------|----------|-------------------------|
| `GET /api/health` | 200, `db` + `front` true | 200 `{"ok":true,"db":true,"front":true}` |
| `GET /` | 200 | 200 |
| `GET /api/data/core/read-only` | 401 | 401 |
| `GET /api/finance/presentation/read-only?period=month-12&civilYear=2026` | 401 | 401 |

Confirmar no painel Railway que o deploy ativo referencia `3db493e` após o build Nixpacks (push Git confirmado).

Smoke 401 **não** substitui homologação financeira autenticada.

---

## Homologação autenticada (aprovada)

| Competência | Escopo da comparação | Resultado |
|-------------|----------------------|-----------|
| Nov/2026 | Indicadores canônicos v1/v2 | Preservados pós-deploy |
| Dez/2026 | **JSON integral** presentation read-only | Idêntico ao pré-deploy (**exceto** `asOfInstant`) |
| Jan/2027 | Indicadores canônicos v1/v2 | Preservados pós-deploy |

Valores financeiros pessoais **não** foram gravados em arquivos versionados.

**Apple:** nenhuma alteração Swift no deploy Fase 4; contrato v2 inalterado.

**Fase 4 encerrada** — início Fase 5.1 (Cofrinhos) em branch local; sem novo deploy Railway até revisão 5.1.

---

## Limitações

- Artefato `platform/dist/finance-canonical` gerado no build Nixpacks (não versionado no Git).
- Bridges `@legacy/*` permanecem no bundle (evolução pós-Fase 4).
- Fase 5.1 em desenvolvimento local; escrita financeira **não** habilitada.

---

Ver também: `PHASE4_FINANCE_PRESENTATION_DECOUPLING.md`, `PHASE4_ARCHITECTURE_MAP.md`, `PHASE5_READ_MIGRATION_ORDER.md`.