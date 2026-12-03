import { MaterialIcon } from '../../icons/MaterialIcon';
import {
    Dialog,
    DialogBody,
    DialogCloseButton,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogTitle
} from '../dialog';

export type ConfirmTone = 'default' | 'danger' | 'accent';

export type ConfirmDialogProps = {
    open: boolean;
    title: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: ConfirmTone;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
};

export function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    tone = 'default',
    busy = false,
    onConfirm,
    onCancel
}: ConfirmDialogProps) {
    const icon =
        tone === 'danger' ? 'delete_outline' : tone === 'accent' ? 'account_balance_wallet' : 'help_outline';

    const confirmClass =
        tone === 'danger'
            ? 'ui-form-btn ui-form-btn--danger'
            : 'ui-form-btn ui-form-btn--contained';

    return (
        <Dialog open={open} onClose={onCancel} id="ui-confirm-dialog">
            <DialogPanel size="sm" className={`ui-confirm-dialog ui-confirm-dialog--${tone}`}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogCloseButton />
                </DialogHeader>
                {message ? (
                    <DialogBody>
                        <div className="ui-confirm-dialog__content">
                            <span className="ui-confirm-dialog__icon-well" aria-hidden="true">
                                <MaterialIcon name={icon} variant="app" opticalSize={22} />
                            </span>
                            <p className="ui-confirm-dialog__message">{message}</p>
                        </div>
                    </DialogBody>
                ) : null}
                <DialogFooter>
                    <button
                        type="button"
                        className="ui-form-btn ui-form-btn--text ui-confirm-dialog__cancel"
                        disabled={busy}
                        onClick={onCancel}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={confirmClass}
                        disabled={busy}
                        autoFocus
                        onClick={onConfirm}
                    >
                        {busy ? 'Aguarde…' : confirmLabel}
                    </button>
                </DialogFooter>
            </DialogPanel>
        </Dialog>
    );
}