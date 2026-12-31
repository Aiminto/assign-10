import type { Request, Response } from 'express';

import { parsePagination } from '../../shared/pagination';
import { parseWith, pathParam } from '../../http/validation';
import { httpErrors } from '../../shared/errors';
import { actorOf } from '../auth/auth.guards';
import * as service from './product.service';
import {
  LIST_QUERY_KEYS,
  SORT_OPTIONS,
  createProductSchema,
  listProductsQuerySchema,
  rejectProductSchema,
  updateProductSchema,
} from './product.validation';

const ctxOf = (req: Request): { requestId: string } => ({ requestId: req.id });

/** Thin HTTP handlers for products (FR-CAT-*, FR-PROD-*). */
export function createProductController() {
  return {
    async list(req: Request, res: Response): Promise<void> {
      // api.md §1.2: unknown filter keys → 400 UNKNOWN_FILTER (before zod).
      for (const key of Object.keys(req.query)) {
        if (!LIST_QUERY_KEYS.has(key)) throw httpErrors.unknownFilter(key);
      }
      // api.md §1.2: invalid sort → 400 INVALID_SORT (before zod).
      const rawSort = req.query.sort;
      if (
        (typeof rawSort === 'string' || Array.isArray(rawSort)) &&
        !(
          typeof rawSort === 'string' &&
          (SORT_OPTIONS as readonly string[]).includes(rawSort)
        )
      ) {
        throw httpErrors.invalidSort();
      }
      const filter = parseWith(listProductsQuerySchema, req.query, 'query');
      const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
      const result = await service.listProducts({ ...filter, limit, offset }, req.actor);
      res.json({ data: result.items, page: result.page });
    },

    async detail(req: Request, res: Response): Promise<void> {
      res.json({ data: await service.getProductDetail(pathParam(req, 'id'), req.actor) });
    },

    async create(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(createProductSchema, req.body);
      const product = await service.createProduct(actor, input, ctxOf(req));
      res.status(201).json({ data: product });
    },

    async update(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const patch = parseWith(updateProductSchema, req.body);
      const product = await service.updateProduct(
        pathParam(req, 'id'),
        actor,
        patch,
        ctxOf(req),
      );
      res.json({ data: product });
    },

    async submit(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      res.json({
        data: await service.submitProduct(pathParam(req, 'id'), actor, ctxOf(req)),
      });
    },

    async approve(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      res.json({
        data: await service.approveProduct(pathParam(req, 'id'), actor, ctxOf(req)),
      });
    },

    async reject(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(rejectProductSchema, req.body);
      const product = await service.rejectProduct(
        pathParam(req, 'id'),
        actor,
        input.reason,
        ctxOf(req),
      );
      res.json({ data: product });
    },

    async deactivate(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      res.json({
        data: await service.deactivateProduct(pathParam(req, 'id'), actor, ctxOf(req)),
      });
    },

    async archive(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      res.json({
        data: await service.archiveProduct(pathParam(req, 'id'), actor, ctxOf(req)),
      });
    },

    async restore(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      res.json({
        data: await service.restoreProduct(pathParam(req, 'id'), actor, ctxOf(req)),
      });
    },

    async remove(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      await service.softDeleteProduct(pathParam(req, 'id'), actor, ctxOf(req));
      res.status(204).end();
    },
  };
}
