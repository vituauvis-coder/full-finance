# Fase 7 — Preparação deploy (não executar sem aprovação)

**Checkpoint homologação local V0.2:** backend `e977a76` · Apple `540df5a` (+ gancho `-MeuMundoV02Homolog` só homolog UI).

## Pré-requisitos

- PF-101 / PF-102 e homolog Fase 6 completas **ainda pendentes** (não declarar concluídas).
- `npm run test:finance-write-phase7` verde.
- Homolog integrada local: `./platform/scripts/homolog-v02-integrated.sh` (API sintética `:3001` + UI Simulator).

## Staging

- Não há staging isolado além do **Railway develop** (`f746825` em produção develop hoje).
- Homologação adicional pré-deploy: repetir script local sintético ou develop **somente após** aprovação explícita deste documento.

## Migration Railway develop (duas versões, ordem fixa)

Confirmar `DATABASE_URL` do serviço **develop** (titular, não produção):

```bash
psql "$DATABASE_URL" -c "SELECT current_database(), current_user;"
npm run db:backup   # ou snapshot Railway antes das DDL

psql "$DATABASE_URL" -f platform/prisma/migrations/20261221130000_movement_revision_idempotency/migration_pg.sql
psql "$DATABASE_URL" -f platform/prisma/migrations/20261221140000_movement_revision_trigger/migration_pg.sql
```

## Deploy código develop (aguardar aprovação)

```bash
git push origin e977a76:develop   # somente quando o titular aprovar
```

Smoke pós-deploy (cookie titular):

- `GET /api/health` → 200
- `GET /api/finance/presentation/read-only?period=month-12&civilYear=2026` → 200, `meta.version` 2
- `POST /api/gains` com Idempotency-Key (canal web) → 2xx
- `PUT` com `If-Match` stale → 412

## Rollback

1. **Código:** redeploy / revert para `f746825` (`git push origin f746825:develop`).
2. **DDL:** colunas/triggers Fase 7 são aditivos; rollback de código é suficiente para voltar ao modo só-leitura develop. Reverter DDL só com plano explícito (não automático).

## Apple V0.2 — instalação física (aguardar aprovação)

- Repositório `MeuMundoApple`, commit `540df5a` (+ homolog hooks se aplicável).
- Xcode → destination iPhone físico → Run (desenvolvimento). **Sem** TestFlight/App Store nesta rodada.
- `finance.remoteWrite.enabled` permanece **OFF** no binário distribuído; homolog escrita usa `-MeuMundoV02Homolog` ou defaults explícitos só em builds de homolog.

## Não fazer sem nova aprovação

- Migration ou push em Railway develop.
- Substituir V0.1.1 no iPhone físico em produção diária.
- Produção / TestFlight.