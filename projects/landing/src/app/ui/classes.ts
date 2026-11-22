/**
 * Clases de Tailwind que se repiten en las secciones de la landing (tokens de src/theme/tokens.css; sin la paleta por
 * defecto ni valores arbitrarios). Bloques claros (paper) y de noche (night) se alternan.
 */
const CHIP = 'font-mono text-micro rounded-md border px-2 py-1 whitespace-nowrap transition-colors duration-300';
const EYEBROW =
  'font-mono text-caption inline-flex items-center gap-2.5 tracking-widest uppercase before:block before:h-0.5 before:w-5.5 before:bg-current';
const BUTTON =
  'lnd-btn magnet group relative isolate inline-flex min-h-13 items-center justify-center gap-2.5 overflow-hidden rounded-xl px-6.5 font-bold no-underline transition duration-300';

export const UI = {
  wrap: 'mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-10',
  section: 'relative py-20 sm:py-28 lg:py-36',
  night: 'bg-night text-paper',
  head: 'mb-10 grid max-w-3xl gap-4.5 sm:mb-16',
  eyebrow: `${EYEBROW} text-primary`,
  eyebrowDark: `${EYEBROW} text-alarm`,
  h2: 'font-display text-4xl leading-none font-bold sm:text-5xl lg:text-6xl xl:text-7xl',
  h3: 'font-display text-2xl leading-tight font-bold lg:text-3xl',
  lead: 'text-muted-foreground max-w-xl text-lg leading-relaxed sm:text-xl',
  leadDark: 'text-night-muted max-w-xl text-lg leading-relaxed sm:text-xl',
  btn: `${BUTTON} bg-primary text-primary-foreground hover:bg-ember`,
  btnGhost: `${BUTTON} ring-2 ring-current ring-inset hover:bg-paper/10`,
  /** El ícono de flecha de un botón: se corre al pasar el puntero. */
  btnArrow: 'size-4.5 transition-transform duration-300 group-hover:translate-x-1',
  chip: `${CHIP} bg-paper/5 border-paper/10 text-paper`,
} as const;

/** Estados de una ficha de la consola (los cambia el script). */
export const CHIP_STATES = {
  base: UI.chip,
  red: `${CHIP} bg-primary border-primary text-primary-foreground`,
  yellow: `${CHIP} bg-alarm border-alarm text-night`,
  green: `${CHIP} bg-success border-success text-success-muted`,
} as const;
