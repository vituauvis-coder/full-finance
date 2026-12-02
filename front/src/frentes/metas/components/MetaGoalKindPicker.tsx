import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { META_GOAL_KIND_KEYS, META_GOAL_KINDS } from '../domain/goalKinds';
import type { MetaGoalKind } from '../types';

type Props = {
    value: MetaGoalKind;
    onChange: (next: MetaGoalKind) => void;
};

export function MetaGoalKindPicker({ value, onChange }: Props) {
    return (
        <fieldset className="meta-kind-picker">
            <legend className="meta-form-field__label">Tipo</legend>
            <div className="meta-kind-picker__list" role="radiogroup" aria-label="Tipo de meta">
                {META_GOAL_KIND_KEYS.map((key) => {
                    const meta = META_GOAL_KINDS[key as MetaGoalKind];
                    const selected = value === key;
                    return (
                        <label
                            key={key}
                            className={`meta-kind-picker__row${selected ? ' meta-kind-picker__row--selected' : ''}`}
                        >
                            <input
                                type="radio"
                                name="meta-goal-kind"
                                value={key}
                                checked={selected}
                                onChange={() => onChange(key as MetaGoalKind)}
                            />
                            <span className="meta-kind-picker__icon-well" aria-hidden="true">
                                <MaterialIcon name={meta.icon} variant="app" opticalSize={22} />
                            </span>
                            <span className="meta-kind-picker__copy">
                                <span className="meta-kind-picker__title">{meta.label}</span>
                                <span className="meta-kind-picker__desc">{meta.description}</span>
                            </span>
                            <span className="meta-kind-picker__check" aria-hidden="true">
                                {selected ? <MaterialIcon name="check_circle" variant="app" opticalSize={22} /> : null}
                            </span>
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}