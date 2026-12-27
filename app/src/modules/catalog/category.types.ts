import type {
  AttributeDefinitionRecord,
  AttributeDataType,
  CategoryRecord,
  CategoryStatus,
} from './category.model';

export interface AttributeDefinitionView {
  id: string;
  key: string;
  label: string;
  data_type: AttributeDataType;
  unit: string | null;
  is_required: boolean;
  is_filterable: boolean;
  enum_values: string[] | null;
  sort_order: number;
}

export interface CategoryView {
  id: string;
  slug: string;
  name: string;
  sort_order: number;
  status: CategoryStatus;
  attributes: AttributeDefinitionView[];
}

export interface RequestCtx {
  requestId: string;
}

export type {
  AttributeDefinitionRecord,
  AttributeDataType,
  CategoryRecord,
  CategoryStatus,
};
