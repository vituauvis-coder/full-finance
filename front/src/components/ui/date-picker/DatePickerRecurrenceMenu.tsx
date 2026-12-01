import { MaterialIcon } from '../../icons/MaterialIcon';
import {
    buildRecurrencePresetOptions,
    presetOptionMatches,
    type RecurrencePresetOption,
    type TaskRecurrenceRule
} from '../../../frentes/tarefas/domain/taskRecurrence';

type Props = {
    dateKey: string;
    value: TaskRecurrenceRule | null;
    onChange: (value: TaskRecurrenceRule | null) => void;
    onCustom: () => void;
};

export function DatePickerRecurrenceMenu({ dateKey, value, onChange, onCustom }: Props) {
    const options: RecurrencePresetOption[] = dateKey
        ? buildRecurrencePresetOptions(dateKey)
        : buildRecurrencePresetOptions('2026-01-01');

    return (
        <ul className="ui-date-picker__recurrence-list ui-date-picker__recurrence-list--menu" role="listbox" aria-label="Repetir">
            <li>
                <button
                    type="button"
                    role="option"
                    aria-selected={!value}
                    className={['ui-date-picker__recurrence-opt', !value ? 'is-on' : ''].filter(Boolean).join(' ')}
                    onClick={() => onChange(null)}
                >
                    <span>Não repetir</span>
                    {!value ? <MaterialIcon name="check" variant="app" opticalSize={18} /> : null}
                </button>
            </li>
            {options.map((opt) => {
                const on = presetOptionMatches(opt, value);
                return (
                    <li key={opt.id}>
                        <button
                            type="button"
                            role="option"
                            aria-selected={on}
                            className={['ui-date-picker__recurrence-opt', on ? 'is-on' : ''].filter(Boolean).join(' ')}
                            onClick={() => {
                                if (opt.id === 'custom') onCustom();
                                else if (opt.rule) onChange(opt.rule);
                            }}
                        >
                            <span>
                                {opt.label}
                                {opt.hint ? <span className="ui-date-picker__recurrence-opt-hint">{opt.hint}</span> : null}
                            </span>
                            {on ? <MaterialIcon name="check" variant="app" opticalSize={18} /> : null}
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}