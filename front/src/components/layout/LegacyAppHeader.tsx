import { useLocation } from 'react-router-dom';
import { DashboardHeaderActions } from '../../frentes/dashboard/components/header/DashboardHeaderActions';
import { useFinanceShellVeil } from '../../hooks/useFinanceShellVeil';
import { useViagensShellVeil } from '../../hooks/useViagensShellVeil';
import { LEGACY_PAGE_HEADERS, legacyPageIdFromPath, tarefasHeaderMeta } from '../../legacy/routeMap';
import {
    AppHeaderTitleSkeleton,
    HeaderNotificationsSkeleton,
    HeaderRightSkeleton
} from '../skeleton/HeaderChromeSkeleton';
import { MaterialIcon } from '../icons/MaterialIcon';
import { HeaderNotifications } from './HeaderNotifications';
import { MovementFacetHeaderActions } from './header/MovementFacetHeaderActions';
import { ViagensHeaderActions } from '../../frentes/viagens/components/ViagensHeaderActions';
import { ZeroBudgetHeaderActions } from '../../frentes/dinheiro/components/ZeroBudgetHeaderActions';
import { CofrinhosHeaderActions } from '../../frentes/dinheiro/components/cofrinhos/CofrinhosHeaderActions';
import { DebtsHeaderActions } from '../../frentes/dinheiro/components/debts/DebtsHeaderActions';
import { WalletHeaderActions } from '../../frentes/dinheiro/components/WalletHeaderActions';
import { EstudosHeaderActions } from '../../frentes/estudos/components/EstudosHeaderActions';
import { TarefasHeaderActions } from '../../frentes/tarefas/components/TarefasHeaderActions';

export function LegacyAppHeader() {
    const { pathname } = useLocation();
    const pageId = legacyPageIdFromPath(pathname) ?? 'dashboard';
    const meta = LEGACY_PAGE_HEADERS[pageId];
    const tarefasMeta = pageId === 'tarefas' ? tarefasHeaderMeta(pathname) : null;
    const tarefasAgendaHome = pathname === '/tarefas' || pathname === '/tarefas/';
    const viagensAtlas = pathname === '/viagens' || pathname === '/viagens/';
    const shellVeil = useFinanceShellVeil(pageId) || useViagensShellVeil(pageId);

    return (
        <>
            <button id="menu-toggle-btn" className="menu-toggle-btn" type="button">
                <i className="fas fa-bars"></i>
            </button>
            <header className={`app-header ${meta.headerClass ?? ''}`}>
                <div className="header-left">
                    {shellVeil ? (
                        <AppHeaderTitleSkeleton />
                    ) : (
                        <div className="header-page-heading header-page-heading--emoji-swap" id="header-page-heading" aria-live="polite">
                            <span className="header-page-emoji" id="current-page-emoji" aria-hidden="true">
                                {tarefasMeta?.materialIcon || meta.materialIcon ? (
                                    <MaterialIcon
                                        name={tarefasMeta?.materialIcon ?? meta.materialIcon!}
                                        variant="app"
                                    />
                                ) : (
                                    <i className={`fas ${meta.icon}`} aria-hidden="true"></i>
                                )}
                            </span>
                            <span className="header-page-title" id="current-page-title">
                                {tarefasMeta?.title ?? meta.title}
                            </span>
                        </div>
                    )}
                </div>
                <div className="header-right">
                    {shellVeil ? (
                        <HeaderRightSkeleton pageId={pageId} viagensAtlas={viagensAtlas} />
                    ) : (
                        <>
                            <DashboardHeaderActions hidden={pageId !== 'dashboard'} />
                            <MovementFacetHeaderActions
                                hidden={pageId !== 'gains'}
                                id="gains-header-actions"
                                ariaLabel="Ações de entradas"
                                paidLabel="Recebido"
                                unpaidLabel="Pendente"
                                tone="gains"
                                showQuickStatus={false}
                            />
                            <MovementFacetHeaderActions
                                hidden={pageId !== 'expenses'}
                                id="expenses-header-actions"
                                ariaLabel="Ações de saídas"
                                paidLabel="Pago"
                                unpaidLabel="Pendente"
                                tone="expenses"
                                showQuickStatus={false}
                            />
                            <ViagensHeaderActions hidden={pageId !== 'viagens' || !viagensAtlas} />
                            <ZeroBudgetHeaderActions hidden={pageId !== 'zero-budget'} />
                            <WalletHeaderActions hidden={pageId !== 'wallet'} />
                            <CofrinhosHeaderActions hidden={pageId !== 'cofrinhos'} />
                            <DebtsHeaderActions hidden={pageId !== 'debts'} />
                            <EstudosHeaderActions hidden={pageId !== 'estudos'} />
                            <TarefasHeaderActions hidden={pageId !== 'tarefas' || tarefasAgendaHome} />
                        </>
                    )}
                    {shellVeil ? (
                        <HeaderNotificationsSkeleton />
                    ) : pageId === 'tarefas' ? null : (
                        <HeaderNotifications />
                    )}
                </div>
            </header>
        </>
    );
}