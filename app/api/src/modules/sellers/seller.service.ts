import { recordAudit } from '../../shared/audit';
import type { SellerStatus } from '../../shared/db';
import { httpErrors } from '../../shared/errors';
import { pageMeta } from '../../shared/pagination';
import { SellerProfile, type SellerProfileRecord } from './seller.model';
import type { ListResult, SellerProfileView } from './seller.types';

export interface RequestCtx {
  requestId: string;
}

/** docs/domain.md §4.2 — no self-transitions, everything else admin-driven. */
const ALLOWED_TRANSITIONS: Record<SellerStatus, SellerStatus[]> = {
  pending: ['approved', 'suspended'],
  approved: ['suspended', 'pending'],
  suspended: ['approved', 'pending'],
};

const toView = (record: SellerProfileRecord): SellerProfileView => ({
  id: record._id,
  user_id: record.user_id,
  shop_name: record.shop_name,
  status: record.status,
  approved_at: record.approved_at ? record.approved_at.toISOString() : null,
  created_at: record.created_at.toISOString(),
  updated_at: record.updated_at.toISOString(),
});

export async function createProfile(
  actorUserId: string,
  shopName: string,
  ctx: RequestCtx,
): Promise<SellerProfileView> {
  const existing = await SellerProfile.findOne({ user_id: actorUserId }).select('_id');
  if (existing) {
    throw httpErrors.stateConflict('A seller profile already exists for this account.');
  }

  let record: SellerProfileRecord;
  try {
    record = (await SellerProfile.create({
      user_id: actorUserId,
      shop_name: shopName.trim(),
      status: 'pending',
    })) as SellerProfileRecord;
  } catch (error) {
    // Concurrent applications hit the unique user_id index.
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: unknown }).code === 11000
    ) {
      throw httpErrors.stateConflict('A seller profile already exists for this account.');
    }
    throw error;
  }

  await recordAudit({
    actorUserId,
    action: 'seller_profile.created',
    targetType: 'seller_profile',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { shop_name: record.shop_name },
  });
  return toView(record);
}

export async function getOwnProfile(
  actorUserId: string,
): Promise<SellerProfileView | null> {
  const record = await SellerProfile.findOne({ user_id: actorUserId });
  return record ? toView(record) : null;
}

/** Public view: only approved sellers are visible (FR-PROD-03 analogue). */
export async function getPublicProfile(sellerId: string): Promise<{
  id: string;
  shop_name: string;
  created_at: string;
} | null> {
  const record = await SellerProfile.findById(sellerId);
  if (!record || record.status !== 'approved') return null;
  return {
    id: record._id,
    shop_name: record.shop_name,
    created_at: record.created_at.toISOString(),
  };
}

/**
 * Public interface for other modules (auth identity resolution) — the only
 * seller-state accessor outside this module (architecture §2 dependency rule).
 * Returns the profile id (products reference it) and its status.
 */
export async function getSellerProfileRefForUser(
  userId: string,
): Promise<{ id: string; status: SellerStatus } | null> {
  const record = await SellerProfile.findOne({ user_id: userId }).select('status');
  return record ? { id: record._id, status: record.status } : null;
}

/**
 * Public interface for catalog visibility (OQ-16): profile ids whose
 * products must be hidden from public reads — everything not `approved`.
 * Bounded in practice (pending sellers own no products; suspended are rare).
 */
export async function getHiddenSellerProfileIds(): Promise<string[]> {
  return SellerProfile.distinct('_id', { status: { $ne: 'approved' } });
}

export async function adminList(params: {
  status?: SellerStatus;
  limit: number;
  offset: number;
}): Promise<ListResult<SellerProfileView>> {
  const filter = params.status ? { status: params.status } : {};
  const [records, total] = await Promise.all([
    SellerProfile.find(filter)
      .sort({ created_at: -1 })
      .skip(params.offset)
      .limit(params.limit),
    SellerProfile.countDocuments(filter),
  ]);
  return {
    items: records.map(toView),
    page: pageMeta(params.limit, params.offset, total),
  };
}

export async function adminUpdateStatus(
  sellerId: string,
  nextStatus: SellerStatus,
  actorUserId: string,
  ctx: RequestCtx,
): Promise<SellerProfileView> {
  const record = await SellerProfile.findById(sellerId);
  if (!record) throw httpErrors.notFound('Seller profile');

  const from: SellerStatus = record.status;
  if (from === nextStatus || !ALLOWED_TRANSITIONS[from].includes(nextStatus)) {
    throw httpErrors.illegalTransition(from, nextStatus);
  }

  record.status = nextStatus;
  if (nextStatus === 'approved') {
    record.approved_by = actorUserId;
    record.approved_at = new Date();
  }
  await record.save();

  await recordAudit({
    actorUserId,
    action: `seller_profile.${nextStatus}`,
    targetType: 'seller_profile',
    targetId: sellerId,
    requestId: ctx.requestId,
    payload: { from, to: nextStatus },
  });
  return toView(record);
}
