import {
    GROUND_TRANSPORT_KINDS,
    groundTransportKindIcon,
    groundTransportRoteiroStats,
    itineraryGroundTransportUses
} from '@motor/viagens/ground-transport.js';
import {
    estimatedAmountOf,
    estimatedBrl,
    estimatedCurrencyOf,
    estimatedFxOf,
    groupTotal
} from '@motor/viagens/ground-transport-planner.js';
import type { TripGroundTransport, TripGroundTransportKind, TripGroundTransportStatus } from '../types';
import { formatBRL } from '../utils/map-utils';

export {
    GROUND_TRANSPORT_KINDS,
    groundTransportKindIcon,
    groundTransportRoteiroStats,
    itineraryGroundTransportUses
};

export function normalizeGroundTransports(
    payload: { ground_transports?: TripGroundTransport[]; groundTransports?: TripGroundTransport[]; legs?: TripGroundTransport[] }
): TripGroundTransport[] {
    const direct = payload.ground_transports ?? payload.groundTransports;
    if (Array.isArray(direct)) return direct;
    return (payload.legs ?? []).map((leg) => ({
        ...leg,
        kind: (leg.kind === 'voo' ? 'other' : leg.kind) as TripGroundTransportKind | undefined
    }));
}

export function groundTransportLabel(item: TripGroundTransport): string {
    const custom = (item.title ?? '').trim();
    if (custom) return custom;
    const from = (item.fromName ?? item.from_name ?? '').trim();
    const to = (item.toName ?? item.to_name ?? '').trim();
    if (from && to) return `${from} → ${to}`;
    if (from || to) return from || to;
    const kind = GROUND_TRANSPORT_KINDS.find((k) => k.id === item.kind);
    return kind?.label ?? 'Transporte';
}

export function newGroundTransport(partial: Partial<TripGroundTransport> = {}): TripGroundTransport {
    return {
        id: crypto.randomUUID(),
        kind: 'other',
        amount: 0,
        status: 'previsto',
        currency: 'BRL',
        fxRate: 1,
        fxSource: 'manual',
        amountMode: 'total',
        passengers: 1,
        estimatedAmount: 0,
        ...partial
    };
}

export function groundTransportStatusLabel(status: string | undefined): string {
    if (status === 'aguardando_vendas') return 'Aguardando abertura das vendas';
    if (status === 'reservado') return 'Reservado';
    if (status === 'comprado') return 'Comprado';
    return 'Previsto';
}

export function groundTransportStatusShortLabel(status: string | undefined): string {
    if (status === 'aguardando_vendas') return 'Aguardando vendas';
    return groundTransportStatusLabel(status);
}

export const GROUND_TRANSPORT_STATUSES: { id: TripGroundTransportStatus; label: string }[] = [
    { id: 'previsto', label: 'Previsto' },
    { id: 'aguardando_vendas', label: 'Aguardando abertura das vendas' },
    { id: 'reservado', label: 'Reservado' },
    { id: 'comprado', label: 'Comprado' }
];

export function groundTransportDurationLabel(depart?: string | null, arrive?: string | null): string | null {
    const start = String(depart ?? '').trim();
    const end = String(arrive ?? '').trim();
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null;
    const [dh, dm] = start.split(':').map(Number);
    const [ah, am] = end.split(':').map(Number);
    let minutes = ah * 60 + am - (dh * 60 + dm);
    if (minutes < 0) minutes += 24 * 60;
    if (minutes <= 0) return null;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours && rest) return `${hours}h${String(rest).padStart(2, '0')}`;
    if (hours) return `${hours}h`;
    return `${rest} min`;
}

export function formatGroundMoney(amount: number, currency: string): string {
    const code = String(currency || 'BRL').toUpperCase();
    if (code === 'BRL') return formatBRL(amount);
    const value = Number(amount) || 0;
    return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${code}`;
}

export function groundTransportOriginalEstimate(item: TripGroundTransport): {
    currency: string;
    unit: number;
    grouped: number;
    brl: number;
    fx: number;
    mode: string;
} {
    const currency = estimatedCurrencyOf(item);
    const unit = estimatedAmountOf(item);
    const mode = item.amountMode ?? item.amount_mode ?? 'total';
    const grouped =
        item.estimatedAmount == null && item.estimated_amount == null
            ? unit
            : groupTotal(unit, mode, item.passengers);
    return {
        currency,
        unit,
        grouped,
        brl: estimatedBrl(item),
        fx: estimatedFxOf(item),
        mode
    };
}

export function groundTransportFormProfile(kind: string | undefined, scope: string | null) {
    const id = String(kind ?? 'other');
    const scheduled = id === 'train' || id === 'bus' || id === 'ferry';
    const rental = id === 'car_rental';
    const hop = id === 'taxi' || id === 'rideshare';
    const pass = id === 'metro';
    const local = scope === 'local' || pass;
    return {
        showRoute: !pass && (scheduled || rental || hop || id === 'other' || scope !== 'local'),
        showTimes: scheduled || hop || id === 'other',
        showPeriodEnd: rental || local,
        showClass: scheduled || rental,
        routeFromLabel: rental ? 'Retirada' : 'Origem',
        routeToLabel: rental ? 'Devolução' : 'Destino',
        dateLabel: local || rental ? 'Início' : 'Data'
    };
}