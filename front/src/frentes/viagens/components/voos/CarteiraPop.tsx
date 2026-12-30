import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { tripFlightSegments } from '@motor/viagens/flight-simulation.js';
import { flightLedger, tripWalletPointsNeeded } from '@motor/viagens/flight-ledger.js';
import { fetchMilesPrograms } from '../../api/miles';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import { formatBRL } from '../../utils/map-utils';
import { formatPts, type ConversionRate, type MilesProgram } from '../../pages/pontos/pontos-format';
import type { TripFlightSegment, TripFlightSimulation, TripPayload } from '../../types';
import {
    dropMilesCalcSave,
    loadMilesCalcSaves,
    pushMilesCalcSave,
    putMilesCalcSave,
    type MilesCalcSave
} from '../../utils/miles-calc-saves';
import { CarteiraResumo, type WalletNeed } from './CarteiraResumo';
import { CarteiraSheet } from './CarteiraSheet';
import { MilesCalcHistoryPop } from './MilesCalcHistoryPop';
import { MilesCalculatorPop } from './MilesCalculatorPop';

type Props = {
    open: boolean;
    tripId: string;
    payload: TripPayload;
    programs: MilesProgram[];
    programsForLedger: MilesProgram[];
    walletLoading?: boolean;
    walletError?: string | null;
    onWalletReload: () => void;
    onClose: () => void;
};

function calcTitle(sim: TripFlightSimulation, programs: MilesProgram[]) {
    const L = flightLedger(sim, programs);
    if (L.hasMiles && L.dayValue > 0) {
        return `${formatPts(L.destPts)} · ${formatBRL(L.dayValue)}`;
    }
    if (L.cash > 0) return formatBRL(L.cash);
    return 'Simulação';
}

