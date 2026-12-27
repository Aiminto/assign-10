import { Router } from 'express';

import { requireApprovedSeller, requireAuth, requireRole } from '../auth/auth.guards';
import { createProductController } from './product.controller';

/**
 * docs/api.md §3.5. Reads are public (visibility lives in the service);
 * creation/edits need an approved seller; moderation endpoints are
 * admin-only; lifecycle delist/archive stay with the owner (or admin).
 */
export function productRoutes(): Router {
  const router = Router();
  const controller = createProductController();

  router.get('/products', controller.list);
  router.get('/products/:id', controller.detail);

  router.post('/products', requireApprovedSeller(), controller.create);
  router.patch('/products/:id', requireAuth, controller.update);
  router.post('/products/:id/submit', requireApprovedSeller(), controller.submit);

  router.post('/products/:id/deactivate', requireAuth, controller.deactivate);
  router.post('/products/:id/archive', requireAuth, controller.archive);

  router.post('/products/:id/approve', requireRole('admin'), controller.approve);
  router.post('/products/:id/reject', requireRole('admin'), controller.reject);
  router.post('/products/:id/restore', requireRole('admin'), controller.restore);
  router.delete('/products/:id', requireRole('admin'), controller.remove);

  return router;
}
