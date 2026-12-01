import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties
} from 'react';
import { createPortal } from 'react-dom';
import { MaterialIcon } from '../../icons/MaterialIcon';
import { releaseTaskMetaOverlay, requestTaskMetaOverlayOpen } from '../../../lib/taskMetaOverlayCoordinator';
import {
    coerceDayKey,
    cursorFromDayKey,
    formatDateCompactPt,
    formatDateLabelPt,
    isDayKeyInRange,
    monthGridCellsLifeOS,
    monthTitlePt,
    todayKey,
    WEEK_SHORT_PT
} from '../../../lib/calendarUi';
import { DatePickerMonthGrid } from './DatePickerMonthGrid';
import { DatePickerPeriodNav } from './DatePickerPeriodNav';
import { DatePickerRecurrenceCustom } from './DatePickerRecurrenceCustom';
import { DatePickerRecurrenceMenu } from './DatePickerRecurrenceMenu';
import { taskRecurrenceLabel, type TaskRecurrenceRule } from '../../../frentes/tarefas/domain/taskRecurrence';
import {
    type PopCoords,
    type PopoverPlacement,
    popoverCoordsFromTrigger,
    resolvePopoverPlacement
} from './popoverCoords';

const POP_LAYOUT = {
    widthPx: 296,
    anchorHeightPx: 360,
    anchorHeightWithTimePx: 430,
    anchorHeightWithRecurrencePx: 420,
    anchorHeightWithTimeRecurrencePx: 470,
    anchorHeightWithRecurrenceMenuPx: 560,
    anchorRecurrenceCustomPx: 400
};

export type DatePickerProps = {
    id?: string;
    value: string;
    onChange: (isoDate: string) => void;
    disabled?: boolean;
    required?: boolean;
    min?: string;
    max?: string;
    placeholder?: string;
    className?: string;
    'aria-label'?: string;
    /** Horário opcional dentro do popover (tarefa pode ficar sem data). */
    showTime?: boolean;
    timeStart?: string;
    timeEnd?: string;
    onTimeStartChange?: (value: string) => void;
    onTimeEndChange?: (value: string) => void;
    /** Repetição (tarefas): configurada dentro do popover. */
    showRecurrence?: boolean;
    recurrence?: TaskRecurrenceRule | null;
    onRecurrenceChange?: (value: TaskRecurrenceRule | null) => void;
    /** `compact` = DD/MM/aa no trigger (campos estreitos). */
    labelFormat?: 'default' | 'compact';
};

