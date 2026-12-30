import { useMemo, useRef, useState } from 'react';
import { groundTransportPlannerSnapshot } from '@motor/viagens/ground-transport-planner.js';
import { ViagensPortalSection } from '../components/ViagensPortalSection';
import type { TripDraft } from '../components/ViagemFicha';
import { TerrestreResumo } from '../components/transporte/TerrestreResumo';
import { TransporteTerrestrePanel } from '../components/transporte/TransporteTerrestrePanel';
import { normalizeGroundTransports } from '../domain/ground-transport';
import {
    HOMOLOG_TERRESTRE_QUOTES,
    createHomologTerrestreStore,
    readHomologTerrestreStore,
    writeHomologTerrestreStore,
    type HomologTerrestreStore
} from '../homologacao/transporte-terrestre-fixture';
import { formatBRL } from '../utils/map-utils';
import type { TripGroundTransport } from '../types';
import '../theme/viagens-theme.css';
import '../styles/viagens-ficha-toolbar.css';
import '../styles/viagens-ficha-form.css';
import '../styles/voos-workspace.css';
import '../styles/viagens-transporte-modern.css';
import '../styles/transporte-terrestre-workspace.css';
import '../styles/orcamento-workspace.css';
import '../styles/voos-minimal.css';
import '../styles/homologacao-origem-v2.css';

export function TransporteTerrestreHomologacaoPage() {
    const [store, setStore] = useState<HomologTerrestreStore>(() => readHomologTerrestreStore());
    const addRef = useRef<(() => void) | null>(null);
    const snap = useMemo(
        () =>
            groundTransportPlannerSnapshot({
                payload: store.draft.payload,
                budgetCaps: store.draft.budgetCaps,
                financeMovements: store.financeMovements
            }),
        [store]
    );
    const legsKept = (store.draft.payload.legs ?? []).length;
    const legacyTrain = normalizeGroundTransports(store.draft.payload).find(
        (row) => row.id === 'homolog-legacy-train'
    );

    function persist(next: HomologTerrestreStore) {
        writeHomologTerrestreStore(next);
        setStore(next);
    }

    function patchDraft(mutate: TripGroundTransport[] | ((prev: TripGroundTransport[]) => TripGroundTransport[])) {
        setStore((prev) => {
            const current = normalizeGroundTransports(prev.draft.payload);
            const nextRows = typeof mutate === 'function' ? mutate(current) : mutate;
            const draft: TripDraft = {
                ...prev.draft,
                payload: {
                    ...prev.draft.payload,
                    ground_transports: nextRows
                }
            };
            const next = { ...prev, draft };
            writeHomologTerrestreStore(next);
            return next;
        });
    }

    return (
        <ViagensPortalSection ficha>
            <div className="viagens-root homolog-origem">
                <header className="homolog-origem__banner">
                    <div>
                        <p className="homolog-origem__kicker">Ambiente isolado</p>
                        <h1>Homologação do planejador terrestre</h1>
                        <p>
                            Viagem Aurora fictícia. Persistência só neste navegador. Sem China 2027, sem
                            gravação no Orçamento real e sem criar despesas.
                        </p>
                    </div>
                    <div className="homolog-origem__actions">
                        <button type="button" onClick={() => addRef.current?.()}>
                            Adicionar trecho
                        </button>
                        <button type="button" onClick={() => persist(createHomologTerrestreStore())}>
                            Restaurar cenário inicial
                        </button>
                    </div>
                </header>

                <section className="homolog-origem__guide" aria-label="Cenários para validar">
                    <h2>O que conferir</h2>
                    <ul>
                        <li>Teto R$ 2.000,00. Comprometido da categoria: R$ 420,00 (300 + 120).</li>
                        <li>
                            Porto → Lisboa: 40 EUR por pessoa, câmbio 6,20 gravado, contratado 90 EUR = R$
                            558,00. Sem vínculo, entra no projetado pelo contratado.
                        </li>
                        <li>Metrô Lisboa: 80 EUR × 6,20 = R$ 496,00, ainda sem vínculo.</li>
                        <li>
                            Porto → Faro está vinculado ao lançamento de R$ 300,00. O estimado 340 não soma de
                            novo.
                        </li>
                        <li>
                            Projetado esperado no cenário inicial: R$ 1.474,00. Margem: R$ 526,00. Pago: R$
                            300,00.
                        </li>
                        <li>
                            O trem genérico e o DiDi fictício ficam em Registros preservados, com o vínculo do
                            roteiro intacto.
                        </li>
                        <li>`payload.legs` continua com {legsKept} item após editar e restaurar.</li>
                        <li>Cancelar ou fechar o formulário descarta as alterações. Só Concluir grava.</li>
                        <li>
                            O lançamento de R$ 300,00 já vinculado a Porto → Faro não aparece para outro
                            trecho.
                        </li>
                        <li>
                            Lisboa → Faro está em Aguardando abertura das vendas, com duração 3h10 e valor
                            zerado para não alterar o projetado.
                        </li>
                    </ul>
                </section>

                <section className="homolog-origem__live" aria-label="Indicadores atuais">
                    <div>
                        <span>Teto</span>
                        <strong>{formatBRL(snap.cap)}</strong>
                    </div>
                    <div>
                        <span>Projetado</span>
                        <strong>{formatBRL(snap.projected)}</strong>
                    </div>
                    <div>
                        <span>Comprometido</span>
                        <strong>{formatBRL(snap.committed)}</strong>
                    </div>
                    <div>
                        <span>Margem</span>
                        <strong>{formatBRL(snap.margin)}</strong>
                    </div>
                    <div>
                        <span>Estimado</span>
                        <strong>{formatBRL(snap.estimated)}</strong>
                    </div>
                    <div>
                        <span>Contratado</span>
                        <strong>{formatBRL(snap.contracted)}</strong>
                    </div>
                    <div>
                        <span>Pago</span>
                        <strong>{formatBRL(snap.paid)}</strong>
                    </div>
                    <div>
                        <span>Em aberto</span>
                        <strong>{formatBRL(snap.uncovered)}</strong>
                    </div>
                    <div>
                        <span>Legs preservados</span>
                        <strong>{legsKept}</strong>
                    </div>
                    <div>
                        <span>Trem legado</span>
                        <strong>{legacyTrain ? 'ID preservado' : 'ausente'}</strong>
                    </div>
                </section>

                <TerrestreResumo draft={store.draft} financeMovements={store.financeMovements} />
                <TransporteTerrestrePanel
                    draft={store.draft}
                    payload={store.draft.payload}
                    destinations={store.draft.payload.destinations ?? []}
                    expenses={store.draft.payload.expenses ?? []}
                    travelers={store.draft.payload.tripIdentity?.travelers ?? []}
                    financeMovements={store.financeMovements}
                    quotes={HOMOLOG_TERRESTRE_QUOTES}
                    registerAddRef={addRef}
                    onChange={patchDraft}
                />
            </div>
        </ViagensPortalSection>
    );
}
