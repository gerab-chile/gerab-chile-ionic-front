import { Coverage } from './dispatch-board.api';
import { VEHICLE_TYPE_LABELS, vehicleTypeShort } from './dispatch-labels';

export type CoverageLine = Readonly<{ text: string; covered: boolean }>;
export type CoverageChip = Readonly<{ text: string; complete: boolean }>;

/** Lo que falta en el lugar, con los carros que van en camino («Q-1 en ruta»). */
function pending(coverage: Coverage) {
  return coverage.items.filter((item) => item.onScene < item.required);
}

function onTheWay(codes: { enRoute: readonly string[]; alerted: readonly string[] }): string {
  return [...codes.enRoute.map((c) => `${c} en ruta`), ...codes.alerted.map((c) => `${c} en alarma`)].join(' · ');
}

/** Lista: «Cubierta» o «Falta: escala · Q-1 en ruta». Sin material mínimo (covered null), nada. */
export function coverageLine(coverage: Coverage): CoverageLine | null {
  if (coverage.covered === null) return null;
  if (coverage.covered) return { text: 'Cubierta', covered: true };
  const items = pending(coverage);
  // Contrato 16: una especialidad la cubre un carro en camino o en el lugar (alertado no cuenta).
  const specialties = coverage.specialties.filter((specialty) => specialty.enRoute + specialty.onScene === 0);
  const missing = [...items.map((item) => vehicleTypeShort(item.vehicleType)), ...specialties.map((specialty) => specialty.name)].join(', ');
  const way = onTheWay({ enRoute: items.flatMap((i) => i.enRouteCodes), alerted: [...items.flatMap((i) => i.alertedCodes), ...specialties.flatMap((s) => s.alertedCodes)] });
  return { text: `Falta: ${missing}${way ? ` · ${way}` : ''}`, covered: false };
}

/**
 * Detalle: «Bomba 2/2» (completo) o «Escala 0/1 · Q-1 en ruta». Y por especialidad (contrato 16): «Rescate · R-1 en ruta»
 * (cubierta) o «HazMat · H-1 en alarma» / «HazMat · sin carro» (falta).
 */
export function coverageChips(coverage: Coverage): CoverageChip[] {
  const vehicles = coverage.items.map((item) => {
    const complete = item.onScene >= item.required;
    const way = complete ? '' : onTheWay({ enRoute: item.enRouteCodes, alerted: item.alertedCodes });
    return { text: `${VEHICLE_TYPE_LABELS[item.vehicleType]} ${item.onScene}/${item.required}${way ? ` · ${way}` : ''}`, complete };
  });
  const specialties = coverage.specialties.map((specialty) => {
    const complete = specialty.enRoute + specialty.onScene > 0;
    const way = onTheWay({ enRoute: specialty.enRouteCodes, alerted: complete ? [] : specialty.alertedCodes });
    const where = complete && !way ? 'en el lugar' : way || 'sin carro';
    return { text: `${specialty.name} · ${where}`, complete };
  });
  return [...vehicles, ...specialties];
}
