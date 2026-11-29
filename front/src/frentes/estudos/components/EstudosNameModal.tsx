import { type FormEvent, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';

type Props = {
    open: boolean;
    eyebrow: string;
    title: string;
    fieldLabel: string;
    placeholder?: string;
    initialValue?: string;
    submitLabel: string;
    onClose: () => void;
    onSubmit: (name: string) => void;
};

export function EstudosNameModal({
    open,
    eyebrow,
    title,
    fieldLabel,
    placeholder,
    initialValue = '',
    submitLabel,
    onClose,
    onSubmit
}: Props) {
    const titleId = useId();
    const [value, setValue] = useState(initialValue);

    useEffect(() => {
        if (!open) return;
        setValue(initialValue);
    }, [open, initialValue]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    useEffect(() => {
        if (!open) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prev;
        };
    }, [open]);

    if (!open || typeof document === 'undefined') return null;

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        const trimmed = value.trim();
        if (!trimmed) return;
        onSubmit(trimmed);
    };

    return createPortal(
        <div className="estudos-modal-root" role="presentation" onClick={onClose}>
            <div
                className="estudos-modal estudos-modal--name"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(ev) => ev.stopPropagation()}
            >
                <header className="estudos-modal__head">
                    <div>
                        <p className="estudos-modal__eyebrow">{eyebrow}</p>
                        <h2 id={titleId}>{title}</h2>
                    </div>
                    <button type="button" className="estudos-modal__close" onClick={onClose} aria-label="Fechar">
                        <MaterialIcon name="close" variant="app" />
                    </button>
                </header>

                <form className="estudos-modal__body" onSubmit={handleSubmit}>
                    <label className="estudos-field">
                        <span className="estudos-field__label">{fieldLabel}</span>
                        <input
                            className="estudos-field__input"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            placeholder={placeholder}
                            autoFocus
                            required
                        />
                    </label>

                    <footer className="estudos-modal__foot">
                        <button type="button" className="estudos-btn-ghost" onClick={onClose}>
                            Cancelar
                        </button>
                        <button type="submit" className="estudos-btn-primary">
                            <MaterialIcon name="check" variant="app" />
                            {submitLabel}
                        </button>
                    </footer>
                </form>
            </div>
        </div>,
        document.body
    );
}