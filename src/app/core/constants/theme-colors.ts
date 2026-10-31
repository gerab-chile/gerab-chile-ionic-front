/** Colores de marca disponibles (cada uno tiene su paleta clara/oscura en styles.css, [data-theme]). */
export const THEME_COLORS = [{ name: 'base', label: 'Gerab', hex: '#2563EB' }] as const;

export type ThemeColorName = (typeof THEME_COLORS)[number]['name'];

export const DEFAULT_THEME_COLOR: ThemeColorName = 'base';

export function isThemeColor(value: unknown): value is ThemeColorName {
  return THEME_COLORS.some((color) => color.name === value);
}
