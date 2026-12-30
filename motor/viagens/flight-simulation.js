import { resolveAirportLabelFromQuery } from './airports-catalog.js';

/** Normaliza simulações de voo (payload web + JSON do Mac). */

export const FLIGHT_STATUSES = ['candidata', 'escolhida', 'descartada'];
export const FLIGHT_INSIGHTS = ['recomendado', 'melhor_rota', 'escala_longa', 'visto_transito', 'custo_elevado'];

const STATUS_LABEL = {
    candidata: 'Opção',
    escolhida: 'Escolhido',
    descartada: 'Descartada'
};

const INSIGHT_LABEL = {
    recomendado: 'Recomendado',
    melhor_rota: 'Melhor rota',
    escala_longa: 'Escala longa',
    visto_transito: 'Exige visto trânsito',
    custo_elevado: 'Custo elevado'
};

export function flightStatusLabel(status) {
    return STATUS_LABEL[status] ?? STATUS_LABEL.candidata;
}

export function flightInsightLabel(insight) {
    return INSIGHT_LABEL[insight] ?? INSIGHT_LABEL.recomendado;
}

export function nextFlightStatus(status) {
    if (status === 'candidata') return 'escolhida';
    if (status === 'escolhida') return 'descartada';
    return 'candidata';
}

export function nextFlightInsight(insight) {
    const i = FLIGHT_INSIGHTS.indexOf(insight);
    return FLIGHT_INSIGHTS[(i + 1) % FLIGHT_INSIGHTS.length];
}

function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

export function simulationTicketCost(sim) {
    return Math.max(num(sim?.amount), 0);
}

export function simulationExtrasCost(sim) {
    return Math.max(num(sim?.extrasAmount ?? sim?.extras_amount), 0);
}

export function simulationFinalCost(sim) {
    return simulationTicketCost(sim) + simulationExtrasCost(sim);
}

export function flightTravelers(sim) {
    const n = Math.trunc(Number(sim?.travelers ?? sim?.passengers) || 1);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(9, n);
}

function str(value) {
    return value == null ? '' : String(value);
}

function destinationPointsOf(src) {
    if (src.destinationPoints == null || src.destinationPoints === '') {
        if (src.destination_points == null || src.destination_points === '') return null;
        return num(src.destination_points);
    }
    return num(src.destinationPoints);
}

/** Um voo é milhas ou dinheiro — nunca os dois caminhos ao mesmo tempo. */
export function flightPayWith(sim) {
    const miles = sim?.miles && typeof sim.miles === 'object' ? sim.miles : sim;
    if (!miles || typeof miles !== 'object') return 'cash';
    if (miles.payWith === 'points') return 'points';
    if (miles.payWith === 'cash') return 'cash';
    const dest = destinationPointsOf(miles);
    return dest != null && dest > 0 ? 'points' : 'cash';
}

function normalizeMiles(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const destinationPoints = destinationPointsOf(src);
    const payWith = flightPayWith({ ...src, destinationPoints });
    return {
        payWith,
        originProgramId: src.originProgramId ?? src.origin_program_id ?? null,
        destinationProgramId: src.destinationProgramId ?? src.destination_program_id ?? null,
        destinationPoints,
        taxesAmount:
            src.taxesAmount == null || src.taxesAmount === ''
                ? src.taxes_amount == null || src.taxes_amount === ''
                    ? null
                    : num(src.taxes_amount)
                : num(src.taxesAmount),
        taxesCurrency: str(src.taxesCurrency ?? src.taxes_currency) || 'EUR',
        taxFxRate:
            src.taxFxRate == null || src.taxFxRate === ''
                ? src.tax_fx_rate == null || src.tax_fx_rate === ''
                    ? null
                    : num(src.tax_fx_rate)
                : num(src.taxFxRate),
        taxIofPercent: Number(src.taxIofPercent ?? src.tax_iof_percent) || 0,
        taxSpreadPercent: Number(src.taxSpreadPercent ?? src.tax_spread_percent) || 0,
        conversionFrom: Math.max(1, Math.trunc(Number(src.conversionFrom ?? src.conversion_from) || 2)),
        conversionTo: Math.max(1, Math.trunc(Number(src.conversionTo ?? src.conversion_to) || 1)),
        bonusPercent: Number(src.bonusPercent ?? src.bonus_percent) || 0,
        bonusActive: src.bonusActive === false || src.bonus_active === false ? false : true,
        emissionId: src.emissionId ?? src.emission_id ?? null
    };
}

