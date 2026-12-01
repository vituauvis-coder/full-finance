import { Fragment, useEffect, useMemo, useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { brlToForeignAmount, formatForeignMoney } from '@motor/viagens/trip-country-travel.js';
import { TripFeedZoneModules } from './TripFeedZoneModules';
import type { Trip } from '../../types';
import type { TripDraft } from '../ViagemFicha';
import {
    buildTripDiaryFeed,
    type TripDiaryDayEntry,
    type TripDiaryHighlight,
    type TripDiaryTimeTwin,
    type TripFeedCityPin
} from '../../domain/tripDiaryFeed';
import { useTaxFxQuotes } from '../../hooks/useTaxFxQuotes';
import { isCheckDone } from '../../domain/tripChecklistUtils';
import { formatBRL } from '../../utils/map-utils';
import '../../styles/viagens-dash-hero.css';
import '../../styles/trip-feed.css';
import '../../styles/viagens-canvas.css';

type Props = {
    trip: Trip;
    draft: TripDraft;
};

function FeedCountdownCard({ countdown }: { countdown: ReturnType<typeof buildTripDiaryFeed>['countdown'] }) {
    if (countdown.mode === 'done') {
        return (
            <div className="trip-feed__countdown trip-feed__countdown--done">
                <MaterialIcon name="check_circle" variant="app" opticalSize={22} />
                <span className="trip-feed__countdown-done-label">{countdown.label}</span>
            </div>
        );
    }

    const unit =
        countdown.days == null
            ? null
            : countdown.days === 1
              ? 'dia'
              : countdown.days === 0
                ? 'hoje'
                : 'dias';

    const stackLines =
        countdown.suffix &&
        countdown.days != null &&
        unit &&
        unit !== 'hoje' &&
        (countdown.mode === 'until_start' || countdown.mode === 'until_end');

    if (stackLines) {
        return (
            <div
                className={`trip-feed__countdown trip-feed__countdown--stack${
                    countdown.mode === 'until_end' ? ' trip-feed__countdown--live' : ''
                }`}
                aria-live="polite"
            >
                <p className="trip-feed__countdown-prelude">
                    <MaterialIcon
                        name={countdown.mode === 'until_end' ? 'flight_land' : 'flight_takeoff'}
                        variant="app"
                        opticalSize={14}
                    />
                    <span>{countdown.label}</span>
                </p>
                <p className="trip-feed__countdown-metric" aria-label={`${countdown.days} ${unit}`}>
                    <strong className="trip-feed__countdown-days">{countdown.days}</strong>
                    <span className="trip-feed__countdown-unit">{unit}</span>
                </p>
                <p className="trip-feed__countdown-tail">{countdown.suffix}</p>
            </div>
        );
    }

    const leadText = [countdown.label, countdown.suffix].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

    return (
        <div
            className={`trip-feed__countdown${countdown.mode === 'until_end' ? ' trip-feed__countdown--live' : ''}`}
            aria-live="polite"
        >
            {leadText ? (
                <p className="trip-feed__countdown-copy">
                    <MaterialIcon
                        name={countdown.mode === 'until_end' ? 'flight_land' : 'flight_takeoff'}
                        variant="app"
                        opticalSize={14}
                    />
                    <span className="trip-feed__countdown-lead">{leadText}</span>
                </p>
            ) : null}
            <div className="trip-feed__countdown-metric">
                {countdown.days != null ? (
                    <>
                        <strong className="trip-feed__countdown-days">{countdown.days}</strong>
                        {unit && unit !== 'hoje' ? (
                            <span className="trip-feed__countdown-unit">{unit}</span>
                        ) : null}
                    </>
                ) : (
                    <MaterialIcon name="hourglass_empty" variant="app" opticalSize={28} />
                )}
            </div>
        </div>
    );
}

function FeedCityTrail({ cities }: { cities: TripFeedCityPin[] }) {
    if (!cities.length) return null;

    const last = cities.length - 1;

    return (
        <nav className="trip-feed__route trip-feed__route--timeline" aria-label="Trechos do roteiro">
            <ol className="trip-feed__timeline">
                {cities.map((city, index) => (
                    <li
                        key={city.id}
                        className={`trip-feed__timeline-node${index === 0 ? ' is-origin' : ''}${index === last ? ' is-dest' : ''}`}
                    >
                        <span className="trip-feed__timeline-marker" aria-hidden />
                        <span className="trip-feed__timeline-label" title={city.sub || undefined}>
                            {city.name}
                        </span>
                    </li>
                ))}
            </ol>
        </nav>
    );
}

const DIARY_DAYS_PER_PAGE = 10;

function DayBudget({
    day,
    rates,
    variant = 'card'
}: {
    day: TripDiaryDayEntry;
    rates: Record<string, number> | null | undefined;
    variant?: 'card' | 'inline';
}) {
    const hasAmount = day.budget.amount != null && Boolean(day.budget.formatted);
    const code = (day.currencyCode || 'BRL').toUpperCase();
    const showFx = code !== 'BRL';
    const fx = hasAmount && showFx ? brlToForeignAmount(day.budget.amount!, code, rates ?? undefined) : null;
    const foreign = fx && fx.code !== 'BRL' ? formatForeignMoney(fx.amount, fx.code) : null;
    const rate = showFx ? rates?.[code] : null;

    const rateLabel = !hasAmount
        ? 'Sem teto diário'
        : showFx
          ? rate != null
              ? `1 ${code} ≈ ${formatBRL(rate)}`
              : `Moeda local: ${code}`
          : 'Real (BRL)';

    const compact = variant === 'inline';

    return (
        <div
            className={`trip-feed__budget trip-feed__budget--${variant}${hasAmount ? '' : ' trip-feed__budget--empty'}`}
            title={compact ? rateLabel : undefined}
        >
            <span className="trip-feed__budget-label">Carteira</span>
            <strong className={`trip-feed__budget-brl${hasAmount ? '' : ' trip-feed__budget-brl--muted'}`}>
                {hasAmount ? day.budget.formatted : '—'}
            </strong>
            {hasAmount && showFx ? (
                <span className="trip-feed__budget-fx">{foreign ?? `— ${code}`}</span>
            ) : null}
            {compact ? null : <span className="trip-feed__budget-rate">{rateLabel}</span>}
        </div>
    );
}

function HighlightTimes({ times, stacked }: { times: TripDiaryTimeTwin[]; stacked?: boolean }) {
    return (
        <div
            className={`trip-feed__hl-times${stacked ? ' trip-feed__hl-times--stacked' : ''}`}
            aria-label="Horários"
        >
            {times.map((t, i) => (
                <Fragment key={`${t.role}-${t.label}`}>
                    {i > 0 ? <span className="trip-feed__hl-time-sep" aria-hidden>→</span> : null}
                    <span
                        className={`trip-feed__hl-time trip-feed__hl-time--${t.role}`}
                        data-tip={t.tip}
                        aria-label={t.tip}
                    >
                        {!stacked ? (
                            <span className="trip-feed__hl-time-flag" aria-hidden>
                                {t.flag}
                            </span>
                        ) : null}
                        <time className="trip-feed__hl-time-hm" dateTime={t.hm}>
                            {t.hm}
                        </time>
                    </span>
                </Fragment>
            ))}
        </div>
    );
}

function highlightIcon(kind: TripDiaryHighlight['kind']): string {
    if (kind === 'flight') return 'flight_takeoff';
    if (kind === 'remote') return 'laptop_mac';
    if (kind === 'activity') return 'local_activity';
    return 'info';
}

function cityTagLabel(day: TripDiaryDayEntry): string {
    const place = day.placeName.trim();
    const country = day.countryLabel.trim();
    if (!place || place.toLowerCase() === country.toLowerCase()) return '';
    return place;
}

function FeedDayCard({
    day,
    rates,
    expanded,
    onToggle
}: {
    day: TripDiaryDayEntry;
    rates: Record<string, number> | null | undefined;
    expanded: boolean;
    onToggle: () => void;
}) {
    const panelId = `trip-feed-panel-${day.dayKey}`;
    const dateLine = day.label
        ? (() => {
              const short = day.label.short.trim();
              const m = short.match(/^(\d+)\s+(.+)$/);
              const week = (day.label.week || '').replace(/\.$/, '');
              if (m) return `${week} ${m[1]} ${m[2]}`;
              return `${week} ${short}`.trim();
          })()
        : null;

    const city = cityTagLabel(day);
    const where = city || day.countryLabel.trim() || '—';

    return (
        <article
            className={`trip-feed__day${day.isToday ? ' trip-feed__day--today' : ''}${expanded ? ' is-expanded' : ' is-collapsed'}`}
            id={`trip-feed-day-${day.dayKey}`}
        >
            <header className="trip-feed__day-head">
                <button
                    type="button"
                    className="trip-feed__day-toggle"
                    onClick={onToggle}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                >
                    <span className="trip-feed__day-chev" aria-hidden>
                        <MaterialIcon name={expanded ? 'expand_more' : 'chevron_right'} variant="app" opticalSize={22} />
                    </span>
                    <span className="trip-feed__day-title">
                        <span className="trip-feed__day-index">Dia {day.dayIndex}</span>
                        {dateLine ? (
                            <>
                                <span className="trip-feed__day-sep" aria-hidden>
                                    ·
                                </span>
                                <time className="trip-feed__day-date" title={day.label?.long}>
                                    {dateLine}
                                </time>
                            </>
                        ) : null}
                    </span>
                </button>
                <span className="trip-feed__day-where" title={where}>
                    <span className="trip-feed__day-where-flag" aria-hidden>
                        {day.countryFlag || ''}
                    </span>
                    <span className="trip-feed__day-where-city">{where}</span>
                </span>
                <div className="trip-feed__day-head-end">
                    {day.isToday ? <span className="trip-feed__day-live">Hoje</span> : null}
                    <div className="trip-feed__day-wallet" aria-label={`Carteira do dia ${day.dayIndex}`}>
                        <DayBudget day={day} rates={rates} variant="card" />
                    </div>
                </div>
            </header>

            <div className="trip-feed__day-panel" id={panelId} hidden={!expanded}>
                <div className="trip-feed__day-main">
                    {day.highlights.length > 0 ? (
                        <ul className="trip-feed__highlights">
                            {day.highlights.map((h) => (
                                <li key={h.id} className={`trip-feed__hl trip-feed__hl--${h.kind}`}>
                                    <div className="trip-feed__hl-row">
                                        <span className="trip-feed__hl-icon" aria-hidden>
                                            <MaterialIcon
                                                name={highlightIcon(h.kind)}
                                                variant="app"
                                                opticalSize={16}
                                            />
                                        </span>
                                        <div className="trip-feed__hl-copy">
                                            <span className="trip-feed__hl-text">{h.text}</span>
                                            {h.times?.length ? <HighlightTimes times={h.times} stacked /> : null}
                                            {h.sub ? <span className="trip-feed__hl-sub">{h.sub}</span> : null}
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="trip-feed__day-empty">Sem atividades neste dia</p>
                    )}

                    {day.checklist.length > 0 ? (
                        <section className="trip-feed__checks" aria-label={`Checklist do dia ${day.dayIndex}`}>
                            <h4 className="trip-feed__checks-title">Checklist</h4>
                            <ul>
                                {day.checklist.map((c) => (
                                    <li key={c.id} className={isCheckDone(c) ? 'is-done' : undefined}>
                                        <MaterialIcon
                                            name={isCheckDone(c) ? 'check_circle' : 'radio_button_unchecked'}
                                            variant="app"
                                            opticalSize={14}
                                        />
                                        <span>{c.title?.trim() || 'Tarefa'}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                </div>
            </div>
        </article>
    );
}

export function TripFeedSection({ trip, draft }: Props) {
    const feed = useMemo(() => buildTripDiaryFeed(draft, trip), [draft, trip]);
    const { quotes } = useTaxFxQuotes();
    const rates = quotes?.rates;
    const [expandedByKey, setExpandedByKey] = useState<Record<string, boolean>>({});
    const [dayPage, setDayPage] = useState(1);

    const totalDays = feed.days.length;
    const dayPageCount = Math.max(1, Math.ceil(totalDays / DIARY_DAYS_PER_PAGE));
    const dayPageClamped = Math.min(dayPage, dayPageCount);
    const dayPageStart = (dayPageClamped - 1) * DIARY_DAYS_PER_PAGE;
    const pageDays = useMemo(
        () => feed.days.slice(dayPageStart, dayPageStart + DIARY_DAYS_PER_PAGE),
        [feed.days, dayPageStart]
    );
    const dayPageEnd = totalDays === 0 ? 0 : Math.min(dayPageStart + DIARY_DAYS_PER_PAGE, totalDays);

    useEffect(() => {
        const todayIdx = feed.days.findIndex((d) => d.isToday);
        if (todayIdx >= 0) {
            setDayPage(Math.floor(todayIdx / DIARY_DAYS_PER_PAGE) + 1);
        } else {
            setDayPage(1);
        }
    }, [trip.id, draft.startsOn, draft.endsOn]);

    useEffect(() => {
        if (dayPage > dayPageCount) setDayPage(dayPageCount);
    }, [dayPage, dayPageCount]);

    useEffect(() => {
        setExpandedByKey((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const d of feed.days) {
                if (!(d.dayKey in next)) {
                    next[d.dayKey] = d.isToday;
                    changed = true;
                }
            }
            for (const key of Object.keys(next)) {
                if (!feed.days.some((d) => d.dayKey === key)) {
                    delete next[key];
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [feed.days]);

    if (!draft.startsOn || !draft.endsOn) return null;

    return (
        <section className="trip-feed trip-feed--diary-layout" aria-label="Diário da viagem">
            <div className="trip-feed__layout">
                <aside className="trip-feed__rail" aria-label="Contagem e horários">
                    <div className="trip-feed__rail-section trip-feed__rail-section--countdown trip-feed__rail-card">
                        <FeedCountdownCard countdown={feed.countdown} />
                    </div>
                    {feed.cityTrail.length ? (
                        <div className="trip-feed__rail-section trip-feed__rail-section--route trip-feed__rail-card">
                            <FeedCityTrail cities={feed.cityTrail} />
                        </div>
                    ) : null}
                    <div className="trip-feed__rail-section trip-feed__rail-section--zones trip-feed__rail-card">
                        <TripFeedZoneModules zones={feed.clocks} />
                    </div>
                </aside>

                <div className="trip-feed__layout-split" aria-hidden />

                <div className="trip-feed__main">
                    <div className="trip-feed__diary-shell">
                        <ol className="trip-feed__diary" aria-label="Diário por dia">
                            {pageDays.map((day) => (
                                <li key={day.dayKey} className="trip-feed__diary-item">
                                    <FeedDayCard
                                        day={day}
                                        rates={rates}
                                        expanded={expandedByKey[day.dayKey] ?? false}
                                        onToggle={() =>
                                            setExpandedByKey((prev) => ({
                                                ...prev,
                                                [day.dayKey]: !(prev[day.dayKey] ?? false)
                                            }))
                                        }
                                    />
                                </li>
                            ))}
                        </ol>
                        {totalDays > DIARY_DAYS_PER_PAGE ? (
                            <nav
                                className="trip-feed__diary-pagination"
                                aria-label="Paginação do diário"
                            >
                                <button
                                    type="button"
                                    className="trip-feed__diary-pagination-btn"
                                    disabled={dayPageClamped <= 1}
                                    aria-label="Página anterior de dias"
                                    onClick={() => setDayPage((p) => Math.max(1, p - 1))}
                                >
                                    <MaterialIcon name="chevron_left" variant="app" opticalSize={20} />
                                </button>
                                <p className="trip-feed__diary-pagination-meta">
                                    Dias{' '}
                                    <strong>
                                        {totalDays === 0 ? 0 : dayPageStart + 1}–{dayPageEnd}
                                    </strong>{' '}
                                    de {totalDays}
                                    <span className="trip-feed__diary-pagination-sep" aria-hidden>
                                        ·
                                    </span>
                                    Página {dayPageClamped} de {dayPageCount}
                                </p>
                                <button
                                    type="button"
                                    className="trip-feed__diary-pagination-btn"
                                    disabled={dayPageClamped >= dayPageCount}
                                    aria-label="Próxima página de dias"
                                    onClick={() => setDayPage((p) => Math.min(dayPageCount, p + 1))}
                                >
                                    <MaterialIcon name="chevron_right" variant="app" opticalSize={20} />
                                </button>
                            </nav>
                        ) : null}
                    </div>
                </div>
            </div>
        </section>
    );
}