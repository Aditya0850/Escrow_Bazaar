import { createRouter, createRootRoute, createRoute } from '@tanstack/react-router';
import { Layout } from './components/Layout';
import PigeonHome from './components/pigeon/index';
import MarketplacePage from './components/pigeon/MarketplacePage';
import EscrowPage from './components/pigeon/EscrowPage';
import VerificationPage from './components/pigeon/VerificationPage';
import LoginPage from './components/pigeon/LoginPage';
import SecurityPage from './components/pigeon/SecurityPage';
import BuyerLoginPage from './components/buyer/BuyerLoginPage';
import BuyerMarketplacePage from './components/buyer/BuyerMarketplacePage';
import BuyerDashboardPage from './components/buyer/BuyerDashboardPage';
import { DealPage } from './pages/DealPage';
import { SettingsPage } from './pages/SettingsPage';
import { NotificationsPage } from './pages/NotificationsPage';

const rootRoute = createRootRoute({
  component: Layout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: PigeonHome,
});

// Seller / Escrow Login routes
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
});

const escrowLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/escrow/login',
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register',
  component: LoginPage,
});

// Seller / Escrow Dashboard & Studio routes
const escrowRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/escrow',
  component: EscrowPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: EscrowPage,
});

const marketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/marketplace',
  component: MarketplacePage,
});

const sellerMarketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/seller/marketplace',
  component: MarketplacePage,
});

const verificationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verification',
  component: VerificationPage,
});

const securityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/security',
  component: SecurityPage,
});

const dealCreateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/deal/new',
  component: EscrowPage,
});

// Buyer / Client Portal routes (Scrawl flight-themed template)
const clientRootRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/client',
  component: BuyerDashboardPage,
});

const clientLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/client/login',
  component: BuyerLoginPage,
});

const clientDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/client/dashboard',
  component: BuyerDashboardPage,
});

const clientMarketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/client/marketplace',
  component: BuyerMarketplacePage,
});

const buyerRootRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/buyer',
  component: BuyerDashboardPage,
});

const buyerLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/buyer/login',
  component: BuyerLoginPage,
});

const buyerDashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/buyer/dashboard',
  component: BuyerDashboardPage,
});

const buyerMarketplaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/buyer/marketplace',
  component: BuyerMarketplacePage,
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
  escrowLoginRoute,
  registerRoute,
  escrowRoute,
  dashboardRoute,
  marketplaceRoute,
  sellerMarketplaceRoute,
  verificationRoute,
  securityRoute,
  dealCreateRoute,
  clientRootRoute,
  clientLoginRoute,
  clientDashboardRoute,
  clientMarketplaceRoute,
  buyerRootRoute,
  buyerLoginRoute,
  buyerDashboardRoute,
  buyerMarketplaceRoute,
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
