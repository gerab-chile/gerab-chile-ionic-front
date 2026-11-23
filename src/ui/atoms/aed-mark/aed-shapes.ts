/**
 * Cómo se ve un desfibrilador (contrato 31) en el mapa y en las listas: siempre un corazón, para no confundirlo con un
 * grifo. `OPEN`: se puede usar (disponible o sin revisar, abierto o sin horario) · `CLOSED`: cerrado ahora · `OUT`:
 * fuera de servicio. Va siempre con su texto: el estado nunca solo por color.
 */
export type AedMarkState = 'OPEN' | 'CLOSED' | 'OUT';

const HEART = 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z';
/** Rayo relleno, centrado en el corazón. */
const BOLT = 'M13.2 5.5 8.6 12.2h3.1l-1 5.3 4.7-6.9h-3.1z';
const CROSS = 'M8.5 7.5l7 7M15.5 7.5l-7 7';

/**
 * Corazón con rayo (abierto, relleno), corazón vacío con rayo (cerrado ahora) y corazón gris tachado (fuera de
 * servicio). `fill` e `ink` son tokens de color (variables CSS sin `--`).
 */
export const AED_SHAPES: Record<AedMarkState, { fill: string; ink: string; inner: string; outline: string; solid: boolean }> = {
  OPEN: { fill: 'success', ink: 'card', inner: BOLT, outline: 'card', solid: true },
  CLOSED: { fill: 'card', ink: 'muted-foreground', inner: BOLT, outline: 'muted-foreground', solid: true },
  OUT: { fill: 'inactive', ink: 'card', inner: CROSS, outline: 'card', solid: false },
};

export const AED_HEART = HEART;

/** SVG del estado con los colores ya resueltos (el mapa lo dibuja como imagen, sin clases). */
export function aedSvg(state: AedMarkState, color: (token: string) => string, size: number): string {
  const shape = AED_SHAPES[state];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">` +
    `<path d="${HEART}" fill="${color(shape.fill)}" stroke="${color(shape.outline)}" stroke-width="2" stroke-linejoin="round"/>` +
    (shape.solid
      ? `<path d="${shape.inner}" fill="${color(shape.ink)}" stroke="none"/>`
      : `<path d="${shape.inner}" fill="none" stroke="${color(shape.ink)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`) +
    `</svg>`
  );
}

/** El texto que acompaña a la forma en la leyenda del mapa. */
export const AED_STATE_TEXT: Record<AedMarkState, string> = { OPEN: 'Se puede usar', CLOSED: 'Cerrado ahora', OUT: 'Fuera de servicio' };
