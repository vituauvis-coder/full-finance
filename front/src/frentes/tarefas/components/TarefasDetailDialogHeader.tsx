import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { DialogCloseButton, DialogHeader, DialogTitle } from '../../../components/ui/dialog';

type Props = {
    title: string;
    onDelete?: () => void;
    deleteDisabled?: boolean;
};

export function TarefasDetailDialogHeader({ title, onDelete, deleteDisabled }: Props) {
    return (
        <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <div className="tarefas-detail-dialog__header-actions">
                {onDelete ? (
                    <button
                        type="button"
                        className="tarefas-detail-dialog__icon-btn tarefas-detail-dialog__icon-btn--danger"
                        aria-label="Excluir"
                        title="Excluir"
                        disabled={deleteDisabled}
                        onClick={onDelete}
                    >
                        <MaterialIcon name="delete" variant="app" opticalSize={20} />
                    </button>
                ) : null}
                <DialogCloseButton />
            </div>
        </DialogHeader>
    );
}