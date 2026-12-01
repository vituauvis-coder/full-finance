import { useCallback, useRef, type KeyboardEvent } from 'react';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    applyBulletToSelection,
    tryBulletEnter,
    tryMarkerShortcut,
    wrapSelection
} from '../../domain/plannerNotesEdit';

type Variant = 'month' | 'day';

type Props = {
    variant: Variant;
    storageId: string;
    notes: string;
    onNotesChange: (value: string) => void;
};

function restoreCaret(el: HTMLTextAreaElement, caret: number) {
    requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(caret, caret);
    });
}

export function PlannerNotesPad({ variant, storageId, notes, onNotesChange }: Props) {
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    const isMonth = variant === 'month';

    const applyFormat = useCallback(
        (kind: 'bold' | 'italic' | 'bullet') => {
            const el = fieldRef.current;
            if (!el) return;
            const start = el.selectionStart;
            const end = el.selectionEnd;
            if (kind === 'bullet') {
                const result = applyBulletToSelection(notes, start, end);
                onNotesChange(result.value);
                restoreCaret(el, result.cursor);
                return;
            }
            const marks = kind === 'bold' ? ['**', '**'] : ['_', '_'];
            const result = wrapSelection(notes, start, end, marks[0], marks[1]);
            onNotesChange(result.value);
            restoreCaret(el, result.cursor);
        },
        [notes, onNotesChange]
    );

    const onKeyDown = useCallback(
        (e: KeyboardEvent<HTMLTextAreaElement>) => {
            const el = e.currentTarget;
            const start = el.selectionStart;
            const end = el.selectionEnd;
            if (start !== end) return;

            if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
                e.preventDefault();
                applyFormat('bold');
                return;
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
                e.preventDefault();
                applyFormat('italic');
                return;
            }
            if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === '8') {
                e.preventDefault();
                applyFormat('bullet');
                return;
            }

            if (e.key === ' ') {
                const shortcut = tryMarkerShortcut(notes, start);
                if (shortcut) {
                    e.preventDefault();
                    onNotesChange(shortcut.value);
                    restoreCaret(el, shortcut.cursor);
                }
                return;
            }

            if (e.key === 'Enter') {
                const continued = tryBulletEnter(notes, start);
                if (continued) {
                    e.preventDefault();
                    onNotesChange(continued.value);
                    restoreCaret(el, continued.cursor);
                }
            }
        },
        [applyFormat, notes, onNotesChange]
    );

    return (
        <div className={`tarefas-agenda-planner-pad tarefas-agenda-planner-pad--${variant}`}>
            <div className="tarefas-agenda-planner-pad__head">
                <h3 className="tarefas-agenda-planner-block-title tarefas-agenda-planner-pad__title">
                    <MaterialIcon name="edit_note" variant="app" opticalSize={18} />
                    {isMonth ? 'Notas do mês' : 'Notas do dia'}
                </h3>
                <div className="tarefas-agenda-planner-pad__tools" role="toolbar" aria-label="Formatação">
                    <button
                        type="button"
                        className="tarefas-agenda-planner-pad__tool"
                        title="Negrito (⌘B)"
                        onClick={() => applyFormat('bold')}
                    >
                        <strong>B</strong>
                    </button>
                    <button
                        type="button"
                        className="tarefas-agenda-planner-pad__tool"
                        title="Itálico (⌘I)"
                        onClick={() => applyFormat('italic')}
                    >
                        <em>I</em>
                    </button>
                    <button
                        type="button"
                        className="tarefas-agenda-planner-pad__tool"
                        title="Lista"
                        onClick={() => applyFormat('bullet')}
                    >
                        <MaterialIcon name="format_list_bulleted" variant="app" opticalSize={18} />
                    </button>
                </div>
            </div>
            <label className="tarefas-agenda-planner-pad__sr" htmlFor={storageId}>
                {isMonth ? 'Notas do mês' : 'Notas do dia'}
            </label>
            <textarea
                ref={fieldRef}
                id={storageId}
                className="tarefas-agenda-planner-pad__field"
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={
                    isMonth
                        ? 'Metas do mês, ideias, o que importa neste calendário…'
                        : 'Anotações livres deste dia…'
                }
                spellCheck
                rows={isMonth ? 10 : 9}
            />
        </div>
    );
}