function connectionsOf(raw, key, snake) {
    const list = raw?.[key] ?? raw?.[snake] ?? [];
    if (!Array.isArray(list)) return [];
    return list.map((c) => ({
        id: c.id ?? crypto.randomUUID(),
        place: str(c.place),
        layoverMinutes: c.layoverMinutes ?? c.layover_minutes ?? null
    }));
}

export const BAGGAGE_OPTIONS = [
    { key: 'kg10', kg: 10, label: 'Cabine' },
    { key: 'kg23', kg: 23, label: 'Despacho' },
    { key: 'kg32', kg: 32, label: 'Extra' }
];

export function emptyBaggage() {
    return { kg10: 0, kg23: 0, kg32: 0 };
}

function qty(value) {
    const n = Math.trunc(Number(value) || 0);
    return Number.isFinite(n) ? Math.max(0, Math.min(9, n)) : 0;
}

export function normalizeBaggage(raw, included = false) {
    if (raw && typeof raw === 'object') {
        return {
            kg10: qty(raw.kg10 ?? raw.cabin10),
            kg23: qty(raw.kg23 ?? raw.hold23),
            kg32: qty(raw.kg32 ?? raw.hold32)
        };
    }
    return included ? { kg10: 0, kg23: 1, kg32: 0 } : emptyBaggage();
}

export function baggageHasPieces(b) {
    const bag = b ?? emptyBaggage();
    return qty(bag.kg10) + qty(bag.kg23) + qty(bag.kg32) > 0;
}

export function baggageLabel(b) {
    const bag = b ?? emptyBaggage();
    const bits = BAGGAGE_OPTIONS.filter((o) => qty(bag[o.key]) > 0).map((o) =>
        qty(bag[o.key]) > 1 ? `${qty(bag[o.key])}×${o.kg} kg` : `${o.kg} kg`
    );
    return bits.length ? bits.join(' · ') : null;
}

export const FLIGHT_TRIP_KINDS = ['oneway', 'roundtrip', 'multicity'];
export const FLIGHT_MULTICITY_MIN_HOPS = 2;
export const FLIGHT_MULTICITY_MAX_HOPS = 6;

export function emptyFlightHop(partial = {}) {
    return {
        id: partial.id ?? crypto.randomUUID(),
        origin: str(partial.origin),
        destination: str(partial.destination),
        departsAt: partial.departsAt ?? partial.departs_at ?? null,
        arrivesAt: partial.arrivesAt ?? partial.arrives_at ?? null,
        connections: connectionsOf(partial, 'connections', 'connections')
    };
}

export function emptyFlightSimulation() {
    const hop = emptyFlightHop();
    return {
        id: crypto.randomUUID(),
        label: '',
        origin: '',
        destination: '',
        departsAt: null,
        arrivesAt: null,
        connections: [],
        isRoundTrip: false,
        returnDepartsAt: null,
        returnArrivesAt: null,
        returnConnections: [],
        tripKind: 'oneway',
        hops: [hop],
        amount: null,
        extrasAmount: null,
        baggage: emptyBaggage(),
        baggageIncluded: false,
        insight: 'recomendado',
        notes: '',
        status: 'candidata',
        tripDestinationId: null,
        bookingURL: null,
        travelers: 1,
        miles: normalizeMiles(null)
    };
}

function tripKindOf(raw = {}) {
    const kind = raw.tripKind ?? raw.trip_kind;
    if (FLIGHT_TRIP_KINDS.includes(kind)) return kind;
    if (raw.isRoundTrip ?? raw.is_round_trip) return 'roundtrip';
    return 'oneway';
}

function hopsOf(raw = {}) {
    const list = raw.hops ?? raw.flight_hops ?? [];
    if (!Array.isArray(list) || list.length === 0) return [];
    return list.map((hop) => emptyFlightHop(hop ?? {}));
}

function cloneHop(hop) {
    return emptyFlightHop({
        ...hop,
        connections: (hop?.connections ?? []).map((c) => ({ ...c }))
    });
}

function hopsFromLegacy(raw, tripKind) {
    const first = emptyFlightHop({
        origin: raw.origin,
        destination: raw.destination,
        departsAt: raw.departsAt ?? raw.departs_at ?? null,
        arrivesAt: raw.arrivesAt ?? raw.arrives_at ?? null,
        connections: connectionsOf(raw, 'connections', 'connections')
    });
    if (tripKind === 'oneway') return [first];
    const second = emptyFlightHop({
        origin: tripKind === 'roundtrip' ? first.destination : '',
        destination: tripKind === 'roundtrip' ? first.origin : '',
        departsAt: raw.returnDepartsAt ?? raw.return_departs_at ?? null,
        arrivesAt: raw.returnArrivesAt ?? raw.return_arrives_at ?? null,
        connections: connectionsOf(raw, 'returnConnections', 'return_connections')
    });
    return [first, second];
}

