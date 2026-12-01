import { useEffect, useMemo, useRef, useState } from 'react';
import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../components/ui/dialog';
import { useConfirm } from '../../../components/ui/confirm';
import {
    createLifeTaskCategory,
    deleteLifeTaskCategory,
    reorderLifeTaskCategories,
    updateLifeTaskCategory
} from '../api/categories';
import {
    fixedCategoryKind,
    isFixedLifeTaskCategory,
    isSyntheticFixedCategoryId,
    mergeFixedTaskCategories,
    sortTarefasCategories
} from '../domain/fixedCategories';
import type { LifeTaskCategory } from '../types';
import {
    TAREFA_AREA_COLOR_PRESETS,
    TarefasCategoryColorSwatches
} from './TarefasCategoryColorSwatches';

type Props = {
    open: boolean;
    categories: LifeTaskCategory[];
    onClose: () => void;
    onSaved: () => Promise<void>;
};

type EditRow = {
    id: string;
    slug: string;
    label: string;
    color: string;
    sortOrder: number;
    dirty: boolean;
    fixed: boolean;
};

function resolveCategoryId(row: EditRow, source: LifeTaskCategory[]): string | null {
    if (!isSyntheticFixedCategoryId(row.id)) return row.id;
    const hit = source.find((c) => c.slug === row.slug && !isSyntheticFixedCategoryId(c.id));
    return hit?.id ?? null;
}

