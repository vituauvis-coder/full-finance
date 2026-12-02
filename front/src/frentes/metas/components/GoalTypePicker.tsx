import { GOAL_TYPE_OPTIONS } from '../domain/goalTypes';
import type { LifeGoalType } from '../types';

type Props = {
    value: LifeGoalType | string;
    onChange: (next: LifeGoalType) => void;
};

export function GoalTypePicker({ value, onChange }: Props) {
    return (
        <fieldset className="meta-type-picker">
            <legend className="meta-type-picker__legend">Tipo</legend>
            <div className="meta-type-picker__grid" role="radiogroup" aria-label="Tipo do objetivo">
                {GOAL_TYPE_OPTIONS.map((opt) => (
                    <label key={opt.value} className="meta-type-picker__option">
                        <input
                            type="radio"
                            name="goal-type"
                            value={opt.value}
                            checked={value === opt.value}
                            onChange={() => onChange(opt.value)}
                        />
                        <span className="meta-type-picker__card">
                            <span className="meta-type-picker__emoji" aria-hidden="true">
                                {opt.emoji}
                            </span>
                            <span className="meta-type-picker__label">{opt.label}</span>
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}