# Fase 7 / V0.2 — Deploy Railway develop (21 dez 2026)

**Ambiente:** https://portal-financeiro-develop.up.railway.app  
**Branch:** `develop`  
**Autorização:** homolog integrada local V0.2 (run homolog-v02-run22) aprovada pelo titular.

## SHAs publicados

| Repositório | SHA | Notas |
|-------------|-----|--------|
| **full-finance `develop`** | **`bd0b018`** | Inclui `e977a76` (API V0.2) + homolog scripts/doc `bd0b018` |
| **MeuMundoApple `main`** | **`9ab8303`** | `5629cf6` (app/docs) + `9ab8303` (UITest) — instalção física local |

Rollback código develop: `git push origin f746825:develop` (DDL revision permanece aditiva).

## Banco de dados (compartilhado web develop)

- `DATABASE_URL` do titular aponta para Postgres **Supabase** (`postgres` / pooler) — **mesma base** usada pela API Railway develop e pela web em uso.
- **Backup:** `npm run db:backup` falhou nesta máquina (`pg_dump` indisponível). Recomendado: snapshot no painel Railway/Supabase ou `GET /api/admin/backup/database` (admin) antes de futuras DDL.
- **Migrations aplicadas** (ordem PHASE7):
  1. `20261221130000_movement_revision_idempotency` — `gains.revision`, `expenses.revision`, `write_idempotency`
  2. `20261221140000_movement_revision_trigger` — triggers `gains_revision_bump`, `expenses_revision_bump`
- Verificação pós-DDL: coluna `gains.revision` presente; triggers ativos.

## Smoke pós-deploy (automático)

| Check | Resultado |
|-------|-----------|
| `GET /api/health` | **200** `{"ok":true,"db":true,"front":true}` |
| `GET /api/finance/presentation/read-only?...` sem cookie | **401** (esperado) |

Smoke autenticado (`POST /api/gains`, `PUT` 412 stale, `meta.version` 2): **manual titular** — não executado pelo agente (evitar lançamentos reais).

## Pendências regulatórias

- **PF-101 / PF-102:** pendentes.
- **Victor:** fora do escopo desta rodada.

## Apple — iPhone físico

Ver `MeuMundoApple` → `Docs/V0_2_PHYSICAL_INSTALL.md` e `Docs/V0_2_IPHONE_MANUAL_HOMOLOG.md`.  
Device detectado: **iPhone de Millena** (`00008150-0012242201A3C01C`). Scheme Run **sem** argumentos de homolog.

## Evidência homolog local (não no git)

`docs/finance/homolog-v02-evidence-20261221-184629/` (run22, gitignored).