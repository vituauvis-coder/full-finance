import { formatBRL } from '../../utils/map-utils';

type Props = {
    total: number;
    pixPaid: number;
    cardSingle: number;
    cardInstallmentTotal: number;
    cardInstallmentMonthly?: number;
};

type Item = {
    key: string;
    label: string;
    value: number;
    tone: string;
    hint?: string;
};

export function OrcamentoPaymentStrip({
    total,
    pixPaid,
    cardSingle,
    cardInstallmentTotal,
    cardInstallmentMonthly = 0
}: Props) {
    const cardCommitted = cardSingle + cardInstallmentTotal;
    const other = Math.max(0, total - pixPaid - cardCommitted);
    const items: Item[] = [];
    if (pixPaid > 0) items.push({ key: 'pix', label: 'Pix', value: pixPaid, tone: 'var(--v-turquesa)' });
    if (cardSingle > 0) {
        items.push({
            key: 'card-once',
            label: 'Cartão à vista',
            value: cardSingle,
            tone: 'var(--v-ouro)',
            hint: '1x no cartão'
        });
    }
    if (cardInstallmentTotal > 0) {
        items.push({
            key: 'card-installment',
            label: 'Cartão parcelado',
            value: cardInstallmentTotal,
            tone: 'color-mix(in srgb, var(--v-ouro) 70%, var(--v-coral))',
            hint: cardInstallmentMonthly > 0 ? `~${formatBRL(cardInstallmentMonthly)}/mês` : undefined
        });
    }
    if (other > 0.009) {
        items.push({ key: 'other', label: 'Outros', value: other, tone: 'var(--v-coral)' });
    }

    return (
        <div className="orc-pay-strip" aria-label="Distribuição das despesas comprometidas por forma de pagamento">
            <p className="orc-pay-strip__lead">
                <span>Despesas comprometidas</span>
                <strong>{total > 0 ? formatBRL(total) : '—'}</strong>
            </p>
            {items.length > 0 ? (
                <ul className="orc-pay-strip__list">
                    {items.map((item) => (
                        <li key={item.key} className="orc-pay-strip__item" style={{ ['--orc-pay' as string]: item.tone }}>
                            <span>{item.label}</span>
                            <strong>{formatBRL(item.value)}</strong>
                            {item.hint ? <small>{item.hint}</small> : null}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="orc-pay-strip__empty">Nenhuma despesa comprometida.</p>
            )}
        </div>
    );
}
