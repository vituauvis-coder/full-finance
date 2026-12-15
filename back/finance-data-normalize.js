import { movementCivilDate } from '../motor/dinheiro/movement-date.js';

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