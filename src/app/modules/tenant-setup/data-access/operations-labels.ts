import { readApiError } from 'src/app/core/utils';
import { ImportRowError, ImportRowWarning, IncidentPriority, MembershipType, VehicleType } from './operations.models';

/** «2ª», «10ª». */
export function companyLabel(number: number): string {
  return `${number}ª`;
}

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  PUMP: 'Bomba',
  LADDER: 'Portaescala',
  RESCUE: 'Rescate',
  TANKER: 'Cisterna',
  COMMAND: 'Jefatura',
  SPECIALTY: 'Especialidad',
};

export const MEMBERSHIP_LABELS: Record<MembershipType, string> = { ACTIVE: 'Activo', HONORARY: 'Honorario' };

export const PRIORITY_LABELS: Record<IncidentPriority, string> = {
  LIFE_THREAT: 'Riesgo de vida',
  HIGH: 'Alta',
  MEDIUM: 'Media',
  LOW: 'Baja',
};

/** Qué hace el sistema con cada clave operativa (`action` fija). */
export const RADIO_ACTION_LABELS: Record<string, string> = {
  MARK_EN_ROUTE: 'Marca el carro en ruta',
  MARK_ON_SCENE: 'Marca el carro en el lugar',
  MARK_CONTROLLED: 'Marca la emergencia controlada',
  MARK_LEAVING_SCENE: 'Marca el carro retirándose',
  MARK_IN_STATION: 'Marca el carro en su cuartel',
  MARK_OUT_OF_SERVICE: 'Deja el carro fuera de servicio',
  MARK_FALSE_ALARM: 'Cierra como falsa alarma',
};

const FIELD_LABELS: Record<string, string> = {
  number: 'número',
  code: 'sigla',
  rut: 'RUT',
  userCode: 'cuenta',
  name: 'nombre',
  type: 'tipo',
  company: 'compañía',
  station: 'cuartel',
  fatherLastName: 'apellido paterno',
  membershipType: 'calidad',
  licenseExpiresOn: 'vencimiento de la licencia',
  capabilities: 'capacidades',
};

// Para concordar «ese número» / «esa sigla».
const FEMININE_FIELDS = new Set(['code', 'userCode', 'company', 'membershipType', 'capabilities']);

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** Texto para los errores del contrato (DUPLICATE_VALUE, RECORD_IN_USE, PERMISSION_DENIED con alcance). */
export function setupErrorMessage(error: unknown, fallback = 'No pudimos guardar los cambios. Inténtalo de nuevo.'): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'DUPLICATE_VALUE') {
    const field = String(details['field'] ?? '');
    return field ? `Ya existe otro registro con ${FEMININE_FIELDS.has(field) ? 'esa' : 'ese'} ${fieldLabel(field)}.` : 'Ya existe otro registro con ese valor.';
  }
  if (code === 'RECORD_IN_USE') {
    const parts = [
      ['vehicles', 'carro', 'carros'],
      ['firefighters', 'voluntario', 'voluntarios'],
      ['stations', 'cuartel', 'cuarteles'],
      ['children', 'subclave', 'subclaves'],
    ]
      .map(([key, one, many]) => [Number(details[key] ?? 0), one, many] as const)
      .filter(([count]) => count > 0)
      .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`);
    return `No se puede eliminar: tiene ${parts.join(', ') || 'datos asociados'}. Muévelos o elimínalos primero.`;
  }
  if (code === 'PERMISSION_DENIED' && details['scope']) {
    // Tiene el permiso, pero no para lo que intentó: el cuerpo entero (TENANT) o una compañía que no es la suya.
    const scope = details['scope'] as { type?: string };
    return scope.type === 'TENANT' ? 'Este cambio lo hace la administración del cuerpo.' : 'Solo puedes editar los datos de tu compañía.';
  }
  if (code === 'PERMISSION_DENIED' || status === 403) return 'Tu cargo no permite hacer este cambio.';
  if (status === 404) return 'Ese registro ya no existe. Recarga la lista.';
  return fallback;
}

/**
 * Motivo de un error de importación en español. El backend lo manda en inglés y pide traducirlo por `code`;
 * `value` es la celda tal como se mandó, para decir cuál es el valor que no sirve.
 */
export function importErrorMessage(error: ImportRowError, value?: string): string {
  const cell = value?.trim() ? ` «${value.trim()}»` : '';
  switch (error.code) {
    case 'REQUIRED':
      return 'Falta este dato.';
    case 'INVALID_FORMAT':
      return error.field === 'capabilities' ? 'Hasta 20 capacidades, de 40 caracteres cada una.' : `El formato no es válido${cell ? `:${cell}` : ''}.`;
    case 'INVALID_VALUE':
      return error.field === 'type'
        ? `Tipo desconocido${cell ? `:${cell}` : ''}. Usa Bomba, Portaescala, Rescate, Cisterna, Jefatura o Especialidad.`
        : `Valor no válido${cell ? `:${cell}` : ''}.`;
    case 'NOT_FOUND':
      if (error.field === 'company') return `No existe la compañía${cell}.`;
      if (error.field === 'station') return `No existe el cuartel${cell}.`;
      return `No existe${cell || ' ese registro'}.`;
    case 'DUPLICATE_IN_FILE':
      return 'Se repite en otra fila de la planilla.';
    case 'OUT_OF_SCOPE':
      return 'Tu cargo no permite importar esta fila.';
    default:
      return error.message;
  }
}

/** Aviso de importación en español (la fila se importa igual). */
export function importWarningMessage(warning: ImportRowWarning): string {
  return warning.code === 'STATION_WITHOUT_COMPANY' ? 'La compañía del carro no está en ese cuartel. Se importa igual.' : 'Revisa esta fila.';
}
