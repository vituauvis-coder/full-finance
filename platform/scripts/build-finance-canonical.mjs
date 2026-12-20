#!/usr/bin/env node
/**
 * Fase 4 — compila o builder canônico para platform/dist (sem import runtime de front/src no backend).
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const entry = path.join(root, 'platform/finance-canonical/index.ts');
const outdir = path.join(root, 'platform/dist/finance-canonical');
const metafile = path.join(root, 'platform/dist/finance-canonical-meta.json');

if (!fs.existsSync(entry)) {
    console.error('Entrada ausente:', entry);
    process.exit(1);
}

fs.mkdirSync(outdir, { recursive: true });

/** Alinha com front/vite.config.ts e front-ts-resolve-hook.mjs */
const aliasPlugin = {
    name: 'meu-mundo-alias',
    setup(build) {
        build.onResolve({ filter: /^@motor\// }, (args) => {
            const rel = args.path.slice('@motor/'.length).replace(/\.js$/, '');
            return { path: path.join(root, 'motor', `${rel}.js`) };
        });
        build.onResolve({ filter: /^@legacy\// }, (args) => {
            const rel = args.path.slice('@legacy/'.length).replace(/\.js$/, '');
            return { path: path.join(root, 'legacy-web', `${rel}.js`) };
        });
    }
};

const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: path.join(outdir, 'index.mjs'),
    metafile: true,
    sourcemap: true,
    logLevel: 'info',
    absWorkingDir: root,
    plugins: [aliasPlugin]
});

fs.writeFileSync(metafile, JSON.stringify(result.metafile, null, 2));

const inputs = Object.keys(result.metafile.inputs).sort();
const frontDeps = inputs.filter((p) => p.includes('front/src'));
fs.writeFileSync(
    path.join(root, 'platform/finance-canonical/DEPENDENCY_MAP.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), inputs, frontSrcDeps: frontDeps }, null, 2)
);

if (frontDeps.length > 0) {
    console.error('finance-canonical: bundle ainda referencia front/src:', frontDeps);
    process.exit(1);
}

console.log(`finance-canonical: ${inputs.length} módulos → ${path.join(outdir, 'index.mjs')}`);