import {
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties
} from 'react';
import { createPortal } from 'react-dom';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';

const MAX_TAGS = 12;

type Props = {
    selected: string[];
    options: string[];
    disabled?: boolean;
    onChange: (tags: string[]) => void;
    onSaveNewTag?: (label: string) => Promise<void>;
};

function normalizeLabel(raw: string) {
    return raw.trim().replace(/\s+/g, ' ').slice(0, 48);
}

export function ProjetoTagsMultiSelect({ selected, options, disabled, onChange, onSaveNewTag }: Props) {
    const listId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
    const [draft, setDraft] = useState('');

    const mergedOptions = useMemo(() => {
        const seen = new Set<string>();
        const out: string[] = [];
        const push = (t: string) => {
            const key = t.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            out.push(t);
        };
        for (const t of options) push(t);
        for (const t of selected) push(t);
        return out.sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
    }, [options, selected]);

    const repositionMenu = () => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const maxH = Math.min(320, window.innerHeight - rect.bottom - 16);
        setMenuStyle({
            position: 'fixed',
            top: rect.bottom + 4,
            left: rect.left,
            width: Math.max(rect.width, 260),
            maxHeight: maxH,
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
            setOpen(false);
        };
        document.addEventListener('mousedown', onPointer);
        return () => document.removeEventListener('mousedown', onPointer);
    }, [open]);

    function toggleTag(tag: string) {
        if (disabled) return;
        const on = selected.includes(tag);
        if (on) {
            onChange(selected.filter((x) => x !== tag));
            return;
        }
        if (selected.length >= MAX_TAGS) return;
        onChange([...selected, tag]);
    }

    async function commitNewTag() {
        const label = normalizeLabel(draft);
        if (!label || disabled) return;
        const exists = selected.some((t) => t.toLowerCase() === label.toLowerCase());
        if (!exists && selected.length < MAX_TAGS) {
            onChange([...selected, label]);
        }
        if (onSaveNewTag) await onSaveNewTag(label);
        setDraft('');
    }

    const menu =
        open && !disabled ? (
            <div
                ref={menuRef}
                id={listId}
                className="projeto-tags-multiselect__menu projeto-tags-multiselect__menu--portal"
                style={menuStyle}
                role="dialog"
                aria-label="Selecionar tags"
            >
                <ul className="projeto-tags-multiselect__options" role="listbox" aria-multiselectable="true">
                    {mergedOptions.length === 0 ? (
                        <li className="projeto-tags-multiselect__empty">Nenhuma tag salva ainda.</li>
                    ) : (
                        mergedOptions.map((tag) => {
                            const on = selected.includes(tag);
                            return (
                                <li key={tag}>
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={on}
                                        className={`projeto-tags-multiselect__option${on ? ' is-on' : ''}`}
                                        onClick={() => toggleTag(tag)}
                                    >
                                        <MaterialIcon
                                            name={on ? 'check_box' : 'check_box_outline_blank'}
                                            variant="app"
                                            opticalSize={18}
                                            filled={on}
                                        />
                                        <span>{tag}</span>
                                    </button>
                                </li>
                            );
                        })
                    )}
                </ul>
                {selected.length < MAX_TAGS ? (
                    <div className="projeto-tags-multiselect__create">
                        <input
                            type="text"
                            value={draft}
                            placeholder="Nova tag…"
                            aria-label="Criar tag"
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void commitNewTag();
                                }
                            }}
                        />
                        <button
                            type="button"
                            aria-label="Salvar tag"
                            disabled={!normalizeLabel(draft)}
                            onClick={() => void commitNewTag()}
                        >
                            <MaterialIcon name="add" variant="app" opticalSize={18} />
                        </button>
                    </div>
                ) : null}
            </div>
        ) : null;

    return (
        <div ref={rootRef} className={`projeto-tags-multiselect${open ? ' is-open' : ''}`}>
            <div className="projeto-tags-multiselect__chips">
                {selected.map((tag) => (
                    <span key={tag} className="tarefas-projeto-panel__tag">
                        {tag}
                        <button
                            type="button"
                            disabled={disabled}
                            aria-label={`Remover tag ${tag}`}
                            onClick={() => toggleTag(tag)}
                        >
                            <MaterialIcon name="close" variant="app" opticalSize={13} />
                        </button>
                    </span>
                ))}
            </div>
            <button
                ref={triggerRef}
                type="button"
                className="projeto-tags-multiselect__trigger"
                disabled={disabled || selected.length >= MAX_TAGS}
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((v) => !v)}
            >
                <MaterialIcon name="sell" variant="app" opticalSize={16} />
                {selected.length ? 'Editar tags' : 'Escolher tags'}
                <MaterialIcon name="expand_more" variant="app" opticalSize={18} />
            </button>
            {menu ? createPortal(menu, document.body) : null}
        </div>
    );
}