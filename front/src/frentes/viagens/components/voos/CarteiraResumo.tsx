import { formatPts, type MilesProgram } from '../../pages/pontos/pontos-format';

export type WalletNeed = {
    program: MilesProgram;
    needed: number;
    gap: number;
};

type Props = {
    programs: MilesProgram[];
    needs: WalletNeed[];
    onOpen: (id: string) => void;
};

export function CarteiraResumo({ programs, needs, onOpen }: Props) {
    const needById = new Map(needs.map((n) => [n.program.id, n]));
    const cards = programs.length > 0 ? programs : [];

    return (
        <div className="carteira-resumo">
            {cards.length === 0 ? (
                <p className="voos-resumo__hint">
                    Nenhuma carteira ainda. Crie a primeira para acompanhar pontos, Avios e milhas.
                </p>
            ) : null}
            <div className="carteira-resumo__grid">
                {cards.map((program, index) => {
                    const need = needById.get(program.id);
                    const have = program.available ?? program.balance;
                    const balance = program.balance;
                    const reserved =
                        program.committed ?? (balance > have ? Math.max(0, balance - have) : 0);
                    const needed = need?.needed ?? 0;
                    const gap = need?.gap ?? 0;
                    const pct = needed > 0 ? Math.min(100, Math.round((have / needed) * 100)) : have > 0 ? 100 : 0;
                    const needCopy =
                        needed > 0 && gap > 0 ? `Faltam ${formatPts(gap)}` : null;
                    const ariaNeed =
                        needed > 0
                            ? gap > 0
                                ? `Faltam ${formatPts(gap)} para emitir.`
                                : 'Pontos cobertos para esta viagem.'
                            : 'Sem uso nos voos desta viagem.';
                    return (
                        <button
                            key={program.id}
                            type="button"
                            className={`carteira-mini pontos-wallet--${program.brand} pontos-wallet--unit-${program.unit || 'pontos'}`}
                            style={{ ['--shine-delay' as string]: `${index * 0.55}s` }}
                            onClick={() => onOpen(program.id)}
                            aria-label={`Abrir ${program.name}, ${formatPts(have)} disponíveis. ${ariaNeed}`}
                        >
                            <div className="carteira-mini__head">
                                <span className="carteira-mini__name">{program.name}</span>
                            </div>
                            <span className="sr-only">Disponível</span>
                            <strong className="carteira-mini__saldo">{formatPts(have)}</strong>
                            {reserved > 0 ? (
                                <span className="carteira-mini__sub">Reservado {formatPts(reserved)}</span>
                            ) : null}
                            {(program.transferBonusPercent ?? 0) > 0 || program.clubActive ? (
                                <span className="carteira-mini__perks">
                                    {(program.transferBonusPercent ?? 0) > 0 ? (
                                        <em>+{program.transferBonusPercent}%</em>
                                    ) : null}
                                    {program.clubActive ? <em>Clube</em> : null}
                                </span>
                            ) : null}
                            {needCopy ? (
                                <span className="carteira-mini__need is-out">{needCopy}</span>
                            ) : null}
                            {needed > 0 ? (
                                <span
                                    className={`carteira-mini__bar${gap > 0 ? ' is-out' : ' is-ok'}`}
                                    aria-hidden
                                >
                                    <span style={{ width: `${pct}%` }} />
                                </span>
                            ) : null}
                            <span className="carteira-mini__open">Abrir</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
