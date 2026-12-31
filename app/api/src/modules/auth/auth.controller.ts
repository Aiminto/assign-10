import type { Request, Response } from 'express';

import { CSRF_COOKIE, SESSION_COOKIE } from '../../http/csrf';
import { parseWith } from '../../http/validation';
import { validation } from '../../shared/errors';
import { newToken } from '../../shared/ids';
import { actorOf } from './auth.guards';
import * as service from './auth.service';
import type { AuthDeps } from './auth.service';
import { loginSchema, registerSchema, updateMeSchema } from './auth.validation';
import type { SessionCredentials } from './auth.types';

const ctxOf = (req: Request): { requestId: string } => ({ requestId: req.id });

/**
 * Thin HTTP handlers (AGENTS.md: controllers stay thin — parsing, cookie
 * handling and response shaping only; business rules live in the service).
 */
export function createAuthController(deps: AuthDeps) {
  const { config } = deps;

  const sessionCookie = (session: SessionCredentials) => ({
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax' as const,
    path: '/',
    expires: session.expiresAt,
  });

  return {
    csrf(req: Request, res: Response): void {
      const token = newToken();
      res.cookie(CSRF_COOKIE, token, {
        httpOnly: false,
        secure: config.cookieSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      res.json({ csrf_token: token });
    },

    async register(req: Request, res: Response): Promise<void> {
      const input = parseWith(registerSchema, req.body);
      const result = await service.registerUser(deps, input, ctxOf(req));
      res.cookie(SESSION_COOKIE, result.session.token, sessionCookie(result.session));
      res.status(201).json({ data: result.user });
    },

    async login(req: Request, res: Response): Promise<void> {
      const input = parseWith(loginSchema, req.body);
      const result = await service.loginUser(deps, input, ctxOf(req));
      res.cookie(SESSION_COOKIE, result.session.token, sessionCookie(result.session));
      res.status(200).json({ data: result.user });
    },

    async logout(req: Request, res: Response): Promise<void> {
      await service.logout(actorOf(req), ctxOf(req));
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      res.status(204).end();
    },

    async me(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const user = await service.getProfile(actor);
      res.json({ data: { ...user, seller_status: actor.sellerStatus } });
    },

    async updateMe(req: Request, res: Response): Promise<void> {
      const actor = actorOf(req);
      const input = parseWith(updateMeSchema, req.body);

      if (input.new_password !== undefined) {
        if (!input.current_password) {
          throw validation([
            {
              field: 'current_password',
              code: 'REQUIRED',
              message: 'current_password is required when changing the password.',
            },
          ]);
        }
        await service.changeOwnPassword(
          actor,
          { currentPassword: input.current_password, newPassword: input.new_password },
          ctxOf(req),
        );
      }
      if (input.name !== undefined) {
        await service.updateName(actor, input.name, ctxOf(req));
      }
      const user = await service.getProfile(actor);
      res.json({ data: { ...user, seller_status: actor.sellerStatus } });
    },
  };
}
