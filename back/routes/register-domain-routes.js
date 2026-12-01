import { registerExpenseSplitRoutes } from '../expense-splits.js';
import { registerZeroBudgetRoutes } from '../zero-budget.js';
import { registerCofrinhoRoutes } from '../cofrinho-allocation.js';
import { registerHouseholdRoutes } from '../household.js';
import { registerTripsRoutes } from './trips.routes.js';
import { registerMilesRoutes } from './miles.routes.js';
import { registerLifeTasksRoutes } from '../life-tasks.js';
import { registerLifeTaskCategoryRoutes } from '../life-task-categories.js';
import { registerLifeProjectsRoutes } from '../life-projects.js';
import { registerLifeProjectTagRoutes } from '../life-project-tags.js';
import { registerGoogleCalendarRoutes } from '../google-calendar/routes.js';

/** Módulos de rota já extraídos; o restante permanece em index até migração por domínio. */
export function registerDomainRoutes(app, { requireAuth }) {
    registerExpenseSplitRoutes(app, { requireAuth });
    registerZeroBudgetRoutes(app, requireAuth);
    registerCofrinhoRoutes(app, requireAuth);
    registerHouseholdRoutes(app, { requireAuth });
    registerTripsRoutes(app, { requireAuth });
    registerMilesRoutes(app, { requireAuth });
    registerLifeTasksRoutes(app, requireAuth);
    registerLifeTaskCategoryRoutes(app, requireAuth);
    registerLifeProjectsRoutes(app, requireAuth);
    registerLifeProjectTagRoutes(app, requireAuth);
    registerGoogleCalendarRoutes(app, requireAuth);
}