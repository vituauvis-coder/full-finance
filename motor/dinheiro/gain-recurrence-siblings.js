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

export function gainAllowsRecurrenceEditScope(gain, peerGains) {
    if (!gain) return false;
    if (gainHasRecurrenceGroup(gain)) return true;
    const fp = gainLegacySeriesFingerprint(gain);
    if (!fp) return false;
    let others = 0;
    for (const row of peerGains || []) {
        if (!row || String(row.id) === String(gain.id)) continue;
        if (gainLegacySeriesFingerprint(row) === fp) others += 1;
    }
    if (others >= 1) return true;
    return false;
}