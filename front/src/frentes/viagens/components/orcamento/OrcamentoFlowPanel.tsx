import { formatBRL } from '../../utils/map-utils';
import { monthEffort } from '@motor/viagens/trip-budget-flow.js';

export type FlowRow = {
    monthKey: string;
    label: string;
    embark?: boolean;
    aporteRealizado: number;
    aportePrevisto: number;
    externalDue: number;
    rendaDue: number;
    outraDue: number;
    cofrinhoDue: number;
    origemCofrinhoConfirmada?: number;
    origemPendente?: number;
};

export function OrcamentoFlowPanel({ rows, monthlyNeed }: { rows: FlowRow[]; monthlyNeed: number }) {
    return (
        <div className="orc-flow">
            <p className="orc-flow__need">Aporte mensal {formatBRL(monthlyNeed)}</p>
            <ul className="orc-flow__list">
                {rows.map((row) => {
                    const effort = monthEffort({
                        aporteRealizado: row.aporteRealizado,
                        aportePrevisto: row.aportePrevisto,
                        externalDue: row.externalDue,
                        cofrinhoDue: row.cofrinhoDue
                    });
                    return (
                        <li key={row.monthKey} className={row.embark ? 'is-embark' : undefined}>
                            <span>{row.label}</span>
                            <span>Aporte {formatBRL(effort.aporte)}</span>
                            <span>Renda {formatBRL(row.rendaDue)}</span>
                            <span>Outra fonte {formatBRL(row.outraDue)}</span>
                            <span>Cofrinho {formatBRL(effort.cofrinhoDue)}</span>
                            <span>Esforço {formatBRL(effort.effort)}</span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}