function hopsForKind(raw, tripKind) {
    const stored = hopsOf(raw);
    if (tripKind === 'multicity') {
        let hops = stored.length ? stored.map(cloneHop) : hopsFromLegacy(raw, tripKind);
        while (hops.length < FLIGHT_MULTICITY_MIN_HOPS) {
            hops.push(emptyFlightHop({ origin: hops[hops.length - 1]?.destination ?? '' }));
        }
        return hops.slice(0, FLIGHT_MULTICITY_MAX_HOPS);
    }
    const legacy = hopsFromLegacy(raw, tripKind);
    return legacy.map((hop, i) => emptyFlightHop({ ...hop, id: stored[i]?.id ?? hop.id }));
}

function legacyFromHops(tripKind, hops) {
    const first = hops[0] ?? emptyFlightHop();
    const second = hops[1];
    const roundtrip = tripKind === 'roundtrip';
    return {
        origin: first.origin,
        destination: first.destination,
        departsAt: first.departsAt,
        arrivesAt: first.arrivesAt,
        connections: first.connections,
        isRoundTrip: roundtrip,
        returnDepartsAt: roundtrip ? second?.departsAt ?? null : null,
        returnArrivesAt: roundtrip ? second?.arrivesAt ?? null : null,
        returnConnections: roundtrip ? second?.connections ?? [] : []
    };
}

export function flightTripKind(sim) {
    return tripKindOf(sim);
}

export function flightTripKindLabel(sim) {
    const kind = flightTripKind(sim);
    if (kind === 'multicity') return 'Multidestino';
    if (kind === 'roundtrip') return 'Ida e volta';
    return 'Só ida';
}

export function flightHops(sim) {
    return hopsForKind(sim ?? {}, tripKindOf(sim ?? {}));
}

export function applyFlightTripKind(sim, tripKind) {
    const current = normalizeFlightSimulation(sim);
    const nextKind = FLIGHT_TRIP_KINDS.includes(tripKind) ? tripKind : current.tripKind;
    if (nextKind === current.tripKind) return current;
    const hops = current.hops.map(cloneHop);
    if (nextKind === 'oneway') {
        return normalizeFlightSimulation({ ...current, tripKind: 'oneway', hops: [hops[0]] });
    }
    if (nextKind === 'roundtrip') {
        const first = hops[0] ?? emptyFlightHop();
        const second = hops[1];
        return normalizeFlightSimulation({
            ...current,
            tripKind: 'roundtrip',
            hops: [
                first,
                emptyFlightHop({
                    id: second?.id,
                    origin: first.destination,
                    destination: first.origin,
                    departsAt: second?.departsAt ?? current.returnDepartsAt,
                    arrivesAt: second?.arrivesAt ?? current.returnArrivesAt,
                    connections: second?.connections ?? current.returnConnections
                })
            ]
        });
    }
    let nextHops = hops;
    if (current.tripKind === 'oneway') {
        nextHops = [hops[0], emptyFlightHop({ origin: hops[0]?.destination ?? '' })];
    } else if (nextHops.length < FLIGHT_MULTICITY_MIN_HOPS) {
        nextHops = [...nextHops, emptyFlightHop({ origin: hops[0]?.destination ?? '' })];
    }
    return normalizeFlightSimulation({ ...current, tripKind: 'multicity', hops: nextHops });
}

export function patchFlightHop(sim, hopId, patch) {
    const current = normalizeFlightSimulation(sim);
    const hops = current.hops.map((hop) => (hop.id === hopId ? emptyFlightHop({ ...hop, ...patch, id: hop.id }) : hop));
    return normalizeFlightSimulation({ ...current, hops });
}

export function addFlightHop(sim) {
    const current = applyFlightTripKind(sim, 'multicity');
    if (current.hops.length >= FLIGHT_MULTICITY_MAX_HOPS) return current;
    const last = current.hops[current.hops.length - 1];
    return normalizeFlightSimulation({
        ...current,
        hops: [...current.hops, emptyFlightHop({ origin: last?.destination ?? '' })]
    });
}

