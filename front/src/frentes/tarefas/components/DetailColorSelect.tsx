import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode
} from 'react';
import { createPortal } from 'react-dom';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { releaseTaskMetaOverlay, requestTaskMetaOverlayOpen } from '../../../lib/taskMetaOverlayCoordinator';

export type DetailSelectOption = {
    id: string;
    label: string;
    color?: string;
    icon?: ReactNode;
};

type Props = {
    label: string;
    value: string;
    options: DetailSelectOption[];
    onChange: (id: string) => void;
    disabled?: boolean;
    placeholder?: string;
    variant?: 'category' | 'priority';
};

export function DetailColorSelect({
    label,
    value,
    options,
    onChange,
    disabled = false,
    placeholder = 'Escolher',
    variant = 'category'
}: Props) {
    const listId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLUListElement>(null);
    const [open, setOpen] = useState(false);
    const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
    const selected = options.find((o) => o.id === value);

    const closeMenu = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (open) requestTaskMetaOverlayOpen(closeMenu);
        else releaseTaskMetaOverlay(closeMenu);
    }, [open, closeMenu]);

    useEffect(
        () => () => releaseTaskMetaOverlay(closeMenu),
        [closeMenu]
    );

    const repositionMenu = () => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const maxH = Math.min(13 * 16, window.innerHeight - rect.bottom - 12);
        setMenuStyle({
            position: 'fixed',
            top: rect.bottom + 4,
            left: rect.left,
            width: rect.width,
            maxHeight: maxH > 120 ? maxH : 13 * 16,
            zIndex: 2600
        });
    };

    useLayoutEffect(() => {
        if (!open) return;
        repositionMenu();
        window.addEventListener('resize', repositionMenu);
        window.addEventListener('scroll', repositionMenu, true);
        return () => {
            window.removeEventListener('resize', repositionMenu);
            window.removeEventListener('scroll', repositionMenu, true);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onPointer = (e: MouseEvent) => {
            const t = e.target as Node;
            if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
            closeMenu();
        };
        document.addEventListener('mousedown', onPointer, true);
        return () => document.removeEventListener('mousedown', onPointer, true);
    }, [open, closeMenu]);

    const menu =
        open && !disabled ? (
            <ul
                ref={menuRef}
                id={listId}
                className="tarefas-detail__select-menu tarefas-detail__select-menu--portal"
                style={menuStyle}
                role="listbox"
            >
                {options.map((o) => {
                    const active = o.id === value;
                    return (
                        <li key={o.id}>
                            <button
                                type="button"
                                role="option"
                                aria-selected={active}
                                className={`tarefas-detail__select-option${active ? ' is-active' : ''}`}
                                style={{ '--opt-color': o.color } as CSSProperties}
                                onClick={() => {
                                    onChange(o.id);
                                    setOpen(false);
                                }}
                            >
                                {o.icon ? (
                                    <span className="tarefas-detail__select-icon" aria-hidden>
                                        {o.icon}
                                    </span>
                                ) : o.color ? (
                                    <span
                                        className="tarefas-detail__select-dot"
                                        style={{ background: o.color }}
                                        aria-hidden
                                    />
                                ) : null}
                                <span>{o.label}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        ) : null;

    return (
        <div
            ref={rootRef}
            className={`tarefas-detail__field tarefas-detail__field--${variant}${open ? ' is-open' : ''}${
                selected ? ' has-value' : ''
            }`}
        >
            <span className="tarefas-detail__meta-kicker">{label}</span>
            <div className="tarefas-detail__select" style={{ '--field-accent': selected?.color } as CSSProperties}>
                <button
                    ref={triggerRef}
                    type="button"
                    className="tarefas-detail__select-trigger"
                    disabled={disabled}
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => !disabled && setOpen((v) => !v)}
                >
                    {selected?.icon ? (
                        <span className="tarefas-detail__select-icon" aria-hidden>
                            {selected.icon}
                        </span>
                    ) : selected?.color ? (
                        <span className="tarefas-detail__select-dot" style={{ background: selected.color }} aria-hidden />
                    ) : null}
                    <span className="tarefas-detail__select-label">{selected?.label ?? placeholder}</span>
                    <MaterialIcon name="expand_more" variant="app" opticalSize={18} className="tarefas-detail__select-chev" />
                </button>
                {menu ? createPortal(menu, document.body) : null}
            </div>
        </div>
    );
}