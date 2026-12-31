import type { Request, Response } from 'express';

import { parseWith, pathParam } from '../../http/validation';
import { httpErrors } from '../../shared/errors';
import { parsePagination } from '../../shared/pagination';
import type { SellerStatus } from '../../shared/db';
import { actorOf } from '../auth/auth.guards';
import * as service from './seller.service';
import { createProfileSchema, listQuerySchema, statusSchema } from './seller.validation';

const ctxOf = (req: Request): { requestId: string } => ({ requestId: req.id });

/** Thin HTTP handlers for seller onboarding (story S1–S3). */
export function createSellerController() {
  return {
    async create(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(createProfileSchema, req.body);
      const profile = await service.createProfile(
        actor.userId,
        input.shop_name,
        ctxOf(req),
      );
      res.status(201).json({ data: profile });
    },

    async own(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const profile = await service.getOwnProfile(actor.userId);
      if (!profile) throw httpErrors.notFound('Seller profile');
      res.json({ data: profile });
    },

    async publicView(req: Request, res: Response): Promise<void> {
      const profile = await service.getPublicProfile(pathParam(req, 'id'));
      if (!profile) throw httpErrors.notFound('Seller');
      res.json({ data: profile });
    },

    async queue(req: Request, res: Response): Promise<void> {
      const filter = parseWith(listQuerySchema, req.query, 'query');
      const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
      const result = await service.adminList({
        status: filter.status as SellerStatus | undefined,
        limit,
        offset,
      });
      res.json({ data: result.items, page: result.page });
    },

    async transition(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(statusSchema, req.body);
      const profile = await service.adminUpdateStatus(
        pathParam(req, 'id'),
        input.status,
        actor.userId,
        ctxOf(req),
      );
      res.json({ data: profile });
    },
  };
}