export function removeFlightHop(sim, hopId) {
    const current = normalizeFlightSimulation(sim);
    if (current.tripKind !== 'multicity' || current.hops.length <= FLIGHT_MULTICITY_MIN_HOPS) return current;
    return normalizeFlightSimulation({
        ...current,
        hops: current.hops.filter((hop) => hop.id !== hopId)
    });
}

export function normalizeFlightSimulation(raw = {}) {
    const base = emptyFlightSimulation();
    const baggage = normalizeBaggage(raw.baggage, !!(raw.baggageIncluded ?? raw.baggage_included));
    const tripKind = tripKindOf(raw);
    const hops = hopsForKind(raw, tripKind);
    const legacy = legacyFromHops(tripKind, hops);
    return {
        ...base,
        id: raw.id ?? base.id,
        label: str(raw.label),
        ...legacy,
        tripKind,
        hops,
        amount: raw.amount == null || raw.amount === '' ? null : num(raw.amount),
        extrasAmount: (() => {
            const extras = raw.extrasAmount ?? raw.extras_amount;
            return extras == null || extras === '' ? null : num(extras);
        })(),
        baggage,
        baggageIncluded: baggageHasPieces(baggage),
        insight: FLIGHT_INSIGHTS.includes(raw.insight) ? raw.insight : 'recomendado',
        notes: str(raw.notes),
        status: FLIGHT_STATUSES.includes(raw.status) ? raw.status : 'candidata',
        tripDestinationId: raw.tripDestinationId ?? raw.trip_destination_id ?? null,
        bookingURL: raw.bookingURL ?? raw.booking_url ?? null,
        travelers: flightTravelers(raw),
        miles: normalizeMiles(raw.miles)
    };
}

export function normalizeFlightSegment(raw = {}) {
    const sims = Array.isArray(raw.simulations) ? raw.simulations : [];
    return {
        id: raw.id ?? crypto.randomUUID(),
        title: str(raw.title) || 'Trecho',
        simulations: sims.map(normalizeFlightSimulation)
    };
}

export function tripFlightSegments(payload = {}) {
    const list = payload.flight_segments ?? payload.flightSegments ?? [];
    return Array.isArray(list) ? list.map(normalizeFlightSegment) : [];
}

function shortPlace(value) {
    const raw = str(value).trim();
    if (!raw) return '—';
    const t = resolveAirportLabelFromQuery(raw) || raw;
    const cut = t.split(',')[0].trim();
    return cut.length > 22 ? `${cut.slice(0, 20)}…` : cut;
}

function hopRouteSummary(hop) {
    const origin = shortPlace(hop?.origin);
    const destination = shortPlace(hop?.destination);
    const hubs = (hop?.connections ?? []).map((c) => shortPlace(c.place)).filter((p) => p !== '—');
    if (!hubs.length) return `${origin} → ${destination}`;
    return [origin, ...hubs, destination].join(' → ');
}

export function simulationRouteSummary(sim) {
    const kind = flightTripKind(sim);
    const hops = flightHops(sim);
    if (kind === 'multicity') {
        const places = [];
        for (const hop of hops) {
            const origin = shortPlace(hop.origin);
            const destination = shortPlace(hop.destination);
            const hubs = (hop.connections ?? []).map((c) => shortPlace(c.place)).filter((p) => p !== '—');
            if (!places.length) places.push(origin);
            else if (places[places.length - 1] !== origin) places.push(origin);
            places.push(...hubs, destination);
        }
        return places.filter((p, i) => p && (i === 0 || p !== places[i - 1])).join(' → ');
    }
    return hopRouteSummary({
        origin: sim.origin,
        destination: sim.destination,
        connections: sim.connections
    });
}

export function simulationLabelLine(sim) {
    const label = str(sim.label).trim();
    return label || simulationRouteSummary(sim);
}

function filledConnections(list) {
    return (list ?? []).filter((c) => str(c.place).trim());
}

export function connectionsCount(sim) {
    return flightHops(sim).reduce((n, hop) => n + filledConnections(hop.connections).length, 0);
}

