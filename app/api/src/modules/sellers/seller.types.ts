import type { SellerStatus } from '../../shared/db';
import type { PageMeta } from '../../shared/pagination';

export interface SellerProfileView {
  id: string;
  user_id: string;
  shop_name: string;
  status: SellerStatus;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ListResult<T> {
  items: T[];
  page: PageMeta;
}
