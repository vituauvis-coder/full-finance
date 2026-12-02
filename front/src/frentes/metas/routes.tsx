import { Route } from 'react-router-dom';
import { MetaFichaPage } from './pages/MetaFichaPage';
import { MetasHomePage } from './pages/MetasHomePage';

export const metasRoutes = (
    <Route path="metas">
        <Route index element={<MetasHomePage />} />
        <Route path=":goalId" element={<MetaFichaPage />} />
    </Route>
);