export function CarteiraPop({
    open,
    tripId,
    payload,
    programs,
    programsForLedger,
    walletLoading = false,
    walletError = null,
    onWalletReload,
    onClose
}: Props) {
    const [rates, setRates] = useState<ConversionRate[]>([]);
    const [sheet, setSheet] = useState<string | 'create' | null>(null);
    const [calc, setCalc] = useState<{ kind: 'new' } | { kind: 'saved'; save: MilesCalcSave } | null>(null);
    const [history, setHistory] = useState(false);
    const [saves, setSaves] = useState<MilesCalcSave[]>(() => loadMilesCalcSaves());

    const needs = useMemo((): WalletNeed[] => {
        const fromFlights = tripWalletPointsNeeded(tripFlightSegments(payload) as TripFlightSegment[]);
        return programs.map((program) => {
            const needed = fromFlights.get(program.id) ?? 0;
            const have = program.available ?? program.balance;
            return { program, needed, gap: Math.max(0, needed - have) };
        });
    }, [programs, payload]);

    const walletTripHint = useMemo(() => {
        const withNeed = needs.filter((n) => n.needed > 0);
        if (!withNeed.length) return null;
        const totalGap = withNeed.reduce((sum, n) => sum + n.gap, 0);
        if (totalGap > 0) {
            const wallets = withNeed.filter((n) => n.gap > 0).length;
            return {
                tone: 'warn' as const,
                text: `Para emitir os voos desta viagem faltam ${formatPts(totalGap)}${
                    wallets > 1 ? ` em ${wallets} carteiras` : ''
                }.`
            };
        }
        return { tone: 'ok' as const, text: 'Pontos cobertos para os voos desta viagem.' };
    }, [needs]);

    useEffect(() => {
        if (!open) {
            setSheet(null);
            setCalc(null);
            setHistory(false);
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (history) {
                setHistory(false);
                return;
            }
            if (calc) {
                setCalc(null);
                return;
            }
            if (sheet) {
                setSheet(null);
                return;
            }
            onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, history, calc, sheet, onClose]);

    useEffect(() => {
        if (!calc || rates.length > 0) return;
        let cancelled = false;
        void fetchMilesPrograms()
            .then((listed) => {
                if (!cancelled) setRates(listed.rates ?? []);
            })
            .catch(() => {
                if (!cancelled) setRates([]);
            });
        return () => {
            cancelled = true;
        };
    }, [calc, rates.length]);

    if (!open) return null;

    return (
        <>
            <div
                className="voos-overlay"
                role="presentation"
                onClick={(e) => {
                    if (e.target === e.currentTarget) onClose();
                }}
            >
                <div
                    className="voos-editor carteira-wallet-pop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="carteira-pop-title"
                >
                    <header className="voos-editor__head">
                        <div className="voos-editor__identity">
                            <p className="pontos-kicker">Milhas</p>
                            <h2 id="carteira-pop-title">Carteira</h2>
                        </div>
                        <div className="carteira-wallet-pop__tools">
                            <Link
                                to="/viagens/milhas"
                                className="voos-resumo__tool voos-resumo__tool--link"
                                title="Central de milhas"
                            >
                                <MaterialIcon name="loyalty" variant="app" opticalSize={18} />
                                Central
                            </Link>
                            <button
                                type="button"
                                className="voos-resumo__tool"
                                onClick={() => setCalc({ kind: 'new' })}
                                title="Calculadora de milhas"
                            >
                                <MaterialIcon name="calculate" variant="app" opticalSize={18} />
                                Calcular
                            </button>
                            <button
                                type="button"
                                className="voos-icon-btn"
                                onClick={() => setHistory(true)}
                                title="Simulações salvas"
                                aria-label="Simulações salvas"
                            >
                                <MaterialIcon name="history" variant="app" opticalSize={18} />
                            </button>
                            <button
                                type="button"
                                className="voos-icon-btn voos-icon-btn--oceano"
                                onClick={() => setSheet('create')}
                                title="Nova carteira"
                                aria-label="Nova carteira"
                            >
                                <MaterialIcon name="add" variant="app" opticalSize={18} />
                            </button>
                            <button
                                type="button"
                                className="voos-icon-btn"
                                onClick={onClose}
                                title="Fechar"
                                aria-label="Fechar carteira"
                            >
                                <MaterialIcon name="close" variant="app" opticalSize={20} />
                            </button>
                        </div>
                    </header>
                    <div className="carteira-wallet-pop__body">
                        {walletError ? <p className="voos-resumo__hint">{walletError}</p> : null}
                        {walletTripHint?.tone === 'warn' ? (
                            <p className="voos-resumo__hint voos-resumo__hint--trip voos-resumo__hint--warn">
                                {walletTripHint.text}
                            </p>
                        ) : null}
                        {walletLoading && programs.length === 0 ? (
                            <p className="voos-resumo__hint voos-resumo__hint--loading" aria-live="polite">
                                Carregando carteira…
                            </p>
                        ) : null}
                        <CarteiraResumo programs={programs} needs={needs} onOpen={(id) => setSheet(id)} />
                    </div>
                </div>
            </div>

            {sheet ? (
                <CarteiraSheet
                    tripId={tripId}
                    programId={sheet}
                    onClose={() => setSheet(null)}
                    onChanged={onWalletReload}
                />
            ) : null}

            {calc ? (
                <MilesCalculatorPop
                    key={calc.kind === 'new' ? 'new' : calc.save.id}
                    programs={programsForLedger}
                    rates={rates}
                    initial={calc.kind === 'new' ? null : calc.save.sim}
                    saveId={calc.kind === 'new' ? null : calc.save.id}
                    view={calc.kind === 'saved'}
                    originProgramId={programs[0]?.id}
                    fixed
                    onSave={(sim, saveId) => {
                        const title = calcTitle(sim, programsForLedger);
                        if (saveId) {
                            const list = putMilesCalcSave(saveId, title, sim);
                            setSaves(list);
                            return saveId;
                        }
                        const list = pushMilesCalcSave(title, sim);
                        setSaves(list);
                        return list[0].id;
                    }}
                    onClose={() => setCalc(null)}
                />
            ) : null}

            {history ? (
                <MilesCalcHistoryPop
                    saves={saves}
                    onOpen={(save) => {
                        setHistory(false);
                        setCalc({ kind: 'saved', save });
                    }}
                    onDrop={(id) => setSaves(dropMilesCalcSave(id))}
                    onClose={() => setHistory(false)}
                />
            ) : null}
        </>
    );
}