export function TarefasCategoriesModal({ open, categories, onClose, onSaved }: Props) {
    const { confirm } = useConfirm();
    const [rows, setRows] = useState<EditRow[]>([]);
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverId, setDragOverId] = useState<string | null>(null);
    const [newLabel, setNewLabel] = useState('');
    const [newColor, setNewColor] = useState(TAREFA_AREA_COLOR_PRESETS[0].hex);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const orderPersistRef = useRef(false);

    const categoriesOrderSig = useMemo(
        () =>
            sortTarefasCategories(mergeFixedTaskCategories(categories))
                .map((c) => `${c.id}:${c.sortOrder ?? 0}`)
                .join('|'),
        [categories]
    );

    useEffect(() => {
        if (!open || busy || orderPersistRef.current) return;
        setError(null);
        setRows(
            sortTarefasCategories(mergeFixedTaskCategories(categories)).map((c, index) => ({
                id: c.id,
                slug: c.slug,
                label: c.label,
                color: c.color,
                sortOrder: c.sortOrder ?? index,
                dirty: false,
                fixed: isFixedLifeTaskCategory(c)
            }))
        );
        setNewLabel('');
        setNewColor(TAREFA_AREA_COLOR_PRESETS[0].hex);
    }, [open, categoriesOrderSig, busy, categories]);

    function patchRow(id: string, patch: Partial<EditRow>) {
        setRows((prev) =>
            prev.map((r) => (r.id === id ? { ...r, ...patch, dirty: patch.dirty ?? true } : r))
        );
    }

    async function saveRow(row: EditRow) {
        if (row.fixed) {
            if (isSyntheticFixedCategoryId(row.id)) {
                await onSaved();
                return;
            }
            setBusy(true);
            setError(null);
            try {
                await updateLifeTaskCategory(row.id, { color: row.color });
                await onSaved();
                patchRow(row.id, { dirty: false });
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao salvar área');
            } finally {
                setBusy(false);
            }
            return;
        }
        const label = row.label.trim();
        if (!label) {
            setError('Nome da área não pode ficar vazio.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await updateLifeTaskCategory(row.id, { label, color: row.color });
            await onSaved();
            patchRow(row.id, { dirty: false });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao salvar área');
        } finally {
            setBusy(false);
        }
    }

    async function removeRow(id: string, label: string) {
        const ok = await confirm({
            title: 'Excluir área',
            message: `Remover «${label}»? As tarefas serão movidas para outra área.`,
            confirmLabel: 'Excluir',
            tone: 'danger'
        });
        if (!ok) return;
        setBusy(true);
        setError(null);
        try {
            await deleteLifeTaskCategory(id);
            await onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao excluir área');
        } finally {
            setBusy(false);
        }
    }

    async function persistOrder(nextRows: EditRow[]) {
        const ids = nextRows
            .map((row) => resolveCategoryId(row, categories))
            .filter((id): id is string => Boolean(id));
        if (ids.length < 1) return;

        setRows(nextRows.map((r, i) => ({ ...r, sortOrder: i })));
        orderPersistRef.current = true;
        setBusy(true);
        setError(null);
        try {
            await reorderLifeTaskCategories(ids);
            await onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao reordenar');
            orderPersistRef.current = false;
            setRows(
                sortTarefasCategories(mergeFixedTaskCategories(categories)).map((c, index) => ({
                    id: c.id,
                    slug: c.slug,
                    label: c.label,
                    color: c.color,
                    sortOrder: c.sortOrder ?? index,
                    dirty: false,
                    fixed: isFixedLifeTaskCategory(c)
                }))
            );
        } finally {
            orderPersistRef.current = false;
            setBusy(false);
        }
    }

    function reorderRows(fromId: string, toId: string) {
        if (fromId === toId || busy) return;
        const from = rows.findIndex((r) => r.id === fromId);
        const to = rows.findIndex((r) => r.id === toId);
        if (from < 0 || to < 0) return;
        const next = [...rows];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        void persistOrder(next);
    }

    async function addArea() {
        const label = newLabel.trim();
        if (!label) {
            setError('Digite um nome para a nova área.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await createLifeTaskCategory({ label, color: newColor });
            setNewLabel('');
            await onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao criar área');
        } finally {
            setBusy(false);
        }
    }

    if (!open) return null;

    const canAdd = newLabel.trim().length > 0 && !busy;

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-categories-dialog">
            <DialogPanel size="md" className="tarefas-categories-dialog">
                <DialogHeader>
                    <DialogTitle>Áreas da vida</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    <p className="tarefas-categories-dialog__drag-hint">Arraste pelo ícone ≡ para reordenar as colunas do quadro.</p>
                    {rows.length ? (
                        <ul className="tarefas-categories-dialog__list">
                            {rows.map((row) => (
                                <li
                                    key={row.id}
                                    className={`tarefas-categories-dialog__row${row.fixed ? ' is-fixed' : ''}${
                                        draggingId === row.id ? ' is-dragging' : ''
                                    }${dragOverId === row.id && draggingId !== row.id ? ' is-drag-over' : ''}`}
                                    draggable={!busy}
                                    onDragStart={(e) => {
                                        setDraggingId(row.id);
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('text/plain', row.id);
                                    }}
                                    onDragEnd={() => {
                                        setDraggingId(null);
                                        setDragOverId(null);
                                    }}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = 'move';
                                        if (draggingId && draggingId !== row.id) setDragOverId(row.id);
                                    }}
                                    onDragLeave={() => {
                                        if (dragOverId === row.id) setDragOverId(null);
                                    }}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        const fromId = draggingId ?? e.dataTransfer.getData('text/plain');
                                        if (fromId) reorderRows(fromId, row.id);
                                        setDraggingId(null);
                                        setDragOverId(null);
                                    }}
                                >
                                    <span
                                        className="tarefas-categories-dialog__drag"
                                        role="img"
                                        aria-label={`Reordenar ${row.label}`}
                                        title="Arrastar para reordenar"
                                    >
                                        <MaterialIcon name="drag_indicator" variant="app" opticalSize={20} />
                                    </span>
                                    <span
                                        className="tarefas-categories-dialog__row-dot"
                                        style={{ background: row.color }}
                                        aria-hidden
                                    />
                                    <div className="tarefas-categories-dialog__row-main">
                                        <input
                                            className="tarefas-categories-dialog__name"
                                            value={row.label}
                                            disabled={busy || row.fixed}
                                            readOnly={row.fixed}
                                            onChange={(e) => patchRow(row.id, { label: e.target.value })}
                                            aria-label="Nome da área"
                                        />
                                        {row.fixed ? (
                                            <span className="tarefas-categories-dialog__fixed-hint">
                                                {fixedCategoryKind(row.slug) === 'projetos'
                                                    ? 'Tarefas ligadas a projetos'
                                                    : 'Itens do checklist de viagens'}
                                            </span>
                                        ) : null}
                                        <TarefasCategoryColorSwatches
                                            value={row.color}
                                            disabled={busy}
                                            compact
                                            onChange={(hex) => {
                                            patchRow(row.id, { color: hex, dirty: true });
                                        }}
                                        />
                                    </div>
                                    <div className="tarefas-categories-dialog__row-actions">
                                        {row.dirty ? (
                                            <button
                                                type="button"
                                                className="tarefas-categories-dialog__icon-btn"
                                                title="Salvar alterações"
                                                disabled={busy}
                                                onClick={() => void saveRow(row)}
                                            >
                                                <MaterialIcon name="check" variant="app" opticalSize={20} />
                                            </button>
                                        ) : null}
                                        {row.fixed ? null : (
                                            <button
                                                type="button"
                                                className="tarefas-categories-dialog__icon-btn tarefas-categories-dialog__icon-btn--danger"
                                                disabled={busy || rows.length <= 1}
                                                title={
                                                    rows.length <= 1 ? 'É necessário ao menos uma área' : 'Excluir área'
                                                }
                                                aria-label={`Excluir ${row.label}`}
                                                onClick={() => void removeRow(row.id, row.label)}
                                            >
                                                <MaterialIcon name="delete" variant="app" opticalSize={20} />
                                            </button>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="tarefas-categories-dialog__empty">
                            Nenhuma área na lista ainda. Se acabou de atualizar o app, crie uma abaixo — na
                            primeira abertura o servidor também registra as áreas padrão.
                        </p>
                    )}

                    <section className="tarefas-categories-dialog__new" aria-label="Nova área">
                        <p className="tarefas-categories-dialog__new-label">Nova área</p>
                        <input
                            className="tarefas-categories-dialog__name tarefas-categories-dialog__name--new"
                            value={newLabel}
                            disabled={busy}
                            placeholder="Nome da área"
                            onChange={(e) => setNewLabel(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && canAdd) {
                                    e.preventDefault();
                                    void addArea();
                                }
                            }}
                        />
                        <TarefasCategoryColorSwatches value={newColor} disabled={busy} onChange={setNewColor} />
                    </section>

                    {error ? (
                        <p className="tarefas-categories-dialog__error" role="alert">
                            {error}
                        </p>
                    ) : null}
                </DialogBody>
                <DialogFooter className="tarefas-categories-dialog__footer">
                    <button
                        type="button"
                        className="tarefas-categories-dialog__btn tarefas-categories-dialog__btn--ghost"
                        onClick={onClose}
                        disabled={busy}
                    >
                        Fechar
                    </button>
                    <button
                        type="button"
                        className="tarefas-categories-dialog__btn tarefas-categories-dialog__btn--primary"
                        disabled={!canAdd}
                        onClick={() => void addArea()}
                    >
                        Adicionar área
                    </button>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}