export function connectionsCountLabel(sim) {
    const kind = flightTripKind(sim);
    const hops = flightHops(sim);
    if (kind === 'multicity') {
        const total = hops.reduce((n, hop) => n + filledConnections(hop.connections).length, 0);
        if (total === 0) return 'Direto · multidestino';
        return total === 1 ? '1 escala · multidestino' : `${total} escalas · multidestino`;
    }
    const outbound = filledConnections(hops[0]?.connections ?? sim.connections).length;
    if (kind !== 'roundtrip') {
        if (outbound === 0) return 'Direto';
        return outbound === 1 ? '1 escala' : `${outbound} escalas`;
    }
    const inbound = filledConnections(hops[1]?.connections ?? sim.returnConnections).length;
    if (outbound === 0 && inbound === 0) return 'Direto · ida e volta';
    const ida = outbound === 0 ? 'Ida direta' : outbound === 1 ? '1 escala ida' : `${outbound} escalas ida`;
    const volta = inbound === 0 ? 'volta direta' : inbound === 1 ? '1 escala volta' : `${inbound} escalas volta`;
    return `${ida} · ${volta}`;
}

export function duplicateFlightSimulation(sim) {
    const copy = normalizeFlightSimulation(sim);
    copy.id = crypto.randomUUID();
    if (copy.status === 'escolhida') copy.status = 'candidata';
    copy.hops = copy.hops.map((hop) => ({
        ...hop,
        id: crypto.randomUUID(),
        connections: hop.connections.map((c) => ({ ...c, id: crypto.randomUUID() }))
    }));
    const synced = normalizeFlightSimulation(copy);
    if (synced.miles) synced.miles = { ...synced.miles, emissionId: null };
    const trimmed = synced.label.trim();
    if (trimmed && !trimmed.endsWith('(cópia)')) synced.label = `${trimmed} (cópia)`;
    return synced;
}

export function sortFlightSimulations(list = []) {
    const rank = { escolhida: 0, candidata: 1, descartada: 2 };
    return [...list].sort((a, b) => {
        const r = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
        if (r) return r;
        const left = simulationFinalCost(a) || Number.POSITIVE_INFINITY;
        const right = simulationFinalCost(b) || Number.POSITIVE_INFINITY;
        return left - right;
    });
}

export function connectionLegRows(sim) {
    const kind = flightTripKind(sim);
    const hops = flightHops(sim);
    if (kind === 'multicity') {
        return hops
            .map((hop, index) => {
                const stops = filledConnections(hop.connections).map((c) => shortPlace(c.place));
                const route = hopRouteSummary(hop);
                return {
                    id: hop.id,
                    leg: 'hop',
                    hopIndex: index,
                    label: stops.length ? `${route}` : route
                };
            })
            .filter((row) => row.label && row.label !== '— → —');
    }
    const rows = [];
    const outbound = filledConnections(hops[0]?.connections ?? sim?.connections).map((c) => shortPlace(c.place));
    if (outbound.length) {
        rows.push({ id: 'outbound', leg: 'outbound', label: outbound.join(' → ') });
    }
    if (kind === 'roundtrip') {
        const inbound = filledConnections(hops[1]?.connections ?? sim.returnConnections).map((c) => shortPlace(c.place));
        if (inbound.length) {
            rows.push({ id: 'inbound', leg: 'inbound', label: inbound.join(' → ') });
        }
    }
    return rows;
}

export function googleFlightsSearchURL({ origin, destination, departsOn, returnOn, hops, tripKind } = {}) {
    if (tripKind === 'multicity' && Array.isArray(hops) && hops.length) {
        const parts = ['Multi-city flights'];
        for (const hop of hops) {
            const from = str(hop.origin).trim();
            const to = str(hop.destination).trim();
            if (!from || !to) continue;
            const day = str(hop.departsAt).slice(0, 10);
            parts.push(day ? `${from} to ${to} on ${day}` : `${from} to ${to}`);
        }
        if (parts.length < 2) return null;
        return `https://www.google.com/travel/flights?q=${encodeURIComponent(parts.join(' '))}`;
    }
    const from = str(origin).trim();
    const to = str(destination).trim();
    if (!from || !to) return null;
    const parts = [`Flights from ${from} to ${to}`];
    const out = str(departsOn).slice(0, 10);
    const back = str(returnOn).slice(0, 10);
    if (out) parts.push(`on ${out}`);
    if (back) parts.push(`returning ${back}`);
    return `https://www.google.com/travel/flights?q=${encodeURIComponent(parts.join(' '))}`;
}

export function googleFlightsSearchURLFromSim(sim) {
    const current = normalizeFlightSimulation(sim ?? {});
    return googleFlightsSearchURL({
        origin: current.origin,
        destination: current.destination,
        departsOn: current.departsAt,
        returnOn: current.tripKind === 'roundtrip' ? current.returnDepartsAt : null,
        hops: current.hops,
        tripKind: current.tripKind
    });
}
