/** Disponibilidad de un grifo (contrato 20, `HydrantStatus`). */
export type HydrantMarkStatus = 'AVAILABLE' | 'LOW_PRESSURE' | 'NO_PRESSURE' | 'OUT_OF_SERVICE' | 'UNKNOWN';

/**
 * Forma de cada estado (viewBox 24×24), la misma en las listas y en el mapa: el estado nunca va solo por color.
 * Círculo: disponible · triángulo: presión baja · rombo: sin presión · cuadrado tachado: fuera de servicio · anillo: sin revisar.
 * `fill` y `mark` son tokens de color (variables CSS sin `--`); `mark` es el trazo interior (la cruz) y el borde.
 */
export const HYDRANT_SHAPES: Record<HydrantMarkStatus, { fill: string; paths: readonly string[]; inner?: string; ring?: boolean }> = {
  AVAILABLE: { fill: 'success', paths: ['M12 2.5a9.5 9.5 0 1 1 0 19a9.5 9.5 0 1 1 0-19z'] },
  LOW_PRESSURE: { fill: 'warning', paths: ['M12 2.5 22.5 21h-21z'] },
  NO_PRESSURE: { fill: 'accent', paths: ['M12 1.5 22.5 12 12 22.5 1.5 12z'] },
  OUT_OF_SERVICE: { fill: 'inactive', paths: ['M3 3h18v18H3z'], inner: 'M8 8l8 8M16 8l-8 8' },
  UNKNOWN: { fill: 'card', paths: ['M12 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16z'], ring: true },
};

/** SVG del estado con los colores ya resueltos (el mapa lo dibuja como imagen, sin clases). */
export function hydrantSvg(status: HydrantMarkStatus, color: (token: string) => string, size: number): string {
  const shape = HYDRANT_SHAPES[status];
  const outline = color('card');
  const fill = color(shape.fill);
  const ring = color('muted-foreground');
  const body = shape.paths
    .map((d) => (shape.ring ? `<path d="${d}" fill="${fill}" stroke="${ring}" stroke-width="3.5"/>` : `<path d="${d}" fill="${fill}" stroke="${outline}" stroke-width="2" stroke-linejoin="round"/>`))
    .join('');
  const inner = shape.inner ? `<path d="${shape.inner}" stroke="${outline}" stroke-width="2.5" stroke-linecap="round"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${body}${inner}</svg>`;
}

/** El texto que acompaña a la forma, siempre. */
export const HYDRANT_STATUS_TEXT: Record<HydrantMarkStatus, string> = {
  AVAILABLE: 'Disponible',
  LOW_PRESSURE: 'Presión baja',
  NO_PRESSURE: 'Sin presión',
  OUT_OF_SERVICE: 'Fuera de servicio',
  UNKNOWN: 'Sin revisar',
};
