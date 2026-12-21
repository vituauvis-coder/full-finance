/** Civil clock for notifications — America/Recife (paridade calendário / fluxo). */

const TZ = 'America/Recife';

export type CivilParts = {
    year: number;
    monthIndex: number;
    day: number;
    yearMonth: string;
};

export function civilPartsInRecife(at: Date): CivilParts {
    const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    const parts = fmt.formatToParts(at);
    const year = parseInt(parts.find((p) => p.type === 'year')?.value ?? '1970', 10);
    const month = parseInt(parts.find((p) => p.type === 'month')?.value ?? '1', 10);
    const day = parseInt(parts.find((p) => p.type === 'day')?.value ?? '1', 10);
    const monthIndex = month - 1;
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;
    return { year, monthIndex, day, yearMonth };
}

/** Meia-noite civil em Recife para a data civil de `at`. */
export function startOfCivilDayRecife(at: Date): Date {
    const { year, monthIndex, day } = civilPartsInRecife(at);
    const guessUtc = Date.UTC(year, monthIndex, day, 3, 0, 0, 0);
    for (let h = 0; h < 48; h++) {
        const candidate = new Date(guessUtc + h * 3600_000);
        const p = civilPartsInRecife(candidate);
        if (p.year === year && p.monthIndex === monthIndex && p.day === day) {
            for (let m = 0; m < 180; m++) {
                const finer = new Date(candidate.getTime() - m * 60_000);
                const pf = civilPartsInRecife(finer);
                if (pf.year !== year || pf.monthIndex !== monthIndex || pf.day !== day) {
                    return new Date(finer.getTime() + 60_000);
                }
            }
            return candidate;
        }
    }
    return new Date(year, monthIndex, day);
}

/** `YYYY-MM-DD` civil em Recife para um instante (não usar `toISOString().slice(0,10)`). */
export function civilDateKeyFromInstant(at: Date): string {
    const p = civilPartsInRecife(at);
    const mm = String(p.monthIndex + 1).padStart(2, '0');
    const dd = String(p.day).padStart(2, '0');
    return `${p.year}-${mm}-${dd}`;
}

/** Data civil a partir de ISO com hora ou só dia; sem converter dia civil via UTC. */
export function civilDateKeyFromField(value: Date | string | null | undefined, fallback?: Date): string {
    if (value == null || value === '') {
        return fallback ? civilDateKeyFromInstant(fallback) : '1970-01-01';
    }
    if (typeof value === 'string') {
        const dayOnly = value.trim().match(/^(\d{4}-\d{2}-\d{2})$/);
        if (dayOnly) return dayOnly[1];
        const parsed = new Date(value);
        if (!Number.isNaN(parsed.getTime())) return civilDateKeyFromInstant(parsed);
        return fallback ? civilDateKeyFromInstant(fallback) : '1970-01-01';
    }
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return civilDateKeyFromInstant(value);
    }
    return fallback ? civilDateKeyFromInstant(fallback) : '1970-01-01';
}

export function parseIsoDateKey(iso: string | null | undefined): Date | null {
    if (!iso || typeof iso !== 'string') return null;
    const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const d = parseInt(m[3], 10);
    return startOfCivilDayRecife(new Date(Date.UTC(y, mo, d, 12, 0, 0)));
}

/** Meses civis Recife tocados pelo intervalo [hoje, hoje + horizonDays] (inclusivo). */
export function civilMonthsInHorizon(
    now: Date,
    horizonDays: number
): { year: number; monthIndex: number }[] {
    const start = civilPartsInRecife(now);
    const endMs = startOfCivilDayRecife(now).getTime() + horizonDays * 86_400_000;
    const end = civilPartsInRecife(new Date(endMs));
    const out: { year: number; monthIndex: number }[] = [];
    let y = start.year;
    let m = start.monthIndex;
    while (y < end.year || (y === end.year && m <= end.monthIndex)) {
        out.push({ year: y, monthIndex: m });
        m += 1;
        if (m > 11) {
            m = 0;
            y += 1;
        }
    }
    return out;
}

export function notificationHorizonDateKeys(
    now: Date,
    horizonDays: number
): { todayKey: string; horizonEndKey: string } {
    return {
        todayKey: civilDateKeyFromInstant(now),
        horizonEndKey: civilDateKeyFromInstant(
            new Date(startOfCivilDayRecife(now).getTime() + horizonDays * 86_400_000)
        )
    };
}

export function daysBetweenCivil(fromDay: Date, toDay: Date): number {
    const a = startOfCivilDayRecife(fromDay).getTime();
    const b = startOfCivilDayRecife(toDay).getTime();
    return Math.round((b - a) / 86_400_000);
}

export function formatPtBrDate(isoOrDate: Date | string): string {
    const d = typeof isoOrDate === 'string' ? parseIsoDateKey(isoOrDate) : isoOrDate;
    if (!d) return '';
    return d.toLocaleDateString('pt-BR', { timeZone: TZ });
}

export function formatMoneyBrl(amount: number, currency = 'BRL'): string {
    const n = Number(amount) || 0;
    try {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(n);
    } catch {
        return `R$ ${n.toFixed(2).replace('.', ',')}`;
    }
}

export const NOTIFICATION_TIME_ZONE = TZ;