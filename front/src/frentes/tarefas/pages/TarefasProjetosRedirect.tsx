import { Navigate, useParams } from 'react-router-dom';

export function TarefasProjetosRedirect() {
    const { projectId = '' } = useParams();
    const to = projectId ? `/tarefas/projetos?p=${encodeURIComponent(projectId)}` : '/tarefas/projetos';
    return <Navigate to={to} replace />;
}