import { MaterialIcon } from '../../../components/icons/MaterialIcon';

export const TAREFA_AREA_COLOR_PRESETS = [
    { hex: '#5b9fd4', label: 'Azul' },
    { hex: '#a78bfa', label: 'Roxo' },
    { hex: '#a8a8ad', label: 'Cinza' },
    { hex: '#e8c547', label: 'Amarelo' },
    { hex: '#e879a8', label: 'Rosa' },
    { hex: '#5ec992', label: 'Verde' },
    { hex: '#f97316', label: 'Laranja' }
] as const;

type Props = {
    value: string;
    onChange: (hex: string) => void;
    disabled?: boolean;
    compact?: boolean;
};

export function TarefasCategoryColorSwatches({ value, onChange, disabled, compact }: Props) {
    return (
        <div
            className={`tarefas-categories-dialog__color${compact ? ' tarefas-categories-dialog__color--compact' : ''}`}
            role="radiogroup"
            aria-label="Cor da área"
        >
            {TAREFA_AREA_COLOR_PRESETS.map((sw) => {
                const active = value.toLowerCase() === sw.hex.toLowerCase();
                return (
                    <button
                        key={sw.hex}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`tarefas-categories-dialog__swatch${active ? ' is-active' : ''}`}
                        style={{ '--swatch-color': sw.hex } as React.CSSProperties}
                        title={sw.label}
                        disabled={disabled}
                        onClick={() => onChange(sw.hex)}
                    />
                );
            })}
            <label className="tarefas-categories-dialog__custom-color" title="Cor personalizada">
                <input
                    type="color"
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label="Cor personalizada"
                />
                <MaterialIcon name="palette" variant="app" opticalSize={16} />
            </label>
        </div>
    );
}