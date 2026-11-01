import { readApiError } from 'src/app/core/utils';

/**
 * Qué decirle a la persona cuando falla algo del ingreso. El backend responde en inglés y sin código propio
 * para estos casos, así que se decide por el status y, solo cuando hace falta, por una parte del mensaje.
 */
export type AuthErrorKind =
  | 'offline'
  | 'invalid-credentials'
  | 'email-not-verified'
  | 'not-active'
  | 'google-account'
  | 'already-registered-email'
  | 'already-registered-rut'
  | 'invalid-code'
  | 'too-many-attempts'
  | 'no-pending-password'
  | 'unknown';

export function authErrorKind(error: unknown): AuthErrorKind {
  const { status, message } = readApiError(error);
  const text = message.toLowerCase();
  if (status === 0) return 'offline';
  if (status === 429) return 'too-many-attempts';
  if (text.includes('email not verified')) return 'email-not-verified';
  if (text.includes('signs in with google')) return 'google-account';
  if (text.includes('email already registered')) return 'already-registered-email';
  if (text.includes('rut already registered')) return 'already-registered-rut';
  if (text.includes('verification code')) return 'invalid-code';
  if (text.includes('pending password')) return 'no-pending-password';
  if (status === 409 && text.includes('not active status')) return 'not-active';
  if (status === 401) return 'invalid-credentials';
  return 'unknown';
}

const MESSAGES: Record<AuthErrorKind, string> = {
  offline: 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
  'invalid-credentials': 'El correo o la contraseña no coinciden.',
  'email-not-verified': 'Falta confirmar tu correo. Te enviamos un código nuevo.',
  'not-active': 'Tu cuenta no está activa. Si te invitaron o pediste recuperar la contraseña, crea tu contraseña con el código del correo.',
  'google-account': 'Esta cuenta no tiene contraseña. Crea una con «¿Olvidaste tu contraseña?».',
  'already-registered-email': 'Ese correo ya tiene una cuenta. Ingresa o recupera tu contraseña.',
  'already-registered-rut': 'Ese RUT ya tiene una cuenta.',
  'invalid-code': 'El código no coincide o ya venció. Revísalo o pide otro.',
  'too-many-attempts': 'Demasiados intentos. Espera un momento y pide un código nuevo.',
  'no-pending-password': 'No hay un código vigente para ese correo. Pide uno nuevo.',
  unknown: 'Algo falló de nuestro lado. Inténtalo de nuevo en unos minutos.',
};

export function authErrorMessage(error: unknown): string {
  return MESSAGES[authErrorKind(error)];
}
