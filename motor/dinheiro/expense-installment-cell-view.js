import { formatCurrency } from './format-currency.js';

function remainingOpenCount(parts) {
    return Math.max(0, Number(parts?.remaining) || 0);
}

/** Pílula «Faltam N» no recorte mensal: parcelas depois deste mês; no recorte anual, restantes no contrato. */
function faltamLabelCount(sliceMode, monthParcel, ahead, remContrato, monthPaid, isLast) {
    if (sliceMode === 'month' && monthParcel && Number.isFinite(monthParcel.index)) {
        if (isLast && !monthPaid) return 1;
        if (ahead > 0) return ahead;
        return !monthPaid ? 1 : 0;
    }
    return remContrato > 0 ? remContrato : 1;
}

/** Rótulo da pílula: «Falta 1» / «Faltam N» quando ainda há parcelas. */
export function formatFaltamParcelasLabel(count) {
    const n = Math.max(1, Math.round(Number(count) || 0));
    return n === 1 ? 'Falta 1' : `Faltam ${n}`;
}

function openFaltamView(parts, extra = {}) {
    const rem = remainingOpenCount(parts);
    const n = rem > 0 ? rem : 1;
    return {
        label: formatFaltamParcelasLabel(n),
        monthLine: '',
        tone: 'open',
        monthPaid: false,
        ahead: n,
        ...extra
    };
}

/**
 * Modelo visual da coluna Parcelas — recorte do mês filtrado.
 * Conta quantas parcelas faltavam *depois* da parcela daquele mês (total − índice).
 * «Quitada» só no mês da última parcela (quando ela está paga).
 *
 * @param {{ total: number, paidCount: number, remaining: number, allPaid: boolean, monthParcel: { index: number, total: number|null, paid: boolean, scope: string }|null }|null|undefined} parts
 * @returns {{ label: string, monthLine: string, monthHint: string, title: string, tone: 'settled'|'open', monthNone: boolean, parcelIndex: number|null, parcelTotal: number|null, ahead: number|null, monthPaid: boolean }|null}
 */
