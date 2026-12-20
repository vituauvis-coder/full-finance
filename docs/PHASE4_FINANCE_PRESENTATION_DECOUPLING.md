# Fase 4 — Desacoplamento presentation financeira (checkpoint)

**Worktree:** `finance-core-read-only` · branch `feat/finance-canonical-5a-ledgers`  
**Data:** 20 dez 2026

## Objetivo

Backend Node deixa de importar TypeScript em runtime de `front/src` para o builder canônico; consome bundle ESM em `platform/dist/finance-canonical/index.mjs`.

## Entregue neste checkpoint

| Item | Detalhe |
|------|---------|
| Entrada compartilhada | `platform/finance-canonical/index.ts` (reexport homologado) |
| Build | `npm run build:finance-canonical` → esbuild + aliases `@motor` / `@legacy` |
| Mapa de dependências | `platform/finance-canonical/DEPENDENCY_MAP.json` (~119 módulos) |
| Loader | `back/finance-canonical-loader.js` → `dist/index.mjs` |
| Testes | `finance-canonical-presentation.test.js` (31 casos) + `finance-canonical-equivalence.test.js` (dist ≡ TS) |
| Rotas | `finance-read-only.routes.js` inalteradas em contrato v1/v2 |

## Pendente (incremental, sem bloquear homolog)

- Mover fisicamente arquivos `financeCanonical*` de `front/src` para `platform/` (hoje só bundle + mapa).
- Eliminar hook TS do **runtime** de produção (hook permanece para testes que importam TS direto).
- Incluir `platform/dist/finance-canonical` no pipeline Railway após aprovação (`build:finance-canonical` antes do start).

## Deploy / rollback (sem Railway neste checkpoint)

1. **Deploy:** merge na branch de release → `npm run build:finance-canonical` → smoke `node -e "import('./back/finance-canonical-loader.js').then(m=>m.financeCanonicalPresentationVersion())"` → `npm run test:finance-canonical` → publicar artefato `dist` com o build Node.
2. **Rollback:** reverter commit da fase 4; restaurar loader que importava TS + hook (commit anterior); redeploy sem exigir `dist/`.

## Critérios de aceite (esta sessão)

- [x] Mesmos JSON (equivalência testada)
- [x] Backend não importa `front/src` no loader canônico
- [x] Sem migrations, sem v3, sem escrita
- [ ] Homolog Railway — **aguarda aprovação explícita**