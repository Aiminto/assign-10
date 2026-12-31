import type { Request, Response } from 'express';

import { parseWith, pathParam } from '../../http/validation';
import { parsePagination } from '../../shared/pagination';
import { actorOf } from '../auth/auth.guards';
import * as service from './admin.service';
import {
  auditQuerySchema,
  listUsersQuerySchema,
  patchUserSchema,
} from './admin.validation';

/** Thin HTTP handlers for the admin workspace (FR-ADMIN-01..03). */
export function createAdminController() {
  return {
    async users(req: Request, res: Response): Promise<void> {
      const filter = parseWith(listUsersQuerySchema, req.query, 'query');
      const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
      const result = await service.listUsers({ ...filter, limit, offset });
      res.json({ data: result.items, page: result.page });
    },

    async user(req: Request, res: Response): Promise<void> {
      res.json({ data: await service.getUser(pathParam(req, 'id')) });
    },

    async patchUser(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const patch = parseWith(patchUserSchema, req.body);
      const user = await service.updateUser(pathParam(req, 'id'), patch, actor, {
        requestId: req.id,
      });
      res.json({ data: user });
    },

    async auditLogs(req: Request, res: Response): Promise<void> {
      const filter = parseWith(auditQuerySchema, req.query, 'query');
      const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
      const result = await service.listAuditLogs({
        actorUserId: filter.actor,
        action: filter.action,
        targetType: filter.target_type,
        limit,
        offset,
      });
      res.json({ data: result.items, page: result.page });
    },
  };
}
