import { Router } from 'express';

import { requireRole } from '../auth/auth.guards';
import { createAdminController } from './admin.controller';

export function adminRoutes(): Router {
  const router = Router();
  const controller = createAdminController();

  router.get('/users', requireRole('admin'), controller.users);
  router.get('/users/:id', requireRole('admin'), controller.user);
  router.patch('/users/:id', requireRole('admin'), controller.patchUser);
  router.get('/admin/audit-logs', requireRole('admin'), controller.auditLogs);

  return router;
}
