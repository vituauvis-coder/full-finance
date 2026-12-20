#!/usr/bin/env node
/**
 * Copia módulos listados em DEPENDENCY_MAP (só front/src) para platform/finance-canonical/src/.
 * Não duplica motor/ nem legacy-web — o bundle esbuild resolve @motor/@legacy.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mapPath = path.join(root, 'platform/finance-canonical/DEPENDENCY_MAP.json');
const destRoot = path.join(root, 'platform/finance-canonical/src');
const frontRoot = path.join(root, 'front/src');

const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const extra = ['front/src/lib/types/finance.ts'];

const sources = [...new Set([...map.inputs, ...extra])]
    .filter((p) => p.startsWith('front/src/'))
    .sort();

if (!sources.length) {
    console.error('Nenhum módulo front/src no mapa.');
    process.exit(1);
}

for (const rel of sources) {
    const src = path.join(root, rel);
    if (!fs.existsSync(src)) {
        console.warn('Ausente (ignorado):', rel);
        continue;
    }
    const dest = path.join(destRoot, rel.replace('front/src/', ''));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
}

/** Stub de reexport no front — preserva imports existentes. */
const reexportBanner = (targetRel) =>
    `/** Reexport Fase 4 — implementação em platform/finance-canonical/src */\nexport * from '${targetRel}';\n`;

const skipFrontStub = new Set([
    'front/src/frentes/dashboard/domain/dashboardFacetStorage.ts',
    'front/src/frentes/dashboard/domain/walletMonthFlowSaldo.ts',
    'front/src/frentes/dinheiro/domain/expensePeriodListTotal.ts',
    'front/src/lib/uiChipPreferences.ts'
]);

for (const rel of sources) {
    if (skipFrontStub.has(rel)) continue;
    const frontFile = path.join(root, rel);
    const fromFrontToPlatform = path
        .relative(path.dirname(frontFile), path.join(destRoot, rel.replace('front/src/', '')))
        .replace(/\\/g, '/');
    fs.writeFileSync(frontFile, reexportBanner(`${fromFrontToPlatform}`));
}

console.log(`Migrados ${sources.length} arquivos → ${destRoot}`);
console.log('front/src: stubs de reexport gravados.');