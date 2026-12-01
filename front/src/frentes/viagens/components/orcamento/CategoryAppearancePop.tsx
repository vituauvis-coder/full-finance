import { useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    ORCAMENTO_CATEGORY_COLOR_KEYS,
    ORCAMENTO_CUSTOM_ICON_CYCLE,
    orcamentoCategoryColorCss,
    type OrcamentoCategoryColorKey
} from './orcamento-model';

type Props = {
    label: string;
    icon: string;
    colorKey: OrcamentoCategoryColorKey;
    onClose: () => void;
    onSave: (patch: { icon: string; color: OrcamentoCategoryColorKey }) => void;
};

export function CategoryAppearancePop({ label, icon, colorKey, onClose, onSave }: Props) {
    const [draftIcon, setDraftIcon] = useState(icon);
    const [draftColor, setDraftColor] = useState<OrcamentoCategoryColorKey>(colorKey);

    return (
        <div className="orc-pop-overlay" role="presentation" onClick={onClose}>
            <div
                className="orc-pop orc-pop--appearance"
                role="dialog"
                aria-labelledby="orc-cat-appearance-title"
                onClick={(e) => e.stopPropagation()}
            >
                <header className="orc-pop__head">
                    <h2 id="orc-cat-appearance-title">Ícone e cor — {label}</h2>
                    <button type="button" className="orc-pop__close" onClick={onClose} aria-label="Fechar">
                        <MaterialIcon name="close" variant="app" opticalSize={18} />
                    </button>
                </header>
                <p className="orc-pop-appearance__hint">Toque em um ícone e uma cor para a categoria na tabela.</p>
                <div className="orc-pop-appearance__preview" aria-hidden>
                    <span
                        className="orc-ledger-table__icon-well orc-pop-appearance__well"
                        style={{ ['--orc-row-accent' as string]: orcamentoCategoryColorCss(draftColor) }}
                    >
                        <MaterialIcon name={draftIcon} variant="app" opticalSize={22} filled />
                    </span>
                </div>
                <div className="orc-pop-appearance__section">
                    <p className="orc-pop-appearance__label">Ícone</p>
                    <div className="orc-pop-appearance__grid" role="list">
                        {ORCAMENTO_CUSTOM_ICON_CYCLE.map((name) => (
                            <button
                                key={name}
                                type="button"
                                role="listitem"
                                className={`orc-pop-appearance__chip${draftIcon === name ? ' is-active' : ''}`}
                                aria-label={name}
                                aria-pressed={draftIcon === name}
                                onClick={() => setDraftIcon(name)}
                            >
                                <MaterialIcon name={name} variant="app" opticalSize={18} filled={false} />
                            </button>
                        ))}
                    </div>
                </div>
                <div className="orc-pop-appearance__section">
                    <p className="orc-pop-appearance__label">Cor</p>
                    <div className="orc-pop-appearance__colors" role="list">
                        {ORCAMENTO_CATEGORY_COLOR_KEYS.map((key) => (
                            <button
                                key={key}
                                type="button"
                                role="listitem"
                                className={`orc-pop-appearance__color${draftColor === key ? ' is-active' : ''}`}
                                style={{ ['--orc-swatch' as string]: orcamentoCategoryColorCss(key) }}
                                aria-label={`Cor ${key}`}
                                aria-pressed={draftColor === key}
                                onClick={() => setDraftColor(key)}
                            />
                        ))}
                    </div>
                </div>
                <footer className="orc-pop__foot">
                    <button type="button" className="viagens-btn viagens-btn--ghost" onClick={onClose}>
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className="viagens-btn viagens-btn--coral"
                        onClick={() => onSave({ icon: draftIcon, color: draftColor })}
                    >
                        Aplicar
                    </button>
                </footer>
            </div>
        </div>
    );
}