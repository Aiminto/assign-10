import { z } from 'zod';

/** Boundary schemas for seller onboarding (NFR-SEC-04). docs/api.md §3.3. */

export const createProfileSchema = z.object({
  shop_name: z.string().trim().min(2).max(100),
});

export const listQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'suspended']).optional(),
});

export const statusSchema = z.object({
  status: z.enum(['pending', 'approved', 'suspended']),
});
