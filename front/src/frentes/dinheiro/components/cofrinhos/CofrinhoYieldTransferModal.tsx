import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalShell } from '../../../../components/finance/ModalShell';
import { FormField, FormSelect } from '../../../../components/ui/form';
import { formatBRL } from '../../../../lib/format';
import type { Account } from '../../../../lib/types/finance';
import { transferCofrinhoMonthlyBalance } from '../../api/cofrinhos';
import type { CofrinhoLedgerRow } from '../../domain/cofrinhoLedgerRows';
import { yearMonthToReferenceMonth } from '../../domain/cofrinhoPeriod';

type Props = {
    open: boolean;
    row: CofrinhoLedgerRow | null;
    paymentAccounts: Account[];
    currency: string;
    onClose: () => void;
    onSaved: () => Promise<void>;
};

export function CofrinhoYieldTransferModal({
    open,
    row,
    paymentAccounts,
    currency,
    onClose,
    onSaved
}: Props) {
    const [accountId, setAccountId] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const destinations = useMemo(
        () => paymentAccounts.filter((a) => a.id !== row?.accountId),
        [paymentAccounts, row?.accountId]
    );

    useEffect(() => {
        if (!open) return;
        setError(null);
        setAccountId(destinations[0]?.id ?? '');
    }, [destinations, open]);

    if (!open || !row) return null;

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        if (!row?.accountId || !row.bucketId || !row.yearMonth) {
            setError('Não foi possível identificar o rendimento.');
            return;
        }
        if (!accountId) {
            setError('Selecione a conta destino');
            return;
        }
        const referenceMonth = yearMonthToReferenceMonth(row.yearMonth);
        if (!referenceMonth) {
            setError('Mês de referência inválido');
            return;
        }

        setSaving(true);
        setError(null);
        try {
            await transferCofrinhoMonthlyBalance({
                bucketId: row.bucketId,
                referenceMonth,
                fromAccountId: row.accountId,
                toAccountId: accountId
            });
            await onSaved();
            window.dispatchEvent(new Event('finance:data-changed'));
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Não foi possível transferir');
        } finally {
            setSaving(false);
        }
    }

    return (
        <ModalShell open={open} title="Transferir rendimento" onClose={onClose} id="cofrinho-yield-transfer-modal" size="sm">
            <form className="cofrinho-allocation-form cofrinho-allocation-form--modern" onSubmit={(e) => void onSubmit(e)}>
                {error ? (
                    <p className="form-message" role="alert">
                        {error}
                    </p>
                ) : null}

                <p className="cofrinhos-ledger__empty" style={{ textAlign: 'left', padding: '0 0 0.75rem' }}>
                    {row.bucketName} · {row.refLabel} · {formatBRL(row.amount, currency)} sai de {row.accountLabel} com o
                    saldo daquele mês.
                </p>

                <FormField id="cofrinho-yield-transfer-account" label="Conta destino">
                    <FormSelect
                        id="cofrinho-yield-transfer-account"
                        value={accountId}
                        required
                        onChange={(e) => setAccountId(e.target.value)}
                    >
                        <option value="">Selecione…</option>
                        {destinations.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </FormSelect>
                </FormField>

                <footer className="modal-footer">
                    <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
                        Cancelar
                    </button>
                    <button type="submit" className="btn-primary" disabled={saving || destinations.length === 0}>
                        {saving ? 'Transferindo…' : 'Transferir'}
                    </button>
                </footer>
            </form>
        </ModalShell>
    );
}
