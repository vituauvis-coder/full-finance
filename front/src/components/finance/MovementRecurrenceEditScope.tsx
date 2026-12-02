export type RecurrenceEditScope = 'one' | 'future' | 'all';

type Props = {
    value: RecurrenceEditScope;
    onChange: (value: RecurrenceEditScope) => void;
    /** entradas | saídas — só muda o rótulo do grupo */
    movementKind?: 'gain' | 'expense';
};

export function MovementRecurrenceEditScope({ value, onChange, movementKind = 'expense' }: Props) {
    const noun = movementKind === 'gain' ? 'entrada' : 'saída';
    return (
        <fieldset className="expense-form-modal__recurrence-scope">
            <legend className="expense-form-modal__recurrence-legend">Aplicar alterações em</legend>
            <div className="expense-form-modal__recurrence-options">
                <label className="expense-form-modal__recurrence-opt">
                    <input
                        type="radio"
                        name={`movement-recurrence-scope-${movementKind}`}
                        checked={value === 'one'}
                        onChange={() => onChange('one')}
                    />
                    Só esta {noun}
                </label>
                <label className="expense-form-modal__recurrence-opt">
                    <input
                        type="radio"
                        name={`movement-recurrence-scope-${movementKind}`}
                        checked={value === 'future'}
                        onChange={() => onChange('future')}
                    />
                    Esta e as próximas
                </label>
                <label className="expense-form-modal__recurrence-opt">
                    <input
                        type="radio"
                        name={`movement-recurrence-scope-${movementKind}`}
                        checked={value === 'all'}
                        onChange={() => onChange('all')}
                    />
                    Todas da série
                </label>
            </div>
        </fieldset>
    );
}

export function movementHasRecurrenceSeries(m: { recurrenceGroupId?: string | null } | null | undefined): boolean {
    return Boolean(m?.recurrenceGroupId && String(m.recurrenceGroupId).trim());
}