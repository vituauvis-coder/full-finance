/**
 * Resolve imports do front/src em testes e no backend (presentation canônica).
 * - Sufixo .ts em imports relativos sem extensão.
 * - Alias @motor/* → motor/*
 * - Alias @legacy/* → legacy-web/*
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

function tryFile(basePath, suffix) {
    const candidate = basePath + suffix;
    if (fs.existsSync(candidate)) return candidate;
    return null;
}

export async function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@motor/')) {
        const rel = specifier.slice('@motor/'.length);
        const jsPath = path.join(repoRoot, 'motor', rel.endsWith('.js') ? rel : `${rel}.js`);
        return nextResolve(pathToFileURL(jsPath).href, context);
    }
    if (specifier.startsWith('@legacy/')) {
        const rel = specifier.slice('@legacy/'.length);
        const jsPath = path.join(repoRoot, 'legacy-web', rel.endsWith('.js') ? rel : `${rel}.js`);
        return nextResolve(pathToFileURL(jsPath).href, context);
    }
    if (specifier.startsWith('.') && !path.extname(specifier)) {
        const parent = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parent, specifier);
        const ts = tryFile(base, '.ts');
        if (ts) return nextResolve(pathToFileURL(ts).href, context);
        const tsx = tryFile(base, '.tsx');
        if (tsx) return nextResolve(pathToFileURL(tsx).href, context);
        const js = tryFile(base, '.js');
        if (js) return nextResolve(pathToFileURL(js).href, context);
    }
    return nextResolve(specifier, context);
}