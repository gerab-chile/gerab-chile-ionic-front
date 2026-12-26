import {
  LucideBan,
  LucideDroplets,
  LucideEye,
  LucideFlag,
  LucideFlame,
  LucideHeartPulse,
  LucideHouse,
  LucideKeyRound,
  LucideLogIn,
  LucideMessageSquareText,
  LucidePlane,
  LucideRoute,
  LucideSatellite,
  LucideShieldCheck,
  LucideSquareDashed,
  LucideTriangleAlert,
  LucideTruck,
  LucideUser,
  LucideUserCheck,
  LucideUsers,
} from '@lucide/angular';
import type { LucideIconData, LucideIconNode } from '@lucide/angular';

/**
 * Cómo se ve cada marca del mapa táctico (contrato 32), en las listas y en el mapa: un ícono de trazo (Lucide) dentro de
 * una placa del color de su tipo. El tipo se lee por el ícono y su texto, nunca solo por el color; la persona «posible»
 * lleva el borde punteado.
 */
export type TacticalSymbol =
  | 'FIRE'
  | 'HAZARD'
  | 'VICTIM_POSSIBLE'
  | 'VICTIM_CONFIRMED'
  | 'VICTIM_RESCUED'
  | 'ACCESS'
  | 'BLOCKED'
  | 'WATER_SOURCE'
  | 'COMMAND_POST'
  | 'STAGING'
  // Contrato 70: el lugar de rehabilitación.
  | 'REHAB'
  | 'AREA'
  | 'NOTE'
  // Contrato 52 (modo forestal).
  | 'LOOKOUT'
  | 'ESCAPE_ROUTE'
  | 'SAFETY_ZONE'
  | 'FIRE_FRONT'
  | 'PERIMETER'
  | 'EVACUATION_ZONE'
  | 'MEETING_POINT'
  | 'DROP_ZONE'
  // Contrato 55 (prealerta): portón con llave de una zona de interfaz y foco de calor satelital.
  | 'GATE'
  | 'HOTSPOT';

/** `fill` e `ink` son tokens de color (variables CSS sin `--`); `icon` es el nombre registrado en icons.ts. */
export type TacticalShape = Readonly<{ icon: string; data: LucideIconData; fill: string; ink: string; dashed?: boolean }>;

export const TACTICAL_SHAPES: Record<TacticalSymbol, TacticalShape> = {
  FIRE: { icon: 'flame', data: LucideFlame.icon, fill: 'accent', ink: 'background' },
  HAZARD: { icon: 'triangle-alert', data: LucideTriangleAlert.icon, fill: 'warning', ink: 'background' },
  VICTIM_POSSIBLE: { icon: 'user', data: LucideUser.icon, fill: 'card', ink: 'accent', dashed: true },
  VICTIM_CONFIRMED: { icon: 'user', data: LucideUser.icon, fill: 'accent', ink: 'background' },
  VICTIM_RESCUED: { icon: 'user-check', data: LucideUserCheck.icon, fill: 'success', ink: 'background' },
  ACCESS: { icon: 'log-in', data: LucideLogIn.icon, fill: 'info', ink: 'background' },
  BLOCKED: { icon: 'ban', data: LucideBan.icon, fill: 'accent', ink: 'background' },
  WATER_SOURCE: { icon: 'droplets', data: LucideDroplets.icon, fill: 'info', ink: 'background' },
  COMMAND_POST: { icon: 'flag', data: LucideFlag.icon, fill: 'foreground', ink: 'background' },
  STAGING: { icon: 'truck', data: LucideTruck.icon, fill: 'inactive', ink: 'background' },
  REHAB: { icon: 'heart-pulse', data: LucideHeartPulse.icon, fill: 'info', ink: 'background' },
  AREA: { icon: 'square-dashed', data: LucideSquareDashed.icon, fill: 'card', ink: 'foreground', dashed: true },
  NOTE: { icon: 'message-square-text', data: LucideMessageSquareText.icon, fill: 'card', ink: 'foreground' },
  LOOKOUT: { icon: 'eye', data: LucideEye.icon, fill: 'foreground', ink: 'background' },
  ESCAPE_ROUTE: { icon: 'route', data: LucideRoute.icon, fill: 'success', ink: 'background' },
  SAFETY_ZONE: { icon: 'shield-check', data: LucideShieldCheck.icon, fill: 'success', ink: 'background' },
  FIRE_FRONT: { icon: 'flame', data: LucideFlame.icon, fill: 'warning', ink: 'background' },
  PERIMETER: { icon: 'square-dashed', data: LucideSquareDashed.icon, fill: 'accent', ink: 'background' },
  EVACUATION_ZONE: { icon: 'house', data: LucideHouse.icon, fill: 'warning', ink: 'background' },
  MEETING_POINT: { icon: 'users', data: LucideUsers.icon, fill: 'success', ink: 'background' },
  DROP_ZONE: { icon: 'plane', data: LucidePlane.icon, fill: 'info', ink: 'background' },
  GATE: { icon: 'key-round', data: LucideKeyRound.icon, fill: 'warning', ink: 'background' },
  HOTSPOT: { icon: 'satellite', data: LucideSatellite.icon, fill: 'accent', ink: 'background' },
};

/** SVG de la placa con los colores ya resueltos (el mapa la dibuja como imagen, sin clases). */
export function tacticalSvg(symbol: TacticalSymbol, color: (token: string) => string, size: number): string {
  const shape = TACTICAL_SHAPES[symbol];
  const border = shape.dashed ? color(shape.ink) : color('card');
  const plate =
    `<rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="${color(shape.fill)}" stroke="${border}" stroke-width="2.5"` +
    (shape.dashed ? ` stroke-dasharray="4 3"` : '') +
    `/>`;
  const icon = `<g transform="translate(6 6) scale(0.833)" fill="none" stroke="${color(shape.ink)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${nodes(shape.data.node)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${plate}${icon}</svg>`;
}

function nodes(list: readonly LucideIconNode[]): string {
  return list
    .map(([tag, attributes, children]) => {
      const attrs = Object.entries(attributes)
        .filter(([name]) => name !== 'key')
        .map(([name, value]) => `${name}="${String(value)}"`)
        .join(' ');
      return `<${tag} ${attrs}>${children ? nodes(children) : ''}</${tag}>`;
    })
    .join('');
}
