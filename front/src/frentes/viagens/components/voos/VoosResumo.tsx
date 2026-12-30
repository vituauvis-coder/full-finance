import { useMemo } from 'react';
import {
    optionScore,
    tripFlightScenario,
    usesMilesPath
} from '@motor/viagens/flight-ledger.js';
import {
    baggageLabel,
    connectionsCount,
    simulationFinalCost,
    simulationLabelLine,
    tripFlightSegments
} from '@motor/viagens/flight-simulation.js';
import { formatAirMs, simulationAirMs } from '../../domain/flightDisplay';
import { formatBRL } from '../../utils/map-utils';
import type { MilesProgram } from '../../pages/pontos/pontos-format';
import type { TripFlightSegment, TripFlightSimulation, TripPayload } from '../../types';

type Props = {
    payload: TripPayload;
    programsForLedger: MilesProgram[];
};

export function flightOverview(payload: TripPayload) {
    const segments = tripFlightSegments(payload) as TripFlightSegment[];
    const sims = segments.flatMap((s) => s.simulations ?? []);
    const live = sims.filter((s) => s.status !== 'descartada');
    const registered = live.filter((s) => s.status === 'escolhida');
    const options = live.filter((s) => s.status === 'candidata');
    const registeredCost = registered.reduce((n, s) => n + simulationFinalCost(s), 0);
    return {
        segments: segments.length,
        live: live.length,
        registered: registered.length,
        options: options.length,
        registeredCost
    };
}

export function VoosResumo({ payload, programsForLedger }: Props) {
    const scene = useMemo(
        () => tripFlightScenario(tripFlightSegments(payload) as TripFlightSegment[], programsForLedger),
        [payload, programsForLedger]
    );
    const sceneAir = formatAirMs(
        scene.rows.reduce((n, row) => n + simulationAirMs(row.sim as TripFlightSimulation), 0)
    );
    const sceneConn = scene.rows.reduce(
        (n, row) => n + (connectionsCount(row.sim as TripFlightSimulation) as number),
        0
    );
    const sceneBags = [
        ...new Set(
            scene.rows
                .map((row) => baggageLabel((row.sim as TripFlightSimulation).baggage))
                .filter(Boolean) as string[]
        )
    ];

    return (
        <section className="voos-resumo" aria-label="Resumo de passagens">
            <article className="voos-resumo__col">
                <h2>Resumo de Passagens</h2>
                {scene.rows.length === 0 ? (
                    <p className="voos-resumo__hint">Monte um voo abaixo para ver o melhor cenário.</p>
                ) : (
                    <div className="voos-scene">
                        <div className="voos-scene__legs">
                            {scene.rows.map((row) => {
                                const sim = row.sim as TripFlightSimulation;
                                const miles = usesMilesPath(sim, programsForLedger);
                                const cost = optionScore(sim, programsForLedger);
                                const air = formatAirMs(simulationAirMs(sim));
                                const bags = baggageLabel(sim.baggage);
                                const conn = connectionsCount(sim) as number;
                                const route = simulationLabelLine(sim);
                                return (
                                    <article
                                        key={row.segmentId}
                                        className={`voos-scene__leg${row.chosen ? ' is-picked' : ''}`}
                                    >
                                        <header className="voos-scene__head">
                                            <p className="voos-scene__kicker">{row.title}</p>
                                            <em className={`voos-scene__tag${row.chosen ? ' is-on' : ''}`}>
                                                {row.chosen ? 'Escolhido' : 'Melhor custo'}
                                            </em>
                                        </header>
                                        <div className="voos-scene__main">
                                            <strong>{route}</strong>
                                            <div className="voos-scene__cost">
                                                <span>{miles ? 'Milhas' : 'Dinheiro'}</span>
                                                <b>{cost != null ? formatBRL(cost) : '—'}</b>
                                            </div>
                                        </div>
                                        <ul className="voos-scene__chips">
                                            <li>{air ?? 'Sem horário'}</li>
                                            <li>
                                                {conn > 0
                                                    ? `${conn} escala${conn === 1 ? '' : 's'}`
                                                    : 'Direto'}
                                            </li>
                                            <li>{bags ?? 'Sem bagagem'}</li>
                                        </ul>
                                    </article>
                                );
                            })}
                        </div>
                        <div className="voos-scene__total">
                            <div>
                                <span>Total do cenário</span>
                                <strong>
                                    {scene.totals.total > 0 ? formatBRL(scene.totals.total) : '—'}
                                </strong>
                            </div>
                            <ul>
                                <li>{sceneAir ? `${sceneAir} de voo` : 'Tempo a definir'}</li>
                                <li>
                                    {sceneConn > 0
                                        ? `${sceneConn} escala${sceneConn === 1 ? '' : 's'}`
                                        : 'Sem escalas'}
                                </li>
                                <li>{sceneBags.length ? sceneBags.join(' · ') : 'Sem bagagem'}</li>
                            </ul>
                        </div>
                    </div>
                )}
            </article>
        </section>
    );
}