export function DatePicker({
    id,
    value,
    onChange,
    disabled = false,
    required = false,
    min,
    max,
    placeholder = 'Selecionar data',
    className = '',
    'aria-label': ariaLabel,
    showTime = false,
    timeStart = '',
    timeEnd = '',
    onTimeStartChange,
    onTimeEndChange,
    showRecurrence = false,
    recurrence = null,
    onRecurrenceChange,
    labelFormat = 'default'
}: DatePickerProps) {
    const fallbackId = useId();
    const fieldId = id ?? fallbackId;
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popRef = useRef<HTMLDivElement>(null);
    const placementRef = useRef<PopoverPlacement | null>(null);
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<PopCoords | null>(null);
    const [panel, setPanel] = useState<'days' | 'months' | 'recurrence-custom'>('days');
    const [recurrenceMenuOpen, setRecurrenceMenuOpen] = useState(false);
    const closePop = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (open) requestTaskMetaOverlayOpen(closePop);
        else releaseTaskMetaOverlay(closePop);
    }, [open, closePop]);

    useEffect(() => () => releaseTaskMetaOverlay(closePop), [closePop]);

    const dateKey = coerceDayKey(value) ?? '';
    const [cursor, setCursor] = useState(() => cursorFromDayKey(dateKey || todayKey()));

    const popHeight = useMemo(() => {
        if (panel === 'recurrence-custom') return POP_LAYOUT.anchorRecurrenceCustomPx;
        if (recurrenceMenuOpen && showRecurrence) return POP_LAYOUT.anchorHeightWithRecurrenceMenuPx;
        if (showTime && showRecurrence) return POP_LAYOUT.anchorHeightWithTimeRecurrencePx;
        if (showTime) return POP_LAYOUT.anchorHeightWithTimePx;
        if (showRecurrence) return POP_LAYOUT.anchorHeightWithRecurrencePx;
        return POP_LAYOUT.anchorHeightPx;
    }, [panel, recurrenceMenuOpen, showRecurrence, showTime]);

    const updateCoords = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        if (!placementRef.current) {
            placementRef.current = resolvePopoverPlacement(trigger, popHeight);
        }
        setCoords(popoverCoordsFromTrigger(trigger, placementRef.current, { ...POP_LAYOUT, anchorHeightPx: popHeight }));
    }, [popHeight]);

    useEffect(() => {
        if (dateKey) setCursor(cursorFromDayKey(dateKey));
    }, [dateKey]);

    useEffect(() => {
        if (!open) return;
        setPanel('days');
        setRecurrenceMenuOpen(false);
        setCursor(cursorFromDayKey(dateKey || todayKey()));
    }, [open, dateKey]);

    useLayoutEffect(() => {
        if (!open) return;
        updateCoords();
        const align = requestAnimationFrame(() => updateCoords());
        window.addEventListener('resize', updateCoords);
        window.addEventListener('scroll', updateCoords, true);
        return () => {
            cancelAnimationFrame(align);
            window.removeEventListener('resize', updateCoords);
            window.removeEventListener('scroll', updateCoords, true);
        };
    }, [open, updateCoords]);

    useEffect(() => {
        if (!open) placementRef.current = null;
    }, [open]);

    useEffect(() => {
        if (!open) return;
        placementRef.current = null;
    }, [open, popHeight, recurrenceMenuOpen, panel]);

    useEffect(() => {
        if (!open) return;
        const onPointer = (e: MouseEvent) => {
            const t = e.target as Node;
            if (triggerRef.current?.contains(t) || popRef.current?.contains(t)) return;
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setOpen(false);
        };
        document.addEventListener('mousedown', onPointer, true);
        window.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('mousedown', onPointer, true);
            window.removeEventListener('keydown', onKey, true);
        };
    }, [open]);

    const cells = useMemo(() => monthGridCellsLifeOS(cursor.year, cursor.month), [cursor.year, cursor.month]);
    const today = todayKey();
    const timeSuffix =
        showTime && timeStart
            ? timeEnd && timeEnd !== timeStart
              ? ` ${timeStart}–${timeEnd}`
              : ` ${timeStart}`
            : '';
    const dateLabel =
        dateKey && labelFormat === 'compact' ? formatDateCompactPt(dateKey) : dateKey ? formatDateLabelPt(dateKey) : '';
    const recurrenceSuffix =
        showRecurrence && recurrence ? ` · ${taskRecurrenceLabel(recurrence, dateKey).toLowerCase()}` : '';
    const label = dateKey ? `${dateLabel}${timeSuffix}${recurrenceSuffix}` : placeholder;

    function selectDay(key: string) {
        if (!isDayKeyInRange(key, min, max)) return;
        onChange(key);
        if (!showTime) setOpen(false);
    }

    function toggleOpen() {
        if (disabled) return;
        if (open) setOpen(false);
        else {
            if (triggerRef.current) {
                placementRef.current = resolvePopoverPlacement(triggerRef.current, popHeight);
                setCoords(
                    popoverCoordsFromTrigger(triggerRef.current, placementRef.current, {
                        ...POP_LAYOUT,
                        anchorHeightPx: popHeight
                    })
                );
            }
            setOpen(true);
        }
    }

    const popStyle: CSSProperties | undefined = coords
        ? { top: coords.top, left: coords.left, width: coords.width, maxHeight: coords.maxHeight }
        : undefined;

    const portal =
        open && coords ? (
            <div
                ref={popRef}
                className="ui-date-picker__pop"
                role="dialog"
                aria-label="Calendário"
                style={popStyle}
            >
                {panel === 'recurrence-custom' && showRecurrence && onRecurrenceChange ? (
                    <DatePickerRecurrenceCustom
                        dateKey={dateKey || todayKey()}
                        value={recurrence}
                        onChange={onRecurrenceChange}
                        onBack={() => setPanel('days')}
                        onDone={() => {
                            setPanel('days');
                            setRecurrenceMenuOpen(false);
                        }}
                    />
                ) : panel === 'months' ? (
                    <DatePickerMonthGrid
                        year={cursor.year}
                        selectedMonth={cursor.month}
                        min={min}
                        max={max}
                        onYearChange={(year) => setCursor((c) => ({ ...c, year }))}
                        onMonthPick={(monthIndex) => {
                            setCursor((c) => ({ ...c, month: monthIndex }));
                            setPanel('days');
                        }}
                        onBackToDays={() => setPanel('days')}
                    />
                ) : (
                    <>
                        <div className="ui-date-picker__scroll">
                        <DatePickerPeriodNav
                            cursor={cursor}
                            min={min}
                            max={max}
                            onCursorChange={setCursor}
                            onOpenMonthGrid={() => setPanel('months')}
                        />
                        <div className="ui-date-picker__week" aria-hidden="true">
                            {WEEK_SHORT_PT.map((d) => (
                                <span key={d}>{d.replace('.', '').slice(0, 3)}</span>
                            ))}
                        </div>
                        <div
                            className="ui-date-picker__grid"
                            role="grid"
                            aria-label={monthTitlePt(cursor.year, cursor.month)}
                        >
                            {cells.map((cell, i) => {
                                if (!cell.key || cell.day == null) {
                                    return <span key={`empty-${i}`} className="ui-date-picker__day is-empty" />;
                                }
                                const isSel = dateKey === cell.key;
                                const isToday = cell.key === today;
                                const outOfRange = !isDayKeyInRange(cell.key, min, max);
                                return (
                                    <button
                                        key={cell.key}
                                        type="button"
                                        role="gridcell"
                                        disabled={outOfRange}
                                        className={[
                                            'ui-date-picker__day',
                                            isSel ? 'is-on' : '',
                                            isToday ? 'is-today' : '',
                                            outOfRange ? 'is-disabled' : ''
                                        ]
                                            .filter(Boolean)
                                            .join(' ')}
                                        onClick={() => selectDay(cell.key!)}
                                    >
                                        {cell.day}
                                    </button>
                                );
                            })}
                        </div>
                        {showTime ? (
                            <div className="ui-date-picker__time-row">
                                <label className="ui-date-picker__time-field">
                                    <span>Início</span>
                                    <input
                                        type="time"
                                        value={timeStart}
                                        onChange={(e) => onTimeStartChange?.(e.target.value)}
                                    />
                                </label>
                                <label className="ui-date-picker__time-field">
                                    <span>Fim</span>
                                    <input
                                        type="time"
                                        value={timeEnd}
                                        onChange={(e) => onTimeEndChange?.(e.target.value)}
                                    />
                                </label>
                            </div>
                        ) : null}
                        {showRecurrence && onRecurrenceChange ? (
                            <div className="ui-date-picker__extras">
                                <button
                                    type="button"
                                    className={[
                                        'ui-date-picker__extra-row',
                                        recurrenceMenuOpen ? 'is-open' : ''
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                    aria-expanded={recurrenceMenuOpen}
                                    onClick={() => setRecurrenceMenuOpen((v) => !v)}
                                >
                                    <MaterialIcon name="repeat" variant="app" opticalSize={18} className="ui-date-picker__extra-icon" />
                                    <span className="ui-date-picker__extra-label">Repetir</span>
                                    <span className="ui-date-picker__extra-value">
                                        {taskRecurrenceLabel(recurrence, dateKey || todayKey())}
                                    </span>
                                    <MaterialIcon
                                        name={recurrenceMenuOpen ? 'expand_more' : 'chevron_right'}
                                        variant="app"
                                        opticalSize={18}
                                        className="ui-date-picker__extra-chevron"
                                    />
                                </button>
                                {recurrenceMenuOpen ? (
                                    <DatePickerRecurrenceMenu
                                        dateKey={dateKey || todayKey()}
                                        value={recurrence}
                                        onChange={(next) => {
                                            onRecurrenceChange(next);
                                            if (next?.preset !== 'custom') setRecurrenceMenuOpen(false);
                                        }}
                                        onCustom={() => {
                                            setPanel('recurrence-custom');
                                            setRecurrenceMenuOpen(false);
                                        }}
                                    />
                                ) : null}
                            </div>
                        ) : null}
                        </div>
                        <footer className="ui-date-picker__footer ui-date-picker__footer--sticky">
                            <button
                                type="button"
                                className="ui-date-picker__today"
                                onClick={() => {
                                    if (isDayKeyInRange(today, min, max)) selectDay(today);
                                }}
                            >
                                Hoje
                            </button>
                            {dateKey && !required ? (
                                <button
                                    type="button"
                                    className="ui-date-picker__clear"
                                    onClick={() => {
                                        onChange('');
                                        onTimeStartChange?.('');
                                        onTimeEndChange?.('');
                                        onRecurrenceChange?.(null);
                                    }}
                                >
                                    Limpar
                                </button>
                            ) : null}
                            {showTime || showRecurrence ? (
                                <button type="button" className="ui-date-picker__apply" onClick={() => setOpen(false)}>
                                    Ok
                                </button>
                            ) : null}
                        </footer>
                    </>
                )}
            </div>
        ) : null;

    const rootClass = ['ui-date-picker', open ? 'is-open' : '', className].filter(Boolean).join(' ');

    return (
        <div className={rootClass}>
            <button
                ref={triggerRef}
                id={fieldId}
                type="button"
                className={`ui-date-picker__trigger ui-control${dateKey ? '' : ' is-empty'}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-required={required || undefined}
                aria-label={ariaLabel}
                disabled={disabled}
                onClick={toggleOpen}
            >
                <span className="ui-date-picker__label">{label}</span>
                <MaterialIcon name="calendar_month" variant="app" opticalSize={20} className="ui-date-picker__icon" />
            </button>
            {typeof document !== 'undefined' && portal ? createPortal(portal, document.body) : null}
        </div>
    );
}