/**
 * Catalog module public interface (architecture §2): other modules import
 * from here only — never from a file inside `catalog/`.
 */
export { categoryRoutes } from './category.routes';
export { productRoutes } from './product.routes';
export { seedCatalog, SEED_CATEGORIES } from './category.seed';
export { PRODUCT_TRANSITIONS, isLegalTransition } from './product.model';
export type { ProductStatus, ProductCondition } from './product.model';
export type {
  ProductAttributeValue,
  ProductDetail,
  ProductSummary,
} from './product.types';
