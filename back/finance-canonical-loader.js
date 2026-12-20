/** Carrega o builder canônico (TypeScript) no processo do backend. */
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const loaderDir = path.dirname(fileURLToPath(import.meta.url));
const hookPath = path.join(loaderDir, '../platform/scripts/front-ts-resolve-hook.mjs');
if (!globalThis.__lifeosFrontTsResolveHook) {
    register(pathToFileURL(hookPath));
    globalThis.__lifeosFrontTsResolveHook = true;
}

let cached;

export async function buildFinanceCanonicalPresentationFromBundle(financeData, params) {
    if (!cached) {
        cached = await import('../front/src/frentes/presentation/financeCanonicalPresentation.ts');
    }
    return cached.buildFinanceCanonicalPresentation(financeData, params);
}

export async function financeCanonicalPresentationVersion() {
    if (!cached) {
        cached = await import('../front/src/frentes/presentation/financeCanonicalPresentation.ts');
    }
    return cached.FINANCE_CANONICAL_PRESENTATION_VERSION;
}