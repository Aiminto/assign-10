import { Router } from 'express';

import { requireRole } from '../auth/auth.guards';
import { createCategoryController } from './category.controller';

/** docs/api.md §3.4 — reads are public, mutations are admin-only. */
export function categoryRoutes(): Router {
  const router = Router();
  const controller = createCategoryController();

  router.get('/categories', controller.list);
  router.get('/categories/:slug', controller.bySlug);

  router.post('/categories', requireRole('admin'), controller.create);
  router.patch('/categories/:id', requireRole('admin'), controller.update);
  router.post(
    '/categories/:id/attributes',
    requireRole('admin'),
    controller.addAttribute,
  );
  router.patch('/attributes/:id', requireRole('admin'), controller.updateAttribute);

  return router;
}
