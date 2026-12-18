/**
 * Root tRPC Router
 * Combines all module routers
 */

import { router } from './middleware';
import { authRouter } from '../../modules/auth/router';
import { userRouter } from '../../modules/users/router';
import { dealsRouter } from '../../modules/deals/router';
import { paymentsRouter } from '../../modules/payments/router';
import { marketplaceRouter } from '../../modules/marketplace/router';
import { disputesRouter } from '../../modules/disputes/router';
import { adminRouter } from '../../modules/admin/router';
import { notificationsRouter } from '../../modules/notifications/router';

// ============================================================================
// Root Router
// ============================================================================

export const appRouter = router({
  auth: authRouter,
  user: userRouter,
  deals: dealsRouter,
  payments: paymentsRouter,
  marketplace: marketplaceRouter,
  disputes: disputesRouter,
  admin: adminRouter,
  notifications: notificationsRouter,
});

// ============================================================================
// Type Exports
// ============================================================================

export type AppRouter = typeof appRouter;