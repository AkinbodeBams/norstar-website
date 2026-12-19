import type {
  AdminChangeRow, CategoryRow, ChangeRow, ColourRow, GradeRow, ProductRow,
} from "../domain/types";

export interface RefDto { code: string; name: string }

export interface CategoryDto {
  code: string;
  name: string;
  description: string;
  parentCode: string | null;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
  version: number;
  aliases: string[];
  canonicalCode?: string;
}

export interface GradeDto {
  code: string;
  name: string;
  category: RefDto;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
  version: number;
  aliases: string[];
  canonicalCode?: string;
}

export interface ProductDto {
  code: string;
  name: string;
  description: string;
  sizeInches: number | null;
  category: RefDto;
  grade: RefDto | null;
  dimensionsMm: { length: number | null; width: number | null; height: number | null } | null;
  defaultColourHex: string | null;
  toneHex: string | null;
  modelKey: string;
  imagePath: string;
  imageAlt: string;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
  version: number;
  aliases: string[];
  canonicalCode?: string;
}

export interface ColourDto {
  code: string;
  name: string;
  hex: string;
  sortOrder: number;
  status: "active" | "inactive";
  effectiveStatus: "active" | "inactive";
  version: number;
  aliases: string[];
  canonicalCode?: string;
}

export interface ChangeDto {
  revision: number;
  entityType: string;
  entityCode: string;
  action: string;
  before: unknown;
  after: unknown;
  createdAt: string;
}

export interface AdminChangeDto extends ChangeDto {
  actor: string;
}

export type EntityDto = CategoryDto | GradeDto | ProductDto | ColourDto;

export function toCategoryDto(row: CategoryRow, canonicalCode?: string): CategoryDto {
  const dto: CategoryDto = {
    code: row.code,
    name: row.name,
    description: row.description,
    parentCode: row.parent_code,
    sortOrder: row.sort_order,
    status: row.status,
    effectiveStatus: row.effective ? "active" : "inactive",
    version: row.version,
    aliases: row.aliases,
  };
  if (canonicalCode) dto.canonicalCode = canonicalCode;
  return dto;
}

export function toGradeDto(row: GradeRow, canonicalCode?: string): GradeDto {
  const dto: GradeDto = {
    code: row.code,
    name: row.name,
    category: { code: row.category_code, name: row.category_name },
    sortOrder: row.sort_order,
    status: row.status,
    effectiveStatus: row.effective ? "active" : "inactive",
    version: row.version,
    aliases: row.aliases,
  };
  if (canonicalCode) dto.canonicalCode = canonicalCode;
  return dto;
}

export function toProductDto(row: ProductRow, canonicalCode?: string): ProductDto {
  const dto: ProductDto = {
    code: row.code,
    name: displayName(row),
    description: row.description,
    sizeInches: row.size_inches,
    category: { code: row.category_code, name: row.category_name },
    grade: row.grade_code && row.grade_name ? { code: row.grade_code, name: row.grade_name } : null,
    dimensionsMm: row.length_mm === null && row.width_mm === null && row.height_mm === null
      ? null
      : { length: row.length_mm, width: row.width_mm, height: row.height_mm },
    defaultColourHex: row.default_colour_hex,
    toneHex: row.tone_hex,
    modelKey: row.model_key,
    imagePath: row.image_path,
    imageAlt: row.image_alt,
    sortOrder: row.sort_order,
    status: row.status,
    effectiveStatus: row.effective ? "active" : "inactive",
    version: row.version,
    aliases: row.aliases,
  };
  if (canonicalCode) dto.canonicalCode = canonicalCode;
  return dto;
}

export function toColourDto(row: ColourRow, canonicalCode?: string): ColourDto {
  const dto: ColourDto = {
    code: row.code,
    name: row.name,
    hex: row.hex,
    sortOrder: row.sort_order,
    status: row.status,
    effectiveStatus: row.effective ? "active" : "inactive",
    version: row.version,
    aliases: row.aliases,
  };
  if (canonicalCode) dto.canonicalCode = canonicalCode;
  return dto;
}

/** Public change feed: field changes only, never the actor. */
export function toChangeDto(row: ChangeRow): ChangeDto {
  return {
    revision: Number(row.revision),
    entityType: row.entity_type,
    entityCode: row.entity_code,
    action: row.action,
    before: row.before,
    after: row.after,
    createdAt: iso(row.created_at),
  };
}

/** Admin history: includes who made the change. */
export function toAdminChangeDto(row: AdminChangeRow): AdminChangeDto {
  return { ...toChangeDto(row), actor: row.actor };
}

/** Display rule: name_override, otherwise `{grade name} Block`. */
export function displayName(row: ProductRow): string {
  if (row.name_override) return row.name_override;
  if (row.grade_name) return `${row.grade_name} Block`;
  return row.name;
}

function iso(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}
