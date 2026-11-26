/**
 * Configuración del mando (T-130, contrato 33): cómo manda cada cuerpo y cómo se nombra a quien está a cargo. Con
 * `effectiveSci: FULL` (SCI formal, o un simulacro para practicarlo) se usa la jerga SCI; con `BASIC`, la de siempre.
 */
export type SciLevelValue = 'NONE' | 'TRAINING' | 'FORMAL';
export type EffectiveSciValue = 'BASIC' | 'FULL';
export type CommanderDeviceValue = 'COMMAND_VEHICLE_TABLET' | 'FIRST_VEHICLE_TABLET' | 'COMMAND_TABLET' | 'PHONE';

export const SCI_LEVELS: readonly Readonly<{ value: SciLevelValue; label: string; description: string }>[] = [
  { value: 'NONE', label: 'No usamos SCI', description: 'Tareas por unidad, control de personal y transferencia de mando, sin la jerga del Sistema de Comando de Incidentes.' },
  {
    value: 'TRAINING',
    label: 'Nos estamos capacitando',
    description: 'Lo mismo, con ayudas y traspaso guiado. Pueden ver un organigrama sugerido y practicar el SCI completo en los simulacros.',
  },
  { value: 'FORMAL', label: 'Usamos SCI formal', description: 'Organigrama con divisiones y grupos, oficial de seguridad, reporte inicial y plan por período.' },
];

export const COMMANDER_DEVICES: readonly Readonly<{ value: CommanderDeviceValue; label: string; description: string }>[] = [
  { value: 'COMMAND_VEHICLE_TABLET', label: 'Tablet del carro de comandancia', description: 'El carro de comandancia lleva su tablet: es el puesto de mando cuando va despachado.' },
  { value: 'FIRST_VEHICLE_TABLET', label: 'Tablet del carro del oficial a cargo', description: 'La tablet del carro donde va quien asume el 7-0 pasa a puesto de mando.' },
  {
    value: 'COMMAND_TABLET',
    label: 'Tablet de mando (suelta)',
    description: 'Una tablet que se lleva al lugar: el oficial entra con su nombre y su PIN, y se la pasa a quien recibe el mando.',
  },
  { value: 'PHONE', label: 'Celular del oficial', description: 'Quien está a cargo manda desde su celular, como hoy.' },
];

/** «Comandante de incidente (CI)» con SCI completo; «A cargo (7-0)» si no. */
export function commanderTitle(effectiveSci: EffectiveSciValue | string | null | undefined): string {
  return effectiveSci === 'FULL' ? 'Comandante de incidente (CI)' : 'A cargo (7-0)';
}

/** La etiqueta del modo en la emergencia: solo con SCI completo (decisión 5). */
export function commandModeLabel(effectiveSci: EffectiveSciValue | string | null | undefined, isDrill: boolean | null | undefined): string | null {
  if (effectiveSci !== 'FULL') return null;
  return isDrill ? 'SCI completo · simulacro' : 'SCI completo';
}

/** Cómo se asignó el mando. Un valor nuevo del backend se muestra como «tomó el mando», sin romperse. */
export function assignedViaText(via: string | null | undefined): string {
  switch (via) {
    case 'DISPATCH_CENTER':
      return 'asignado por la central';
    case 'VEHICLE_TABLET':
      return 'tomó el mando desde la tablet';
    case 'COMMAND_TABLET':
      return 'tomó el mando desde la tablet de mando';
    default:
      return 'tomó el mando';
  }
}
