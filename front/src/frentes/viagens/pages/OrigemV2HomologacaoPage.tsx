import { useMemo, useState } from 'react';
import { ViagensPortalSection } from '../components/ViagensPortalSection';
import { TripOrcamentoPanel } from '../components/orcamento/TripOrcamentoPanel';
import { buildOrcamentoSnapshot } from '../components/orcamento/orcamento-model';
import type { TripDraft } from '../components/ViagemFicha';
import { formatBRL } from '../utils/map-utils';
import {
    HOMOLOG_BANK,
    HOMOLOG_CARD,
    HOMOLOG_UNRELATED_COFRINHO,
    createHomologCofrinhoMeta,
    createHomologStore,
    createHomologTrip,
    readHomologStore,
    syncHomologFinanceMovements,
    writeHomologStore,
    type HomologStore
} from '../homologacao/origem-v2-fixture';
import '../theme/viagens-theme.css';
import '../styles/viagens-ficha-toolbar.css';
import '../styles/viagens-ficha-form.css';
import '../styles/orcamento-workspace.css';
import '../styles/viagens-canvas.css';
import '../styles/homologacao-origem-v2.css';

export function OrigemV2HomologacaoPage() {
    const [store, setStore] = useState<HomologStore>(() => readHomologStore());
    const trip = useMemo(() => {
        const base = createHomologTrip();
        return {
            ...base,
            title: store.draft.title,
            startsOn: store.draft.startsOn,
            endsOn: store.draft.endsOn,
            budgetCaps: store.draft.budgetCaps,
            payload: store.draft.payload
        };
    }, [store.draft]);
    const creditAccounts = store.walletUnavailable ? [] : [HOMOLOG_CARD];
    const bankAccounts = [HOMOLOG_BANK];
    const cofrinhoMeta = createHomologCofrinhoMeta();
    const snap = useMemo(
        () =>
            buildOrcamentoSnapshot(store.draft, new Date(), {
                financeMovements: store.financeMovements,
                cofrinhoMeta,
                cardAccounts: creditAccounts
            }),
        [store.draft, store.financeMovements, creditAccounts, cofrinhoMeta]
    );

    function persist(next: HomologStore) {
        writeHomologStore(next);
        setStore(next);
    }

    function patchDraft(fn: (draft: TripDraft) => TripDraft) {
        setStore((prev) => {
            const draft = fn(prev.draft);
            const next = { ...prev, draft };
            writeHomologStore(next);
            return next;
        });
    }

    function flushSave() {
        setStore((prev) => {
            const financeMovements = syncHomologFinanceMovements(prev.draft, prev.financeMovements);
            const next = { ...prev, financeMovements };
            writeHomologStore(next);
            return next;
        });
    }

    function resetFixture() {
        const next = createHomologStore();
        persist(next);
    }

    return (
        <ViagensPortalSection ficha>
            <div className="viagens-root homolog-origem">
                <header className="homolog-origem__banner">
                    <div>
                        <p className="homolog-origem__kicker">Ambiente isolado</p>
                        <h1>Homologação da origem no lançamento</h1>
                        <p>
                            Viagem fictícia, persistência só neste navegador. Sem China 2027, sem cofrinhos
                            reais e sem gravação no Dinheiro pessoal. A origem agora é um campo do
                            formulário, com um único Salvar.
                        </p>
                    </div>
                    <div className="homolog-origem__actions">
                        <label className="homolog-origem__toggle">
                            <input
                                type="checkbox"
                                checked={store.walletUnavailable}
                                onChange={(event) =>
                                    persist({ ...store, walletUnavailable: event.target.checked })
                                }
                            />
                            Simular carteira indisponível
                        </label>
                        <button type="button" onClick={resetFixture}>
                            Restaurar cenário inicial
                        </button>
                    </div>
                </header>

                <section className="homolog-origem__guide" aria-label="Cenários para validar">
                    <h2>Cenários desta versão</h2>
                    <ul>
                        <li>Hotel fictício 3x: origem indefinida; escolher uma fonte aplica à compra toda.</li>
                        <li>Passeio fictício 3x misto: o campo mostra Origens mistas, sem sugerir uma fonte única.</li>
                        <li>Jantar fictício confirmado: alterar a origem pede confirmação extra.</li>
                        <li>Pix fictício: dá para salvar com origem indefinida; Cancelar não persiste o rascunho.</li>
                        <li>A origem vale para todas as parcelas. A meta aparece de forma discreta antes de salvar.</li>
                    </ul>
                </section>

                <section className="homolog-origem__live" aria-label="Indicadores atuais">
                    <div>
                        <span>Orçamento</span>
                        <strong>{formatBRL(snap.totalCaps)}</strong>
                    </div>
                    <div>
                        <span>Comprometido</span>
                        <strong>{formatBRL(snap.spentTotal)}</strong>
                    </div>
                    <div>
                        <span>Pago</span>
                        <strong>{formatBRL(snap.paidTotal)}</strong>
                    </div>
                    <div>
                        <span>A pagar</span>
                        <strong>{formatBRL(snap.toPayTotal)}</strong>
                    </div>
                    <div>
                        <span>Disponível</span>
                        <strong>{formatBRL(snap.availableToSpend)}</strong>
                    </div>
                    <div>
                        <span>Meta</span>
                        <strong>{formatBRL(snap.accumulation.meta)}</strong>
                    </div>
                    <div>
                        <span>Saldo do cofrinho</span>
                        <strong>{formatBRL(snap.accumulation.saldoDisponivel)}</strong>
                    </div>
                    <div>
                        <span>Falta juntar</span>
                        <strong>{formatBRL(snap.accumulation.faltaJuntar)}</strong>
                    </div>
                    <div>
                        <span>Origem pendente</span>
                        <strong>{formatBRL(snap.funding.origemPendente)}</strong>
                    </div>
                    <div>
                        <span>Cofrinho confirmado</span>
                        <strong>{formatBRL(snap.funding.origemCofrinhoConfirmada)}</strong>
                    </div>
                    <div>
                        <span>Externa confirmada</span>
                        <strong>{formatBRL(snap.funding.origemExternaConfirmada)}</strong>
                    </div>
                    <div>
                        <span>{HOMOLOG_UNRELATED_COFRINHO.name}</span>
                        <strong>{formatBRL(HOMOLOG_UNRELATED_COFRINHO.remaining)}</strong>
                    </div>
                </section>

                <TripOrcamentoPanel
                    trip={trip}
                    draft={store.draft}
                    onPatch={patchDraft}
                    onFlushSave={flushSave}
                    financeMovements={store.financeMovements}
                    tripCofrinhoMeta={cofrinhoMeta}
                    creditAccounts={creditAccounts}
                    bankAccounts={bankAccounts}
                    isolatedFinance
                />

                <section className="homolog-origem__finance" aria-label="Espelho fictício de Finanças">
                    <h2>Finanças fictícias</h2>
                    <p>Sincronização local por `trip_expense_id`. Nenhuma linha pessoal é lida ou gravada.</p>
                    <table>
                        <thead>
                            <tr>
                                <th>Linha</th>
                                <th>trip_expense_id</th>
                                <th>Valor</th>
                                <th>Pago</th>
                                <th>Conta</th>
                            </tr>
                        </thead>
                        <tbody>
                            {store.financeMovements.map((line) => (
                                <tr key={line.id}>
                                    <td>{line.description}</td>
                                    <td>{line.tripExpenseId ?? '—'}</td>
                                    <td>{formatBRL(line.amount)}</td>
                                    <td>
                                        {line.ledgerKind === 'aporte'
                                            ? 'Aporte'
                                            : line.installmentCount && line.installmentCount > 1
                                              ? (line.cashOutConfirmedPeriods ?? []).join(', ') || 'Nenhuma parcela'
                                              : line.isPaid
                                                ? 'Pago'
                                                : 'A pagar'}
                                    </td>
                                    <td>{line.account?.id ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            </div>
        </ViagensPortalSection>
    );
}
