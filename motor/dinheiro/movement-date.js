function toLocalNoon(y, monthIndex, day) {
    return new Date(y, monthIndex, day, 12, 0, 0, 0);
}

/** Dia civil local — evita `YYYY-MM-DD` virar véspera em UTC−3. */
export function movementCivilDate(dateField) {
    if (dateField == null) return new Date(NaN);
    if (typeof dateField === 'object' && dateField.seconds != null) {
        const d = new Date(Number(dateField.seconds) * 1000);
        if (Number.isNaN(d.getTime())) return new Date(NaN);
        return toLocalNoon(d.getFullYear(), d.getMonth(), d.getDate());
    }
    if (dateField instanceof Date) {
        if (Number.isNaN(dateField.getTime())) return new Date(NaN);
        const utcMidnight =
            dateField.getUTCHours() === 0 &&
            dateField.getUTCMinutes() === 0 &&
            dateField.getUTCSeconds() === 0 &&
            dateField.getUTCMilliseconds() === 0;
        if (utcMidnight) {
            return toLocalNoon(
                dateField.getUTCFullYear(),
                dateField.getUTCMonth(),
                dateField.getUTCDate()
            );
        }
        return toLocalNoon(dateField.getFullYear(), dateField.getMonth(), dateField.getDate());
    }
    if (typeof dateField === 'string') {
        const s = dateField.trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m && s.length <= 10) {
            return toLocalNoon(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        }
    }
    const d = movementDateToJsDate(dateField);
    if (Number.isNaN(d.getTime())) return new Date(NaN);
    return toLocalNoon(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Datas de movimentação — extraído de legacy-web/js/core/utils.js para o motor. */
export function movementDateToJsDate(dateField) {
    if (dateField == null) return new Date(NaN);
    if (dateField instanceof Date) return dateField;
    if (typeof dateField === 'object' && dateField.seconds != null) {
        return new Date(Number(dateField.seconds) * 1000);
    }
    if (typeof dateField === 'string' || typeof dateField === 'number') {
        const d = new Date(dateField);
        return d;
    }
    return new Date(NaN);
}

export function movementDateToUnixSeconds(dateField) {
    return Math.floor(movementDateToJsDate(dateField).getTime() / 1000);
}