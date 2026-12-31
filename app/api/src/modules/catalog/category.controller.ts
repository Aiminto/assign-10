import type { Request, Response } from 'express';

import { parseWith, pathParam } from '../../http/validation';
import { httpErrors } from '../../shared/errors';
import { actorOf } from '../auth/auth.guards';
import * as service from './category.service';
import {
  createAttributeSchema,
  createCategorySchema,
  updateAttributeSchema,
  updateCategorySchema,
} from './category.validation';

const ctxOf = (req: Request): { requestId: string } => ({ requestId: req.id });

/** Thin HTTP handlers for categories & attribute definitions (FR-CAT-01/02). */
export function createCategoryController() {
  return {
    async list(_req: Request, res: Response): Promise<void> {
      res.json({ data: await service.listCategories() });
    },

    async bySlug(req: Request, res: Response): Promise<void> {
      const view = await service.getCategoryBySlug(pathParam(req, 'slug'));
      if (!view) throw httpErrors.notFound('Category');
      res.json({ data: view });
    },

    async create(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(createCategorySchema, req.body);
      const view = await service.adminCreateCategory(input, actor.userId, ctxOf(req));
      res.status(201).json({ data: view });
    },

    async update(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const patch = parseWith(updateCategorySchema, req.body);
      const view = await service.adminUpdateCategory(
        pathParam(req, 'id'),
        patch,
        actor.userId,
        ctxOf(req),
      );
      res.json({ data: view });
    },

    async addAttribute(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(createAttributeSchema, req.body);
      const view = await service.adminCreateAttribute(
        pathParam(req, 'id'),
        input,
        actor.userId,
        ctxOf(req),
      );
      res.status(201).json({ data: view });
    },

    async updateAttribute(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const patch = parseWith(updateAttributeSchema, req.body);
      const view = await service.adminUpdateAttribute(
        pathParam(req, 'id'),
        patch,
        actor.userId,
        ctxOf(req),
      );
      res.json({ data: view });
    },
  };
}
