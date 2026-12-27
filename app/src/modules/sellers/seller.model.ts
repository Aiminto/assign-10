import { Schema, model, models } from 'mongoose';

import { newId } from '../../shared/ids';
import type { SellerStatus } from '../../shared/db';

export interface SellerProfileRecord {
  _id: string;
  user_id: string;
  shop_name: string;
  status: SellerStatus;
  approved_by: string | null;
  approved_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * Marketplace presence of a seller user (docs/domain.md §2, §4.2).
 * One profile per user — the unique index is the concurrency guard behind
 * the service-level duplicate check.
 */
const sellerProfileSchema = new Schema<SellerProfileRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    user_id: { type: String, required: true, unique: true },
    shop_name: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'suspended'],
      default: 'pending',
    },
    approved_by: { type: String, default: null },
    approved_at: { type: Date, default: null },
  },
  {
    collection: 'seller_profiles',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

sellerProfileSchema.index({ status: 1, created_at: -1 });

export const SellerProfile =
  models.SellerProfile ??
  model<SellerProfileRecord>('SellerProfile', sellerProfileSchema);
