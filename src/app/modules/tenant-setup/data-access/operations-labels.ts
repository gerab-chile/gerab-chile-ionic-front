import { readApiError } from 'src/app/core/utils';
import { ImportRowError, ImportRowWarning, IncidentPriority, MembershipType, NoMinimumResourcesPolicy, VehicleType } from './operations.models';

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

/** Qué marca la central cuando la clave no tiene material mínimo (contrato 06, seguimiento). */
export const NO_MINIMUM_POLICY_LABELS: Record<NoMinimumResourcesPolicy, { heading: string; description: string }> = {
  SELECT_NEAREST_PUMP: { heading: 'Marcar la bomba disponible más cercana', description: '«Dar la alarma» nunca empieza sin carros.' },
  SELECT_NONE: { heading: 'No marcar nada; la central elige', description: 'La central ve los carros cercanos y marca los que despacha.' },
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
  MARK_BREAKDOWN: 'Registra el carro en panne',
  MARK_COLLISION: 'Registra el choque del carro',
  MARK_FALSE_ALARM: 'Cierra como falsa alarma',
};

const FIELD_LABELS: Record<string, string> = {
  number: 'número',
  code: 'sigla',
  rut: 'RUT',
  email: 'correo',
  userCode: 'cuenta',
  name: 'nombre',
  type: 'tipo',
  company: 'compañía',
  station: 'cuartel',
  fatherLastName: 'apellido paterno',
  membershipType: 'calidad',
  licenseExpiresOn: 'vencimiento de la licencia',
  capabilities: 'capacidades',
  plate: 'patente',
  motherLastName: 'apellido materno',
  phone: 'teléfono',
  licenseClass: 'clase de licencia',
  vehicleId: 'carro',
  joinedOn: 'fecha de ingreso',
  registryNumber: 'N° de registro',
};

// Para concordar «ese número» / «esa sigla».
const FEMININE_FIELDS = new Set(['joinedOn', 'code', 'userCode', 'company', 'membershipType', 'capabilities', 'plate', 'licenseClass']);

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** Texto para los errores del contrato (DUPLICATE_VALUE, RECORD_IN_USE, PERMISSION_DENIED con alcance). */
export function setupErrorMessage(error: unknown, fallback = 'No pudimos guardar los cambios. Inténtalo de nuevo.'): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (code === 'DUPLICATE_VALUE') {
    const field = String(details['field'] ?? '');
    // Habilitación que se cruza con otra del mismo carro.
    if (field === 'vehicleId') return 'Ya está habilitado en ese carro en esas fechas.';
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
  // Contrato 16 · especialidades.
  if (code === 'SPECIALTY_NAME_TAKEN') return details['archived'] ? 'Ya existe una especialidad archivada con ese nombre. Restáurala.' : 'Ya existe una especialidad con ese nombre.';
  if (code === 'SPECIALTY_ARCHIVED') return 'Una de las especialidades está archivada. Elige otra o restáurala.';
  if (code === 'SPECIALTY_NOT_FOUND') return 'Una de las especialidades ya no existe. Recarga la página.';
  // Contrato 18 · primeras medidas: `index` cuenta desde 0 en la lista enviada (una por línea, sin las vacías).
  if (code === 'INCIDENT_TYPE_FIRST_ACTIONS_INVALID') {
    const which = typeof details['index'] === 'number' ? `La medida ${details['index'] + 1}` : 'Una medida';
    if (details['reason'] === 'TOO_MANY') return 'Caben hasta 8 primeras medidas.';
    if (details['reason'] === 'TOO_SHORT') return `${which} es muy corta: escribe al menos 3 letras.`;
    return `${which} es muy larga: caben 120 caracteres.`;
  }
  // Contrato 19 · instrucciones para quien llama: mismo `details` que las primeras medidas.
  if (code === 'INCIDENT_TYPE_CALLER_INSTRUCTIONS_INVALID') {
    const which = typeof details['index'] === 'number' ? `La instrucción ${details['index'] + 1}` : 'Una instrucción';
    if (details['reason'] === 'TOO_MANY') return 'Caben hasta 8 instrucciones para quien llama.';
    if (details['reason'] === 'TOO_SHORT') return `${which} es muy corta: escribe al menos 3 letras.`;
    if (details['reason'] === 'TOO_LONG') return `${which} es muy larga: caben 120 caracteres.`;
    return 'No pudimos guardar las instrucciones. Recarga la página e inténtalo de nuevo.';
  }
  if (code === 'SPECIALTY_LIMIT_REACHED') return 'El cuerpo ya tiene 50 especialidades, contando las archivadas.';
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
  const colon = cell ? `:${cell}` : '';
  switch (error.code) {
    case 'REQUIRED':
      return 'Falta este dato.';
    case 'INVALID_FORMAT':
      if (error.field === 'capabilities') return 'Hasta 20 capacidades, de 40 caracteres cada una.';
      if (error.field === 'plate') return `Patente no válida${colon}. Usa el formato BBCL12 o AB1234.`;
      if (error.field === 'rut') return `RUT no válido${colon}. Revisa el dígito verificador.`;
      if (error.field === 'phone') return `Teléfono no válido${colon}. Usa 9 dígitos, o el código del país con +.`;
      if (error.field === 'licenseExpiresOn' || error.field === 'joinedOn') return `Fecha no válida${colon}. Usa DD-MM-AAAA.`;
      return `El formato no es válido${colon}.`;
    case 'INVALID_VALUE':
      if (error.field === 'type') return `Tipo desconocido${colon}. Usa Bomba, Portaescala, Rescate, Cisterna, Jefatura o Especialidad.`;
      if (error.field === 'membershipType') return `Calidad desconocida${colon}. Usa Activo u Honorario.`;
      if (error.field === 'licenseClass') return `Clase de licencia desconocida${colon}. Usa A1 a A5, B, C, D, E o F.`;
      // La patente es de un carro y la sigla, de otro.
      if (error.field === 'plate') return `La patente${cell} es de otro carro.`;
      return `Valor no válido${colon}.`;
    case 'NOT_FOUND':
      if (error.field === 'company') return `No existe la compañía${cell}.`;
      if (error.field === 'station') return `No existe el cuartel${cell}.`;
      return `No existe${cell || ' ese registro'}.`;
    case 'DUPLICATE_IN_FILE':
      return 'Se repite en otra fila de la planilla.';
    case 'OUT_OF_SCOPE':
      return 'Tu cargo no permite importar en esa compañía.';
    default:
      return error.message;
  }
}

/** Aviso de importación en español (la fila se importa igual). */
export function importWarningMessage(warning: ImportRowWarning): string {
  if (warning.code === 'STATION_WITHOUT_COMPANY') return 'La compañía del carro no está en ese cuartel. Se importa igual.';
  if (warning.code === 'LICENSE_EXPIRED') return 'La licencia está vencida. Se importa igual.';
  if (warning.code === 'LICENSE_MISSING') return 'No tiene licencia registrada. Se importa igual.';
  if (warning.code === 'UNKNOWN_SPECIALTY') return `No reconocimos la especialidad${warning.value ? ` «${warning.value}»` : ''}. Se importa sin ella.`;
  return 'Revisa esta fila.';
}
