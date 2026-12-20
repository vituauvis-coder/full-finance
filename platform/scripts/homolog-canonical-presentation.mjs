#!/usr/bin/env node
/**
 * Homologação local Web × contrato canônico (mesmo bundle, mesma sessão lógica).
 * Uso:
 *   export DATABASE_URL=…
 *   export HOMOLOG_USER_ID=<uuid>
 *   node --import file://$PWD/platform/scripts/register-front-ts-hook.mjs \
 *     --experimental-strip-types platform/scripts/homolog-canonical-presentation.mjs \
 *     --period month-12 --year 2026 [--repeat 5]
 *
 * Saída: JSON em stdout (redirecione para arquivo gitignored; não commitar valores reais).
 */
import { compareWebDashboardToCanonicalPresentation } from '../../front/src/frentes/presentation/financeCanonicalWebParity.ts';
import { buildFinanceCanonicalPresentation } from '../../front/src/frentes/presentation/financeCanonicalPresentation.ts';

const args = process.argv.slice(2);
function flag(name, fallback) {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const uid = process.env.HOMOLOG_USER_ID?.trim();
if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL obrigatório');
    process.exit(1);
}
if (!uid) {
    console.error('HOMOLOG_USER_ID obrigatório (uuid do usuário autenticado)');
    process.exit(1);
}

const period = flag('--period', 'month-12');
const civilYear = parseInt(flag('--year', String(new Date().getFullYear())), 10);
const throughDayRaw = flag('--through-day', '');
const throughDay = throughDayRaw ? parseInt(throughDayRaw, 10) : undefined;
const repeat = parseInt(flag('--repeat', '3'), 10);
const now = new Date();

const { buildFinanceDataPayloadReadOnly } = await import('../../back/finance-data-bundle.js');

const bundle = await buildFinanceDataPayloadReadOnly(uid);
const params = { period, civilYear, throughDay, now };

const runs = [];
for (let i = 0; i < repeat; i++) {
    const cmp = compareWebDashboardToCanonicalPresentation(bundle, params);
    const presJson = JSON.stringify(cmp.presentation);
    runs.push({
        run: i + 1,
        allZeroDelta: cmp.allZeroDelta,
        rows: cmp.rows,
        presentationHash: presJson.length
    });
}

const deterministic = runs.every((r) => r.presentationHash === runs[0].presentationHash && r.allZeroDelta === runs[0].allZeroDelta);

console.log(
    JSON.stringify(
        {
            homologation: '04.4B.2.1',
            userId: uid,
            period,
            civilYear,
            throughDay: throughDay ?? null,
            repeat,
            deterministic,
            runs
        },
        null,
        2
    )
);