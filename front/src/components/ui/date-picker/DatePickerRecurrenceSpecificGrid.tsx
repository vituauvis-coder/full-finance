import { useMemo, useState } from 'react';
import {
    cursorFromDayKey,
    monthGridCellsLifeOS,
    monthTitlePt,
    shiftMonth,
    todayKey,
    WEEK_SHORT_PT
} from '../../../lib/calendarUi';
import { MaterialIcon } from '../../icons/MaterialIcon';

type Props = {
    selected: string[];
    onChange: (dates: string[]) => void;
    focusDateKey: string;
};

export function DatePickerRecurrenceSpecificGrid({ selected, onChange, focusDateKey }: Props) {
    const [cursor, setCursor] = useState(() => cursorFromDayKey(focusDateKey || todayKey()));
    const cells = useMemo(() => monthGridCellsLifeOS(cursor.year, cursor.month), [cursor.year, cursor.month]);
    const today = todayKey();
    const selectedSet = useMemo(() => new Set(selected), [selected]);

    function toggleDay(key: string) {
        const has = selectedSet.has(key);
        const next = has ? selected.filter((k) => k !== key) : [...selected, key].sort();
        onChange(next);
    }

    return (
        <div className="ui-date-picker__recurrence-specific">
            <header className="ui-date-picker__recurrence-specific-nav">
                <button
                    type="button"
                    className="ui-date-picker__nav-btn"
                    aria-label="Mês anterior"
                    onClick={() => setCursor((c) => shiftMonth(c.year, c.month, -1))}
                >
                    <MaterialIcon name="chevron_left" variant="app" opticalSize={18} />
                </button>
                <span className="ui-date-picker__recurrence-specific-title">{monthTitlePt(cursor.year, cursor.month)}</span>
                <button
                    type="button"
                    className="ui-date-picker__nav-btn"
                    aria-label="Próximo mês"
                    onClick={() => setCursor((c) => shiftMonth(c.year, c.month, 1))}
                >
                    <MaterialIcon name="chevron_right" variant="app" opticalSize={18} />
                </button>
            </header>
            <div className="ui-date-picker__week" aria-hidden="true">
                {WEEK_SHORT_PT.map((d) => (
                    <span key={d}>{d.replace('.', '').slice(0, 1)}</span>
                ))}
            </div>
            <div className="ui-date-picker__grid ui-date-picker__grid--multi" role="grid">
                {cells.map((cell, i) => {
                    if (!cell.key || cell.day == null) {
                        return <span key={`empty-${i}`} className="ui-date-picker__day is-empty" />;
                    }
                    const on = selectedSet.has(cell.key);
                    const isToday = cell.key === today;
                    return (
                        <button
                            key={cell.key}
                            type="button"
                            role="gridcell"
                            className={[
                                'ui-date-picker__day',
                                on ? 'is-on' : '',
                                isToday ? 'is-today' : ''
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            aria-pressed={on}
                            onClick={() => toggleDay(cell.key!)}
                        >
                            {cell.day}
                        </button>
                    );
                })}
            </div>
            <p className="ui-date-picker__recurrence-note">
                {selected.length
                    ? `${selected.length} data${selected.length > 1 ? 's' : ''} selecionada${selected.length > 1 ? 's' : ''}. Toque para marcar ou desmarcar.`
                    : 'Escolha uma ou mais datas no calendário.'}
            </p>
        </div>
    );
}