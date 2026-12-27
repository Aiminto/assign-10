import { z } from 'zod';

/** Boundary schemas for the admin workspace (NFR-SEC-04). docs/api.md §3.9. */

export const listUsersQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  role: z.enum(['customer', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export const patchUserSchema = z
  .object({
    role: z.enum(['customer', 'admin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    new_password: z.string().min(1).max(200).optional(),
  })
  .refine(
    (value) =>
      value.role !== undefined ||
      value.status !== undefined ||
      value.new_password !== undefined,
    { message: 'Provide role, status or new_password.' },
  );

export const auditQuerySchema = z.object({
  actor: z.string().trim().min(1).max(100).optional(),
  action: z.string().trim().min(1).max(100).optional(),
  target_type: z.string().trim().min(1).max(100).optional(),
});
