import { useEffect, useState } from 'react';
import { MaterialIcon } from '../../icons/MaterialIcon';
import {
    dayKeyWeekdayLifeOS,
    defaultRuleFromDateKey,
    RECURRENCE_ANCHOR_OPTIONS,
    RECURRENCE_FREQ_OPTIONS,
    WEEKDAY_PICKER_ORDER,
    weekdayPickerLetter,
    type TaskRecurrenceAnchor,
    type TaskRecurrenceFreq,
    type TaskRecurrenceRule
} from '../../../frentes/tarefas/domain/taskRecurrence';
import { DatePickerRecurrenceSpecificGrid } from './DatePickerRecurrenceSpecificGrid';

type Props = {
    dateKey: string;
    value: TaskRecurrenceRule | null;
    onChange: (value: TaskRecurrenceRule | null) => void;
    onBack: () => void;
    onDone: () => void;
};

const EMPTY_SPECIFIC: string[] = [];

function ruleWithDefaults(dateKey: string, partial: Partial<TaskRecurrenceRule>): TaskRecurrenceRule {
    const base = defaultRuleFromDateKey(dateKey || '2026-01-01');
    return {
        preset: 'custom',
        anchor: 'due',
        interval: 1,
        freq: 'week',
        byWeekday: base.byWeekday,
        specificDates: EMPTY_SPECIFIC,
        ...partial
    };
}

function draftFromValue(dateKey: string, value: TaskRecurrenceRule | null): TaskRecurrenceRule {
    if (value?.preset === 'custom') {
        return ruleWithDefaults(dateKey, value);
    }
    return ruleWithDefaults(dateKey, {
        anchor: value?.anchor ?? 'due',
        interval: value?.interval ?? 1,
        freq: value?.freq ?? 'week',
        byWeekday: value?.byWeekday?.length ? value.byWeekday : defaultRuleFromDateKey(dateKey).byWeekday
    });
}

export function DatePickerRecurrenceCustom({ dateKey, value, onChange, onBack, onDone }: Props) {
    const [draft, setDraft] = useState(() => draftFromValue(dateKey, value));
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setDraft(draftFromValue(dateKey, value));
        setError(null);
    }, [dateKey, value]);

    function patch(partial: Partial<TaskRecurrenceRule>) {
        setDraft((d) => ({ ...d, ...partial, preset: 'custom' }));
        setError(null);
    }

    function onAnchorChange(anchor: TaskRecurrenceAnchor) {
        setDraft((d) => {
            const next: TaskRecurrenceRule = { ...d, anchor, preset: 'custom' };
            if (anchor === 'specific') {
                const seeds = d.specificDates.length ? d.specificDates : dateKey ? [dateKey] : [];
                return { ...next, specificDates: seeds, interval: 1, freq: 'day' };
            }
            if (!d.byWeekday.length) {
                next.byWeekday = [dayKeyWeekdayLifeOS(dateKey)];
            }
            return next;
        });
        setError(null);
    }

    function toggleWeekday(dow: number) {
        setDraft((d) => {
            const has = d.byWeekday.includes(dow);
            let next = has ? d.byWeekday.filter((x) => x !== dow) : [...d.byWeekday, dow];
            if (!next.length) next = [dow];
            return { ...d, byWeekday: next.sort((a, b) => a - b), preset: 'custom', freq: 'week' };
        });
    }

    function confirm() {
        if (draft.anchor === 'specific' && !draft.specificDates.length) {
            setError('Marque pelo menos uma data específica.');
            return;
        }
        onChange({ ...draft, preset: 'custom' });
        onDone();
    }

    return (
        <div className="ui-date-picker__recurrence ui-date-picker__recurrence--custom">
            <section className="ui-date-picker__recurrence-anchor">
                <label className="ui-date-picker__recurrence-select-wrap">
                    <select
                        className="ui-date-picker__recurrence-select"
                        value={draft.anchor}
                        onChange={(e) => onAnchorChange(e.target.value as TaskRecurrenceAnchor)}
                    >
                        {RECURRENCE_ANCHOR_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                    <MaterialIcon name="expand_more" variant="app" opticalSize={20} className="ui-date-picker__recurrence-select-icon" />
                </label>
            </section>

            {draft.anchor === 'specific' ? (
                <DatePickerRecurrenceSpecificGrid
                    focusDateKey={dateKey}
                    selected={draft.specificDates}
                    onChange={(specificDates) => patch({ specificDates })}
                />
            ) : (
                <>
                    <IntervalEditor
                        dateKey={dateKey}
                        draft={draft}
                        anchor={draft.anchor}
                        onPatch={patch}
                        onToggleWeekday={toggleWeekday}
                    />
                </>
            )}

            {error ? <p className="ui-date-picker__recurrence-error">{error}</p> : null}

            <footer className="ui-date-picker__recurrence-custom-actions">
                <button type="button" className="ui-date-picker__recurrence-cancel" onClick={onBack}>
                    Cancelar
                </button>
                <button type="button" className="ui-date-picker__apply" onClick={confirm}>
                    Ok
                </button>
            </footer>
        </div>
    );
}

function IntervalEditor({
    dateKey,
    draft,
    anchor,
    onPatch,
    onToggleWeekday
}: {
    dateKey: string;
    draft: TaskRecurrenceRule;
    anchor: TaskRecurrenceAnchor;
    onPatch: (p: Partial<TaskRecurrenceRule>) => void;
    onToggleWeekday: (dow: number) => void;
}) {
    return (
        <>
            {anchor === 'due' ? (
                <p className="ui-date-picker__recurrence-note">
                    O próximo vencimento segue o prazo da tarefa mais o intervalo escolhido.
                </p>
            ) : (
                <p className="ui-date-picker__recurrence-note">
                    Ao marcar a tarefa como feita, o próximo vencimento será calculado a partir dessa conclusão.
                </p>
            )}

            <div className="ui-date-picker__recurrence-interval">
                <span>A cada</span>
                <input
                    type="number"
                    min={1}
                    max={99}
                    className="ui-date-picker__recurrence-interval-num"
                    value={draft.interval}
                    onChange={(e) => onPatch({ interval: Math.max(1, Number(e.target.value) || 1) })}
                />
                <label className="ui-date-picker__recurrence-select-wrap ui-date-picker__recurrence-select-wrap--unit">
                    <select
                        className="ui-date-picker__recurrence-select"
                        value={draft.freq}
                        onChange={(e) => {
                            const freq = e.target.value as TaskRecurrenceFreq;
                            onPatch({
                                freq,
                                ...(freq === 'week' && !draft.byWeekday.length
                                    ? { byWeekday: [dayKeyWeekdayLifeOS(dateKey)] }
                                    : {})
                            });
                        }}
                    >
                        {RECURRENCE_FREQ_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                    <MaterialIcon name="expand_more" variant="app" opticalSize={20} className="ui-date-picker__recurrence-select-icon" />
                </label>
            </div>

            {draft.freq === 'week' ? (
                <div className="ui-date-picker__recurrence-weekdays" role="group" aria-label="Dias da semana">
                    {WEEKDAY_PICKER_ORDER.map((dow) => {
                        const on = draft.byWeekday.includes(dow);
                        return (
                            <button
                                key={dow}
                                type="button"
                                className={['ui-date-picker__recurrence-dow', on ? 'is-on' : ''].filter(Boolean).join(' ')}
                                aria-pressed={on}
                                onClick={() => onToggleWeekday(dow)}
                            >
                                {weekdayPickerLetter(dow)}
                            </button>
                        );
                    })}
                </div>
            ) : null}
        </>
    );
}