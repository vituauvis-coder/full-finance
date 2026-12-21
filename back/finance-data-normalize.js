import { cofrinhoCivilDateIso } from '../motor/dinheiro/cofrinho-civil-date.js';
import { movementCivilDate } from '../motor/dinheiro/movement-date.js';

/** Competência/prazo Cofrinhos — `YYYY-MM-DD` civil (independente de TZ). */
export function normalizePgDateField(raw) {
    return cofrinhoCivilDateIso(raw);
}

/** Cofrinhos: referências mensais e prazos como ISO antes dos seletores canônicos. */
export function normalizeCofrinhoBundleParts(bundle) {
    const src = bundle && typeof bundle === 'object' ? bundle : {};
    const mapRef = (rows) =>
        (rows ?? []).map((row) => {
            const ref = normalizePgDateField(row.referenceMonth ?? row.reference_month);
            return ref != null ? { ...row, referenceMonth: ref } : row;
        });
    const mapGoals = (rows) =>
        (rows ?? []).map((row) => {
            const dl = normalizePgDateField(row.targetDeadline ?? row.target_deadline);
            return dl != null ? { ...row, targetDeadline: dl } : row;
        });
    return {
        cofrinhoBuckets: src.cofrinhoBuckets ?? [],
        cofrinhoApplications: mapRef(src.cofrinhoApplications),
        cofrinhoBucketGoals: mapGoals(src.cofrinhoBucketGoals),
        cofrinhoMonthlyBalances: mapRef(src.cofrinhoMonthlyBalances)
    };
}

export function userSafe(u) {
    if (!u) return null;
    const { passwordHash: _, ...rest } = u;
    return rest;
}

export function toFirestoreLikeDate(isoOrObj) {
    if (!isoOrObj) {
        const d = new Date(0);
        return { seconds: 0, nanoseconds: 0, toDate: () => d };
    }
    let d = movementCivilDate(isoOrObj);
    if (Number.isNaN(d.getTime())) d = new Date();
    const seconds = Math.floor(d.getTime() / 1000);
    return { seconds, nanoseconds: 0, toDate: () => d };
}

export function normalizeMovement(t) {
    if (t == null) return t;
    const out = { ...t, date: toFirestoreLikeDate(t.date) };
    if (t.revision != null && t.revision !== '') {
        const rev = Number(t.revision);
        if (Number.isFinite(rev)) out.revision = Math.floor(rev);
    }
    if (t.createdAt != null) {
        out.createdAt = toFirestoreLikeDate(t.createdAt);
    }
    if (t.referenceOnly != null) out.referenceOnly = Boolean(t.referenceOnly);
    if (t.isFixed != null) out.isFixed = Boolean(t.isFixed);
    const src = String(t.source ?? '').trim().toLowerCase();
    const ext = String(t.externalRef ?? t.external_ref ?? '').trim();
    if (src === 'pluggy' || ext.startsWith('pluggy:')) {
        const n = parseInt(String(t.installmentCount ?? t.installment_count ?? '1'), 10);
        if (Number.isFinite(n) && n > 1) out.installmentCount = 1;
    }
    return out;
}

export function normalizeUserDoc(u) {
    return {
        ...u,
        createdAt: u.createdAt ? toFirestoreLikeDate(u.createdAt) : toFirestoreLikeDate(new Date().toISOString())
    };
}