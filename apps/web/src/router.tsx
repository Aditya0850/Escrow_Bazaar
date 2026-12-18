import { createRouter, createRootRoute, createRoute, Outlet, Link } from '@tanstack/react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { DealPage } from './pages/DealPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { DealCreatePage } from './pages/DealCreatePage';
import { SettingsPage } from './pages/SettingsPage';
import { NotificationsPage } from './pages/NotificationsPage';

const rootRoute = createRootRoute({
  component: Layout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register',
  component: RegisterPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: DashboardPage,
});

const marketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/marketplace',
  component: MarketplacePage,
  validateSearch: (search) => ({
    query: search?.query ?? undefined,
    category: search?.category ?? undefined,
    type: search?.type ?? undefined,
    minPrice: search?.minPrice ? Number(search.minPrice) : undefined,
    maxPrice: search?.maxPrice ? Number(search.maxPrice) : undefined,
    sortBy: search?.sortBy ?? undefined,
  }),
});

const dealCreateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/deal/new',
  component: DealCreatePage,
});

const dealRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/deal/$dealId',
  component: DealPage,
  validateSearch: (search) => ({
    token: search?.token ?? undefined,
  }),
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notifications',
  component: NotificationsPage,
  validateSearch: (search) => ({
    page: search?.page ? Number(search.page) : 1,
    unread: search?.unread === 'true',
  }),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  registerRoute,
  dashboardRoute,
  marketplaceRoute,
  dealCreateRoute,
  dealRoute,
  settingsRoute,
  notificationsRoute,
]);

export const router = createRouter({ routeTree });
export type Router = typeof router;

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}