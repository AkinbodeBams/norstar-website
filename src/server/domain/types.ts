export type EntityType = "category" | "grade" | "product" | "colour";
export type AnyEntityRow = CategoryRow | GradeRow | ProductRow | ColourRow;
export type Status = "active" | "inactive";
export type StatusFilter = "active" | "all" | "inactive";

export interface BaseRow {
  id: string;
  code: string;
  name: string;
  sort_order: number;
  status: Status;
  created_at: Date;
  updated_at: Date;
  version: number;
  aliases: string[];
  effective: boolean;
}

export interface CategoryRow extends BaseRow {
  description: string;
  parent_id: string | null;
  parent_code: string | null;
}

export interface GradeRow extends BaseRow {
  category_id: string;
  category_code: string;
  category_name: string;
}

export interface ProductRow extends BaseRow {
  category_id: string;
  category_code: string;
  category_name: string;
  grade_id: string | null;
  grade_code: string | null;
  grade_name: string | null;
  name_override: string | null;
  description: string;
  size_inches: number | null;
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  default_colour_hex: string | null;
  tone_hex: string | null;
  model_key: string;
  image_path: string;
  image_alt: string;
}

export interface ColourRow extends BaseRow {
  hex: string;
}

export interface ChangeRow {
  revision: number;
  entity_type: EntityType;
  entity_code: string;
  action: "created" | "updated";
  before: unknown;
  after: unknown;
  created_at: Date;
}

export interface AdminChangeRow extends ChangeRow {
  actor: string;
}

export interface CatalogueSnapshot {
  revision: number;
  categories: CategoryRow[];
  grades: GradeRow[];
  products: ProductRow[];
  colours: ColourRow[];
}
