import { readApiError } from 'src/app/core/utils';

export type TenantErrorKind = 'offline' | 'already-in-tenant' | 'already-created' | 'invalid' | 'unknown';

export function tenantErrorKind(error: unknown): TenantErrorKind {
  const { status, code } = readApiError(error);
  if (status === 0) return 'offline';
  if (code === 'USER_ALREADY_IN_TENANT') return 'already-in-tenant';
  if (code === 'TENANT_ALREADY_EXISTS') return 'already-created';
  if (status === 400) return 'invalid';
  return 'unknown';
}

const MESSAGES: Record<TenantErrorKind, string> = {
  offline: 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
  'already-in-tenant': 'Tu cuenta ya pertenece a un cuerpo. Vuelve a ingresar para entrar a él.',
  'already-created': 'Ya creaste un cuerpo con esta cuenta. Vuelve a ingresar para entrar a él.',
  invalid: 'Revisa el nombre del cuerpo: es obligatorio y tiene un máximo de 150 caracteres.',
  unknown: 'No pudimos crear el cuerpo. Inténtalo de nuevo en unos minutos.',
};

export function tenantErrorMessage(error: unknown): string {
  return MESSAGES[tenantErrorKind(error)];
}
