import { newId } from '../../shared/ids';
import { AttributeDefinition, Category, type CategoryRecord } from './category.model';

/**
 * Seed for the six mandated categories and their typed attribute
 * definitions (FR-CAT-01/02, docs/domain.md §6). Runs at boot and in tests.
 *
 * Idempotent and non-destructive: `$setOnInsert` only fills gaps, so admin
 * edits made through the API survive restarts (FR-ADMIN-02).
 */
export interface SeedAttribute {
  key: string;
  label: string;
  data_type: 'text' | 'number' | 'boolean' | 'enum';
  unit?: string;
  is_required: boolean;
  is_filterable: boolean;
  enum_values?: string[];
}

export interface SeedCategory {
  slug: string;
  name: string;
  sort_order: number;
  attributes: SeedAttribute[];
}

/** Footwear sizes are literal enum values — `32..42` expanded (domain §6). */
const FOOTWEAR_SIZES = ['32', '33', '34', '35', '36', '37', '38', '39', '40', '41', '42'];

export const SEED_CATEGORIES: SeedCategory[] = [
  {
    slug: 'electronics',
    name: 'Electronics',
    sort_order: 1,
    attributes: [
      {
        key: 'brand',
        label: 'Brand',
        data_type: 'text',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'model',
        label: 'Model',
        data_type: 'text',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'warranty_months',
        label: 'Warranty (months)',
        data_type: 'number',
        unit: 'months',
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'connector',
        label: 'Connector',
        data_type: 'enum',
        enum_values: ['usb-c', 'lightning', 'micro-usb', 'other'],
        is_required: false,
        is_filterable: true,
      },
    ],
  },
  {
    slug: 'furniture',
    name: 'Furniture',
    sort_order: 2,
    attributes: [
      {
        key: 'material',
        label: 'Material',
        data_type: 'enum',
        enum_values: ['wood', 'metal', 'fabric', 'leather', 'glass', 'composite'],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'width_cm',
        label: 'Width (cm)',
        data_type: 'number',
        unit: 'cm',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'depth_cm',
        label: 'Depth (cm)',
        data_type: 'number',
        unit: 'cm',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'height_cm',
        label: 'Height (cm)',
        data_type: 'number',
        unit: 'cm',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'assembly_required',
        label: 'Assembly required',
        data_type: 'boolean',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'room',
        label: 'Room',
        data_type: 'enum',
        enum_values: ['living', 'bedroom', 'office', 'dining', 'outdoor'],
        is_required: false,
        is_filterable: true,
      },
    ],
  },
  {
    slug: 'vehicles',
    name: 'Vehicles',
    sort_order: 3,
    attributes: [
      // VIN uniqueness/length is not yet expressible — OQ-32.
      {
        key: 'vin',
        label: 'VIN',
        data_type: 'text',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'year',
        label: 'Year',
        data_type: 'number',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'mileage_km',
        label: 'Mileage (km)',
        data_type: 'number',
        unit: 'km',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'fuel_type',
        label: 'Fuel type',
        data_type: 'enum',
        enum_values: ['petrol', 'diesel', 'electric', 'hybrid', 'other'],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'transmission',
        label: 'Transmission',
        data_type: 'enum',
        enum_values: ['manual', 'automatic'],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'body_type',
        label: 'Body type',
        data_type: 'enum',
        enum_values: ['sedan', 'suv', 'hatchback', 'van', 'truck', 'other'],
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'doors',
        label: 'Doors',
        data_type: 'number',
        is_required: false,
        is_filterable: false,
      },
    ],
  },
  {
    slug: 'books',
    name: 'Books',
    sort_order: 4,
    attributes: [
      // ISBN length (13) not yet expressible — OQ-32.
      {
        key: 'isbn',
        label: 'ISBN',
        data_type: 'text',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'author',
        label: 'Author',
        data_type: 'text',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'publisher',
        label: 'Publisher',
        data_type: 'text',
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'publication_year',
        label: 'Publication year',
        data_type: 'number',
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'language',
        label: 'Language',
        data_type: 'text',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'format',
        label: 'Format',
        data_type: 'enum',
        enum_values: ['paperback', 'hardcover', 'ebook'],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'page_count',
        label: 'Page count',
        data_type: 'number',
        is_required: false,
        is_filterable: false,
      },
    ],
  },
  {
    slug: 'fashion',
    name: 'Fashion',
    sort_order: 5,
    attributes: [
      {
        key: 'size',
        label: 'Size',
        data_type: 'enum',
        enum_values: ['xs', 's', 'm', 'l', 'xl', 'xxl', ...FOOTWEAR_SIZES],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'color',
        label: 'Color',
        data_type: 'text',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'gender',
        label: 'Gender',
        data_type: 'enum',
        enum_values: ['men', 'women', 'unisex', 'kids'],
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'material_composition',
        label: 'Material composition',
        data_type: 'text',
        is_required: false,
        is_filterable: false,
      },
      {
        key: 'season',
        label: 'Season',
        data_type: 'enum',
        enum_values: ['spring', 'summer', 'autumn', 'winter', 'all'],
        is_required: false,
        is_filterable: true,
      },
    ],
  },
  {
    slug: 'home_appliances',
    name: 'Home Appliances',
    sort_order: 6,
    attributes: [
      {
        key: 'brand',
        label: 'Brand',
        data_type: 'text',
        is_required: true,
        is_filterable: true,
      },
      {
        key: 'model',
        label: 'Model',
        data_type: 'text',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'energy_rating',
        label: 'Energy rating',
        data_type: 'enum',
        enum_values: ['a', 'b', 'c', 'd', 'e'],
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'capacity_l',
        label: 'Capacity (liters)',
        data_type: 'number',
        unit: 'liters',
        is_required: false,
        is_filterable: true,
      },
      {
        key: 'installation_required',
        label: 'Installation required',
        data_type: 'boolean',
        is_required: true,
        is_filterable: false,
      },
      {
        key: 'power_watts',
        label: 'Power (W)',
        data_type: 'number',
        unit: 'W',
        is_required: false,
        is_filterable: true,
      },
    ],
  },
];

/** Concurrent boots may race the insert; the unique index makes that benign. */
const ignoreDuplicate = (error: unknown): void => {
  if (
    typeof error !== 'object' ||
    error === null ||
    (error as { code?: unknown }).code !== 11000
  ) {
    throw error;
  }
};

export async function seedCatalog(): Promise<void> {
  for (const seed of SEED_CATEGORIES) {
    let category = await Category.findOne({ slug: seed.slug });
    if (!category) {
      try {
        category = (await Category.create({
          _id: newId(),
          slug: seed.slug,
          name: seed.name,
          sort_order: seed.sort_order,
          status: 'active',
        })) as CategoryRecord;
      } catch (error) {
        ignoreDuplicate(error);
        category = await Category.findOne({ slug: seed.slug });
        if (!category) throw error;
      }
    }

    for (const [index, attribute] of seed.attributes.entries()) {
      const existing = await AttributeDefinition.findOne({
        category_id: category._id,
        key: attribute.key,
      }).select('_id');
      if (existing) continue;
      try {
        await AttributeDefinition.create({
          _id: newId(),
          category_id: category._id,
          key: attribute.key,
          label: attribute.label,
          data_type: attribute.data_type,
          unit: attribute.unit ?? null,
          is_required: attribute.is_required,
          is_filterable: attribute.is_filterable,
          enum_values: attribute.enum_values ?? null,
          sort_order: index,
        });
      } catch (error) {
        ignoreDuplicate(error);
      }
    }
  }
}
