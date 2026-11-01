import { ChipVariant } from 'src/ui';

/** Estados de usuario del backend (UserStatusEnum) en palabras. */
const LABELS: Record<string, string> = {
  ACTIVE: 'Activo',
  'PENDING-VERIFICATION': 'Falta confirmar correo',
  'PENDING-PASSWORD': 'Falta crear contraseña',
  FORGOT_PASSWORD: 'Recuperando contraseña',
  DEACTIVATED: 'Desactivado',
  SUSPENDED: 'Suspendido',
  SUSPENDED_PER_PAY: 'Suspendido',
};

export function userStatusLabel(code: string): string {
  return LABELS[code] ?? code;
}

export function userStatusVariant(code: string): ChipVariant {
  if (code === 'ACTIVE') return 'success';
  if (code === 'DEACTIVATED' || code.startsWith('SUSPENDED')) return 'neutral';
  return 'warning';
}
