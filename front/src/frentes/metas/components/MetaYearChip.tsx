type Props = {
    year: number;
    options: number[];
    onChange: (year: number) => void;
};

export function MetaYearChip({ year, options, onChange }: Props) {
    const list = options.length > 0 ? options : [year];

    return (
        <div className="meta-form-field">
            <span className="meta-form-field__label" id="meta-year-label">
                Ano
            </span>
            <div className="meta-year-chips" role="radiogroup" aria-labelledby="meta-year-label">
                {list.map((y) => {
                    const selected = year === y;
                    return (
                        <button
                            key={y}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            className={`meta-year-chip${selected ? ' meta-year-chip--selected' : ''}`}
                            onClick={() => onChange(y)}
                        >
                            {y}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}