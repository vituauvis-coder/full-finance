import type { buildOrcamentoSnapshot } from './orcamento-model';
import { OrcamentoAccumulation } from './OrcamentoAccumulation';
import { OrcamentoBudgetTotal } from './OrcamentoBudgetTotal';
import { OrcamentoMonthlyPlan } from './OrcamentoMonthlyPlan';

type Snap = ReturnType<typeof buildOrcamentoSnapshot>;

type Props = {
    snap: Snap;
    monthKey: string;
    onMonthKey: (monthKey: string) => void;
    onOpenHistory: () => void;
    onOpenAporte: () => void;
};

export function OrcamentoOverview({
    snap,
    monthKey,
    onMonthKey,
    onOpenHistory,
    onOpenAporte
}: Props) {
    return (
        <section className="orc-overview" aria-label="Orçamento total, meta de acumulação e planejamento mensal">
            <OrcamentoBudgetTotal snap={snap} />
            <OrcamentoAccumulation snap={snap} />
            <OrcamentoMonthlyPlan
                rows={snap.monthlyPlan}
                monthKey={monthKey}
                monthlyNeed={snap.monthlyNeed ?? 0}
                contributionCount={snap.contributionMonthKeys.length}
                onMonthKey={onMonthKey}
                onOpenHistory={onOpenHistory}
                onOpenAporte={onOpenAporte}
            />
        </section>
    );
}
