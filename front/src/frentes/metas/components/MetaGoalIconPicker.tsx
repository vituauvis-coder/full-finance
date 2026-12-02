import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { META_GOAL_ICONS } from '../domain/goalIcons';

type Props = {
    value: string;
    onChange: (next: string) => void;
};

export function MetaGoalIconPicker({ value, onChange }: Props) {
    return (
        <div className="meta-form-field">
            <span className="meta-form-field__label" id="meta-icon-label">
                Ícone
            </span>
            <div className="meta-icon-grid" role="radiogroup" aria-labelledby="meta-icon-label">
                {META_GOAL_ICONS.map((icon) => {
                    const selected = value === icon;
                    return (
                        <button
                            key={icon}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={icon.replace(/_/g, ' ')}
                            className={`meta-icon-grid__btn${selected ? ' meta-icon-grid__btn--selected' : ''}`}
                            onClick={() => onChange(icon)}
                        >
                            <MaterialIcon name={icon} variant="app" opticalSize={22} />
                        </button>
                    );
                })}
            </div>
        </div>
    );
}