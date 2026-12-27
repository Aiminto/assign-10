import { Router } from 'express';

import { requireAuth, requireRole } from '../auth/auth.guards';
import { createSellerController } from './seller.controller';

export function sellerRoutes(): Router {
  const router = Router();
  const controller = createSellerController();

  // Seller applies for marketplace presence (story S1) — pending until approved.
  router.post('/seller/profile', requireAuth, controller.create);
  router.get('/seller/profile', requireAuth, controller.own);

  // Public seller page: approved sellers only.
  router.get('/sellers/:id', controller.publicView);

  // Admin approval queue and transitions (FR-SELL-03, FR-ADMIN-02).
  router.get('/sellers', requireRole('admin'), controller.queue);
  router.patch('/sellers/:id', requireRole('admin'), controller.transition);

  return router;
}
