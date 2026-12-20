# Finance canonical — camada compartilhada (Fase 4)

## Estado atual

| Item | Status |
|------|--------|
| Entrada `index.ts` | Em `platform/finance-canonical/` |
| Artefato runtime | `platform/dist/finance-canonical/index.mjs` (esbuild bundle) |
| Mapa de deps | `DEPENDENCY_MAP.json` (gerado no build) |
| Código físico | Ainda em `front/src/` — **bundle** desacopla o backend; migração física módulo a módulo é incremental pós-equivalência |

## Build

```bash
npm run build:finance-canonical
```

## Consumo

- **Backend:** `back/finance-canonical-loader.js` → `platform/dist/finance-canonical/index.mjs`
- **Testes Node:** podem usar dist ou hook TS (equivalência).

## Critério

Mesmo JSON para mesmos dados — `platform/tests/motor/dinheiro/finance-canonical-presentation.test.js` + `finance-canonical-equivalence.test.js`.