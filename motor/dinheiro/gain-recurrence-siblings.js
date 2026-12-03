export function gainHasRecurrenceGroup(gain) {
    const gid = gain?.recurrenceGroupId ?? gain?.recurrence_group_id;
    return gid != null && String(gid).trim() !== '';
}

export function gainLegacySeriesFingerprint(gain) {
    if (!gain) return '';
    return [
        String(gain.description ?? '').trim(),
        String(gain.category ?? '').trim(),
        String(gain.subcategory ?? '').trim(),
        String(gain.accountId ?? gain.account_id ?? '').trim()
    ].join('\u0001');
}

/** Mesma descrição/categoria, sem conta — agrupa VR/Salário duplicado em contas diferentes. */
export function gainContentFingerprint(gain) {
    if (!gain) return '';
    return [
        String(gain.description ?? '').trim(),
        String(gain.category ?? '').trim(),
        String(gain.subcategory ?? '').trim()
    ].join('\u0001');
}

/** Mesma entrada lógica: prioriza fingerprint (2+ linhas), mesmo com vários `recurrenceGroupId`. */
export function resolveGainSeriesKey(gain, fpCounts) {
    if (!gain) return '';
    const fp = gainLegacySeriesFingerprint(gain);
    const n = fpCounts?.get(fp) || 0;
    if (fp && n >= 2) return `fp:${fp}`;
    const gid = String(gain.recurrenceGroupId ?? gain.recurrence_group_id ?? '').trim();
    if (gid) return `gid:${gid}`;
    return '';
}

export function gainAllowsRecurrenceEditScope(gain, peerGains) {
    if (!gain) return false;
    if (gainHasRecurrenceGroup(gain)) return true;
    const fp = gainLegacySeriesFingerprint(gain);
    if (fp) {
        let others = 0;
        for (const row of peerGains || []) {
            if (!row || String(row.id) === String(gain.id)) continue;
            if (gainLegacySeriesFingerprint(row) === fp) others += 1;
        }
        if (others >= 1) return true;
    }
    const content = gainContentFingerprint(gain);
    if (!content) return false;
    let contentPeers = 0;
    for (const row of peerGains || []) {
        if (!row || String(row.id) === String(gain.id)) continue;
        if (gainContentFingerprint(row) === content) contentPeers += 1;
    }
    return contentPeers >= 2;
}