# Fase 7 — Preparação deploy (não executar sem aprovação)

## Pré-requisitos

- Fase 6 homologada em develop (`f746825`).
- `npm run test:finance-write-phase7` verde local.

## Migration Railway develop

```bash
# Aplicar uma vez (titular)
psql "$DATABASE_URL" -f platform/prisma/migrations/20261221130000_movement_revision_idempotency/migration_pg.sql
```

## SHA alvo (feat branch)

Checkpoint local pós-estabilização Fase 7 — ver `git log -1` em `feat/finance-canonical-5a-ledgers`.

## Rollback Fase 7

1. Reverter deploy API para `f746825` (sem colunas `revision` — handlers antigos).
2. **Ou** manter migration (colunas inofensivas) e reverter só código.

## Não fazer nesta rodada

- Escrita habilitada no binário Apple (V0.1.1 permanece).
- Produção.