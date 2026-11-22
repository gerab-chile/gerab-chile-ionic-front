/**
 * Ficha del lugar en la tarjeta de ataque (contrato 30). Tipos propios de `src/ui`: la app los llena con lo que trae el
 * backend (`attackCard` de la tablet, la central y el oficial) y con la vista previa de Administración › Inmuebles.
 */
export type PremisesItemKind = 'ACCESS' | 'HAZARD' | 'UTILITY' | 'WATER' | 'NOTE';
export type PremisesItemSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type PremisesUse = 'HOUSING' | 'COMMERCE' | 'INDUSTRY' | 'SCHOOL' | 'HEALTH' | 'PUBLIC_ASSEMBLY' | 'OTHER';
export type ConstructionMaterial = 'CONCRETE' | 'MASONRY' | 'ADOBE' | 'WOOD' | 'STEEL' | 'LIGHTWEIGHT' | 'OTHER';

export type AttackCardItem = Readonly<{ id: string; kind: PremisesItemKind; title: string; detail: string | null; severity: PremisesItemSeverity }>;
export type AttackCardFile = Readonly<{ fileId: string; name: string; contentType: string }>;
export type AttackCardPremises = Readonly<{
  id: string;
  name: string | null;
  address: string;
  use: PremisesUse;
  floors: number | null;
  basements: number | null;
  construction: readonly ConstructionMaterial[];
  items: readonly AttackCardItem[];
  files: readonly AttackCardFile[];
}>;
/** Nota desde terreno (`PENDING` = «Sin revisar»). `author`: el carro o el nombre de quien la dejó. */
export type AttackCardNote = AttackCardItem & Readonly<{ reviewStatus: 'PENDING' | 'APPROVED' | 'DISMISSED'; author: string | null; occurredAt: string }>;
export type AttackCard = Readonly<{
  premises: readonly AttackCardPremises[];
  areaItems: readonly AttackCardItem[];
  fieldNotes: readonly AttackCardNote[];
  /** La foto de una emergencia cerrada: lo que se vio en ese momento. */
  frozenAt: string | null;
}>;

export const PREMISES_ITEM_KIND_TEXT: Record<PremisesItemKind, string> = {
  ACCESS: 'Acceso',
  HAZARD: 'Riesgo',
  UTILITY: 'Corte de servicios',
  WATER: 'Fuente de agua',
  NOTE: 'Otro',
};

export const PREMISES_SEVERITY_TEXT: Record<PremisesItemSeverity, string> = { INFO: 'Información', WARNING: 'Atención', CRITICAL: 'Crítico' };

/** Forma y color por gravedad: el ícono cambia de forma, nunca solo el color. */
export const PREMISES_SEVERITY_ICON: Record<PremisesItemSeverity, Readonly<{ name: string; tone: string }>> = {
  CRITICAL: { name: 'octagon-alert', tone: 'text-accent' },
  WARNING: { name: 'triangle-alert', tone: 'text-warning' },
  INFO: { name: 'info', tone: 'text-muted-foreground' },
};

export const PREMISES_USE_TEXT: Record<PremisesUse, string> = {
  HOUSING: 'Vivienda',
  COMMERCE: 'Comercio',
  INDUSTRY: 'Industria',
  SCHOOL: 'Establecimiento educacional',
  HEALTH: 'Salud',
  PUBLIC_ASSEMBLY: 'Reunión de público',
  OTHER: 'Otro uso',
};

export const CONSTRUCTION_TEXT: Record<ConstructionMaterial, string> = {
  CONCRETE: 'hormigón',
  MASONRY: 'albañilería',
  ADOBE: 'adobe',
  WOOD: 'madera',
  STEEL: 'acero',
  LIGHTWEIGHT: 'material ligero',
  OTHER: 'otro material',
};

const SEVERITY_ORDER: Record<PremisesItemSeverity, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };

/** Lo más grave primero, y dentro de cada gravedad, el orden de la ficha. */
export function bySeverity<T extends Pick<AttackCardItem, 'severity'>>(items: readonly T[]): T[] {
  return items.map((item, index) => ({ item, index })).sort((a, b) => SEVERITY_ORDER[a.item.severity] - SEVERITY_ORDER[b.item.severity] || a.index - b.index).map(({ item }) => item);
}

/** «2 pisos · 1 subterráneo · adobe y madera · Vivienda». `null` si la ficha no dice nada de la construcción. */
export function constructionLine(premises: Pick<AttackCardPremises, 'floors' | 'basements' | 'construction' | 'use'>): string | null {
  const parts: string[] = [];
  if (premises.floors !== null) parts.push(`${premises.floors} ${premises.floors === 1 ? 'piso' : 'pisos'}`);
  if (premises.basements) parts.push(`${premises.basements} ${premises.basements === 1 ? 'subterráneo' : 'subterráneos'}`);
  if (premises.construction.length) parts.push(joinAnd(premises.construction.map((material) => CONSTRUCTION_TEXT[material])));
  if (!parts.length) return null;
  if (premises.use !== 'OTHER') parts.push(PREMISES_USE_TEXT[premises.use]);
  return parts.join(' · ');
}

function joinAnd(words: readonly string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} y ${words[words.length - 1]}`;
}
