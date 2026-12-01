import { useState } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../../components/ui/dialog';
import { formatAgendaSlotLabel, parseLocalDate } from '../../domain/tarefasAgenda';
import { taskCategoryColor } from '../../domain/tarefasHome';
import type { LifeTask, LifeTaskCategory } from '../../types';

export type AgendaScheduleAnchor = {
    dayKey: string;
    startMin: number;
    endMin: number;
    allDay: boolean;
};

type Props = {
    open: boolean;
    anchor: AgendaScheduleAnchor | null;
    tasks: LifeTask[];
    categories: LifeTaskCategory[];
    busy?: boolean;
    onClose: () => void;
    onPlaceTask: (taskId: string) => void;
    onCreateNew: () => void;
};

export function TarefasAgendaScheduleDialog({
    open,
    anchor,
    tasks,
    categories,
    busy,
    onClose,
    onPlaceTask,
    onCreateNew
}: Props) {
    const [filter, setFilter] = useState('');

    if (!open || !anchor) return null;

    const dayLabel = new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
    }).format(parseLocalDate(anchor.dayKey));
    const slotLabel = anchor.allDay
        ? `${dayLabel} · dia inteiro`
        : formatAgendaSlotLabel(anchor.dayKey, anchor.startMin, anchor.endMin);

    const q = filter.trim().toLowerCase();
    const list = tasks.filter((t) => !q || t.title.toLowerCase().includes(q));

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-agenda-schedule-dialog">
            <DialogPanel size="md" className="tarefas-agenda-schedule">
                <DialogHeader>
                    <DialogTitle>Colocar neste horário</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <DialogBody>
                    <p className="tarefas-agenda-schedule__slot">
                        <MaterialIcon name="pin_drop" variant="app" opticalSize={18} />
                        {slotLabel}
                    </p>
                    <input
                        className="tarefas-agenda-schedule__search"
                        value={filter}
                        placeholder="Buscar tarefa…"
                        onChange={(e) => setFilter(e.target.value)}
                        aria-label="Buscar tarefa"
                    />
                    <ul className="tarefas-agenda-schedule__list">
                        {list.length ? (
                            list.map((t) => {
                                const accent = taskCategoryColor(t, categories);
                                const hasSlot =
                                    t.dueDate && String(t.dueDate).slice(0, 10) === anchor.dayKey;
                                return (
                                    <li key={t.id}>
                                        <button
                                            type="button"
                                            className="tarefas-agenda-schedule__row"
                                            disabled={busy}
                                            onClick={() => onPlaceTask(t.id)}
                                        >
                                            <span
                                                className="tarefas-agenda-schedule__dot"
                                                style={{ background: accent }}
                                                aria-hidden
                                            />
                                            <span className="tarefas-agenda-schedule__row-title">{t.title}</span>
                                            <span className="tarefas-agenda-schedule__row-meta">
                                                {hasSlot ? 'Ajustar horário' : 'Agendar'}
                                            </span>
                                        </button>
                                    </li>
                                );
                            })
                        ) : (
                            <li className="tarefas-agenda-schedule__empty">Nenhuma tarefa encontrada.</li>
                        )}
                    </ul>
                </DialogBody>
                <DialogFooter className="tarefas-detail-dialog__footer tarefas-agenda-schedule__footer">
                    <span aria-hidden />
                    <div className="tarefas-detail-dialog__footer-main">
                        <button
                            type="button"
                            className="tarefas-detail__btn tarefas-detail__btn--ghost"
                            onClick={onClose}
                            disabled={busy}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="tarefas-detail__btn tarefas-detail__btn--primary"
                            onClick={onCreateNew}
                            disabled={busy}
                        >
                            <MaterialIcon name="add" variant="app" opticalSize={18} />
                            Nova tarefa aqui
                        </button>
                    </div>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}