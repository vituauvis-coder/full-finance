import type { LifeTaskCategory } from '../../tarefas/types';

type Props = {
    categories: LifeTaskCategory[];
    value: string;
    onChange: (slug: string) => void;
};

export function MetaCategoryChipPicker({ categories, value, onChange }: Props) {
    if (!categories.length) return null;

    return (
        <div className="meta-form-field">
            <span className="meta-form-field__label" id="meta-pilar-label">
                Pilar
            </span>
            <div className="meta-form-pilar-row" role="radiogroup" aria-labelledby="meta-pilar-label">
                {categories.map((cat) => {
                    const selected = value === cat.slug;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`metas-chip${selected ? ' is-active' : ''}`}
                            style={{ '--metas-chip-accent': cat.color } as React.CSSProperties}
                            onClick={() => onChange(cat.slug)}
                        >
                            {cat.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}