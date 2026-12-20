/** Carrega o builder canônico compilado (Fase 4 — sem import de front/src). */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const loaderDir = path.dirname(fileURLToPath(import.meta.url));
const distUrl = pathToFileURL(path.join(loaderDir, '../platform/dist/finance-canonical/index.mjs')).href;

let cached;

async function loadModule() {
    if (!cached) {
        cached = await import(distUrl);
    }
    return cached;
}

export async function buildFinanceCanonicalPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceCanonicalPresentation(financeData, params);
}

export async function financeCanonicalPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_CANONICAL_PRESENTATION_VERSION;
}