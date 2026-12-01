import { type FormEvent, useEffect, useState } from 'react';
import { FormField, FormInput } from '../../../../components/ui/form';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../../../../components/ui/dialog';
import { createLifeProject } from '../../api/projects';

import type { LifeProject } from '../../types';

type Props = {
    open: boolean;
    onClose: () => void;
    onCreated: (project: LifeProject) => Promise<void>;
};

export function ProjetoCreateDialog({ open, onClose, onCreated }: Props) {
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setTitle('');
        setError(null);
        setBusy(false);
    }, [open]);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        const trimmed = title.trim();
        if (!trimmed) {
            setError('Dê um nome ao projeto.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const project = await createLifeProject({ title: trimmed, tags: ['Planejamento'] });
            await onCreated(project);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao criar');
        } finally {
            setBusy(false);
        }
    }

    if (!open) return null;

    return (
        <Dialog open={open} onClose={onClose} id="tarefas-projeto-create-dialog">
            <DialogPanel size="md" className="tarefas-projeto-create-dialog">
                <DialogHeader>
                    <DialogTitle>Novo projeto</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                <form onSubmit={(e) => void onSubmit(e)}>
                    <DialogBody>
                        <FormField id="tarefas-projeto-title" label="Nome">
                            <FormInput
                                id="tarefas-projeto-title"
                                value={title}
                                disabled={busy}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Ex.: Reforma do apê"
                                autoFocus
                            />
                        </FormField>
                        {error ? (
                            <p role="alert" className="tarefas-projeto-create-dialog__error">
                                {error}
                            </p>
                        ) : null}
                    </DialogBody>
                    <DialogFooter className="tarefas-projeto-create-dialog__footer">
                        <button
                            type="button"
                            className="tarefas-projeto-create-dialog__btn tarefas-projeto-create-dialog__btn--ghost"
                            onClick={onClose}
                            disabled={busy}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            className="tarefas-projeto-create-dialog__btn tarefas-projeto-create-dialog__btn--primary"
                            disabled={busy || !title.trim()}
                        >
                            Criar projeto
                        </button>
                    </DialogFooter>
                </form>
            </DialogPanel>
        </Dialog>
    );
}