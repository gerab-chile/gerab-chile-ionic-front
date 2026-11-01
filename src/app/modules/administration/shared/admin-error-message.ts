import { readApiError } from 'src/app/core/utils';

/**
 * Mensajes de error de administración. El backend manda códigos de negocio para roles y permisos
 * (con `details.reason`) y, para el resto, solo el status.
 */
export function adminErrorMessage(error: unknown, fallback = 'No pudimos guardar los cambios. Inténtalo de nuevo.'): string {
  const { status, code, message, details } = readApiError(error);
  const reason = details['reason'];
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  switch (code) {
    case 'PERMISSION_DENIED':
      return 'No tienes permiso para hacer esto.';
    case 'ROLE_NOT_EDITABLE':
      return 'Este rol es de la plataforma: no se puede cambiar.';
    case 'ROLE_CODE_RESERVED':
      return 'Ese código está reservado. Usa otro.';
    case 'ROLE_IN_USE':
      return `Ese rol lo tienen ${details['users'] ?? 'algunos'} usuarios. Asígnales otro rol antes de eliminarlo.`;
    case 'PERMISSION_NOT_ASSIGNABLE':
      return reason === 'platform' ? 'Ese permiso es de la plataforma: un cuerpo no lo puede dar.' : 'No puedes dar permisos que tú no tienes.';
    case 'ROLE_NOT_ASSIGNABLE':
      if (reason === 'owner') return 'Los roles del dueño de la cuenta no se cambian.';
      if (reason === 'user_has_more_permissions') return 'Esa persona tiene permisos que tú no tienes: no puedes cambiar sus roles.';
      if (reason === 'not_owned') return 'Ese rol tiene permisos que tú no tienes.';
      return 'Solo puedes asignar roles de tu cuerpo.';
    case 'DUPLICATE_RECORD':
      return 'Ya existe un registro con esos datos.';
    case 'RECORD_IN_USE':
      return 'No se puede eliminar: está en uso.';
  }
  if (status === 403 && /tenant/i.test(message)) return 'Tu cuenta todavía no pertenece a un cuerpo.';
  if (status === 403 && /owner/i.test(message)) return 'El dueño de la cuenta no se puede eliminar.';
  if (status === 404) return 'Ya no existe. Actualiza la lista.';
  if (status === 409 && /already exists/i.test(message)) return 'Ya existe uno con ese código, correo o RUT.';
  return fallback;
}