export function buildExpenseInstallmentCellView(parts) {
    if (!parts || !Number.isFinite(parts.total) || parts.total < 2) return null;

    const total = parts.total;
    const paidCount = Math.min(total, Math.max(0, Number(parts.paidCount) || 0));
    const mp = parts.monthParcel;

    const paidHint =
        paidCount === 0
            ? 'Nenhuma parcela confirmada no caixa'
            : paidCount === 1
              ? '1 parcela paga'
              : `${paidCount} parcelas pagas`;

    if (mp && Number.isFinite(mp.index)) {
        const parcelTotal = Number.isFinite(mp.total) && mp.total >= 2 ? mp.total : total;
        const parcelIndex = Math.min(parcelTotal, Math.max(1, mp.index));
        // Parcelas que ainda vinham *depois* deste mês (recorte histórico).
        const ahead = Math.max(0, parcelTotal - parcelIndex);
        const isLast = parcelIndex >= parcelTotal;
        const monthPaid = !!mp.paid;
        const sliceMode = parts.sliceMode === 'contract' ? 'contract' : 'month';

        if (sliceMode === 'contract' && parts.allPaid) {
            return {
                label: 'Quitada',
                monthLine: '',
                monthHint: `Contrato quitado (${total}/${total})`,
                title: [paidHint + ` de ${total}`].join(' · '),
                tone: 'settled',
                monthNone: false,
                parcelIndex,
                parcelTotal,
                ahead: 0,
                monthPaid: true
            };
        }

        if (isLast && monthPaid) {
            return {
                label: 'Quitada',
                monthLine: '',
                monthHint: `Última parcela (${parcelIndex}/${parcelTotal})`,
                title: [paidHint + ` de ${total}`, `Parcela ${parcelIndex}/${parcelTotal} — quitada`].join(' · '),
                tone: 'settled',
                monthNone: false,
                parcelIndex,
                parcelTotal,
                ahead: 0,
                monthPaid: true
            };
        }

        const hintParcela = `Parcela ${parcelIndex}/${parcelTotal}`;

        if (parts.allPaid) {
            return {
                label: 'Quitada',
                monthLine: '',
                monthHint: hintParcela,
                title: [paidHint + ` de ${total}`, `Contrato quitado — ${hintParcela}`].join(' · '),
                tone: 'settled',
                monthNone: false,
                parcelIndex,
                parcelTotal,
                ahead: 0,
                monthPaid: true
            };
        }

        const remContrato = remainingOpenCount(parts);
        const aindaFalta = remContrato > 0 || !monthPaid;
        const faltamN = faltamLabelCount(sliceMode, mp, ahead, remContrato, monthPaid, isLast);

        if (aindaFalta && faltamN > 0) {
            const label = formatFaltamParcelasLabel(faltamN);
            const hint =
                sliceMode === 'contract'
                    ? monthPaid
                        ? `${hintParcela} paga · ${label.toLowerCase()} no contrato`
                        : isLast
                          ? `${hintParcela} — última em aberto`
                          : `${hintParcela} em aberto`
                    : monthPaid
                      ? `${hintParcela} paga neste mês · ${label.toLowerCase()} no contrato`
                      : isLast
                        ? `${hintParcela} — última em aberto`
                        : `${hintParcela} · ${label.toLowerCase()}`;
            return {
                ...openFaltamView(parts, {
                    label,
                    monthHint: hint,
                    title: [paidHint + ` de ${total}`, label, hintParcela].join(' · '),
                    monthNone: false,
                    parcelIndex,
                    parcelTotal,
                    ahead: faltamN
                })
            };
        }

        if (monthPaid) {
            return {
                label: `${parcelIndex}/${parcelTotal} paga`,
                monthLine: '',
                monthHint: hintParcela,
                title: [paidHint + ` de ${total}`, `Parcela ${parcelIndex}/${parcelTotal} paga`].join(' · '),
                tone: 'settled',
                monthNone: false,
                parcelIndex,
                parcelTotal,
                ahead: 0,
                monthPaid: true
            };
        }
    }

    if (parts.allPaid) {
        return {
            label: 'Quitada',
            monthLine: '',
            monthHint: `Contrato quitado (${total}/${total})`,
            title: paidHint + ` de ${total}`,
            tone: 'settled',
            monthNone: true,
            parcelIndex: null,
            parcelTotal: total,
            ahead: 0,
            monthPaid: true
        };
    }

    const remaining = remainingOpenCount(parts);
    if (remaining > 0) {
        const label = formatFaltamParcelasLabel(remaining);
        return {
            ...openFaltamView(parts, {
                label,
                monthHint: `${paidCount} pagas · ${label.toLowerCase()} no contrato`,
                title: [paidHint + ` de ${total}`, label, 'Sem parcela âncora neste recorte'].join(' · '),
                monthNone: true,
                parcelIndex: null,
                parcelTotal: total
            })
        };
    }

    return null;
}

/**
 * Hover enxuto: só parcela do mês e valor (restantes ficam na tag da tabela).
 *
 * @param {{ parcelIndex: number|null, parcelTotal: number|null }|null|undefined} view
 * @param {{ perAmount?: number, currency?: string }|null} [opts]
 * @returns {string}
 */
export function buildExpenseInstallmentCompactHoverHtml(view, opts = null) {
    if (!view) return '';

    const currency = opts?.currency || 'BRL';
    const per = Number(opts?.perAmount);
    const perStr = Number.isFinite(per) ? formatCurrency(per, currency) : '';

    const frac =
        view.parcelIndex != null && view.parcelTotal != null
            ? `${view.parcelIndex}/${view.parcelTotal}`
            : '';

    const parts = [frac, perStr].filter(Boolean);
    if (!parts.length) return '';

    return `<div class="installment-tooltip-panel installment-tooltip-panel--compact" role="tooltip">
  <p class="installment-tooltip-line"><strong>${parts[0]}</strong>${
      parts[1] ? ` · ${parts[1]}` : ''
  }</p>
</div>`;
}
