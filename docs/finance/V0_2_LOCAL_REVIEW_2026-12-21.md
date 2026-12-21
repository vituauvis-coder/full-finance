# V0.2 local — revisão (2026-12-21)

Checkpoint **backend** estabilização pós-`3ed9cf5` + **Swift** Fase 8 (escrita local, flag OFF por padrão). Sem deploy Railway, sem migration produção, sem substituir V0.1.1 no iPhone.

## Checkpoints Git (criar na máquina)

| Repositório | Branch sugerida | Conteúdo |
|-------------|-----------------|----------|
| `full-finance` (worktree feat) | `feat/v0.2-backend-stabilization` | A.1–A.8 + testes |
| `MeuMundoApple` | `feat/v0.2-swift-write-local` | B (flag OFF) + testes |

## Matriz de operações testadas

| Operação | Canal | Headers | Esperado | Teste |
|----------|-------|---------|----------|-------|
| POST gain avulso | web / test session | Idempotency-Key | 200 + 1 linha | `movement-write-http` concorrente |
| POST gain idem rollback | test | Idempotency-Key | 500, 0 gains, slot ≠ completed | `__testFailCompleteOnce` |
| PUT gain concorrente | test | If-Match | 200 + 412 | HTTP |
| DELETE gain concorrente | test | If-Match | 200/404/412, não 500 | HTTP |
| PUT expense Apple alheio | `meumundo-apple-native` | If-Match | 400 sem match / 404 dono | HTTP |
| PUT gain revision trigger | DB | — | revision +1 por UPDATE | migration + unit |
| Migration legado → F7 | SQL files | — | colunas + trigger | `movement-migration-phase7` |
| Web UI 412 | browser | If-Match | mensagem + reload lista | manual / `FinanceApiError` |
| Swift write OFF | app | — | gate consulta | `FinanceRemoteWritePolicyTests` |
| Swift write ON (dev) | app | Client + cookie | POST/PUT/DELETE MVP | Simulator manual |

## Procedimento instalação V0.2 (futuro — não executar agora)

1. **Backend:** merge do checkpoint backend em ambiente **staging**; rodar migrations `20261221130000` + `20261221140000`; smoke `npm run test:finance-write-phase7` + `npm run test:phase6`.
2. **Web:** publicar front com `FinanceApiError` / If-Match já em uso.
3. **Apple:** build com `FinanceRemoteWritePolicy.setEnabled(true)` apenas em **TestFlight interno** ou debug; validar H-03 com login real (não `x-test-user`).
4. **Rollout:** manter V0.1.1 na App Store até homolog Fase 6 + PF-101/PF-102; trocar default da flag só após aprovação explícita.
5. **Rollback:** develop Railway permanece em `f746825`; revert branch feat; flag Swift OFF.

## Homologação local (2026-12-21)

- `npm run test:finance-write-phase7` — 14/14 (incl. A.4 login Apple + CRUD 6 fluxos)
- `npm run test:phase6` — OK
- `npm run build` (web) — OK
- Simulator iPhone 17 — `FinanceRemoteWritePolicyTests` + `FinanceRemoteMovementWriteServiceTests` OK

## Validação local (comandos)

```bash
# Backend (worktree full-finance)
cd ~/full-finance/.worktrees/finance-core-read-only
npm run test:finance-write-phase7
npm run test:phase6   # regressão financeira completa

# Apple
cd ~/Desktop/MeuMundoApple
xcodebuild -scheme MeuMundoApple -destination 'platform=iOS Simulator,name=iPhone 16' test
```

## Notas A (backend)

- `persistMovementWithIdempotency`: INSERT + `completeIdempotencySlot` na mesma transação (`withTransaction` + `dbContext`).
- Sessão de teste: `NODE_ENV=test` **e** `MM_ALLOW_TEST_SESSION=1` apenas; removido `MM_TEST_SESSION` do servidor publicado.
- Trigger PostgreSQL `bump_finance_movement_revision`; removido `revision = revision + 1` manual nos PUT principais.
- DELETE MVP + `resolveConditionalDeleteMiss` para 412/404.

## Notas B (Swift)

- `FinanceRemoteWritePolicy.isEnabled` default **false** (`UserDefaults`).
- `FinanceRemoteMovementWriteService`: Idempotency-Key estável por POST, If-Match em PUT/DELETE.
- Formulários: recorrência oculta quando escrita remota MVP ativa.