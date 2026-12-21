/** Carrega o builder canônico compilado (Fase 4 — sem import de front/src). */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { existsSync } from 'node:fs';

const loaderDir = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(loaderDir, '../platform/dist/finance-canonical/index.mjs');
const distUrl = pathToFileURL(distPath).href;

let cached;

async function loadModule() {
    if (!cached) {
        if (!existsSync(distPath)) {
            throw new Error(
                'finance-canonical: bundle ausente em platform/dist/finance-canonical/index.mjs — rode npm run build:finance-canonical'
            );
        }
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

export async function buildCofrinhoReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildCofrinhoReadPresentation(financeData, params);
}

export async function cofrinhoReadPresentationVersion() {
    const mod = await loadModule();
    return mod.COFRINHO_READ_PRESENTATION_VERSION;
}

export async function buildFinanceCalendarReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceCalendarReadPresentation(financeData, params);
}

export async function financeCalendarReadPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_CALENDAR_READ_PRESENTATION_VERSION;
}

export async function buildFinanceWalletReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceWalletReadPresentation(financeData, params);
}

export async function financeWalletReadPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_WALLET_READ_PRESENTATION_VERSION;
}

export async function buildFinanceInvoicesReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceInvoicesReadPresentation(financeData, params);
}

export async function financeInvoicesReadPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_INVOICES_READ_PRESENTATION_VERSION;
}

export async function buildFinanceFluxReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceFluxReadPresentation(financeData, params);
}

export async function financeFluxReadPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_FLUX_READ_PRESENTATION_VERSION;
}

export async function parseFinanceFluxReadQuery(query) {
    const mod = await loadModule();
    return mod.buildFluxReadParamsFromQuery(query);
}

export async function buildFinanceNotificationsReadPresentationFromBundle(financeData, params) {
    const mod = await loadModule();
    return mod.buildFinanceNotificationsReadPresentation(financeData, params);
}

export async function financeNotificationsReadPresentationVersion() {
    const mod = await loadModule();
    return mod.FINANCE_NOTIFICATIONS_READ_PRESENTATION_VERSION;
}

export async function buildNotificationsReadParamsFromQuery(query) {
    const mod = await loadModule();
    return mod.buildNotificationsReadParamsFromQuery(query);
}