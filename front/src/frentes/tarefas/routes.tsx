import { Navigate, Outlet, Route } from 'react-router-dom';
import { GoogleCalendarProvider } from './context/GoogleCalendarProvider';
import { TarefasAgendaPage } from './pages/TarefasAgendaPage';
import { TarefasHomePage } from './pages/TarefasHomePage';
import { TarefasProjetosPage } from './pages/TarefasProjetosPage';
import { TarefasProjetosRedirect } from './pages/TarefasProjetosRedirect';

function TarefasModuleLayout() {
    return (
        <GoogleCalendarProvider>
            <Outlet />
        </GoogleCalendarProvider>
    );
}

export const tarefasRoutes = (
    <Route path="tarefas" element={<TarefasModuleLayout />}>
        <Route index element={<TarefasAgendaPage />} />
        <Route path="suas" element={<TarefasHomePage />} />
        <Route path="projetos" element={<TarefasProjetosPage />} />
        <Route path="projetos/:projectId" element={<TarefasProjetosRedirect />} />
        <Route path="quadro" element={<Navigate to="/tarefas/suas" replace />} />
    </Route>
);