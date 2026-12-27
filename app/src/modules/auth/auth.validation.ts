import { z } from 'zod';

/** Boundary schemas for auth & identity (NFR-SEC-04). docs/api.md §3.1–3.2. */

export const registerSchema = z.object({
  email: z.string().trim().min(3).max(254).email('Must be a valid email.'),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().min(3).max(254).email('Must be a valid email.'),
  password: z.string().min(1).max(200),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    current_password: z.string().min(1).max(200).optional(),
    new_password: z.string().min(1).max(200).optional(),
  })
  .refine((value) => value.name !== undefined || value.new_password !== undefined, {
    message: 'Provide at least name or new_password.',
  });
