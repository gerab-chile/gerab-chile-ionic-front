import { FamilyLinkResponseDto, FamilyLinkStatus, FamilySearchStatus, PublicFamilyLinkResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { ChipVariant } from 'src/ui';

/** Vista para la familia de una búsqueda (contrato 62, T-121): nombres del front sobre los tipos generados. */
export type FamilyLink = Readonly<FamilyLinkResponseDto>;
export type PublicFamilyLink = Readonly<PublicFamilyLinkResponseDto>;
export type { FamilyLinkStatus, FamilySearchStatus };

/** Hasta 5 enlaces activos por búsqueda (409 `TOO_MANY_FAMILY_LINKS`). */
export const MAX_ACTIVE_FAMILY_LINKS = 5;
/** El mensaje del mando, uno para todos los enlaces. */
export const FAMILY_MESSAGE_MAX = 300;

export const FAMILY_LINK_STATUS: Record<FamilyLinkStatus, Readonly<{ label: string; variant: ChipVariant }>> = {
  ACTIVE: { label: 'Activo', variant: 'success' },
  REVOKED: { label: 'Revocado', variant: 'neutral' },
  EXPIRED: { label: 'Vencido', variant: 'neutral' },
};

/** Lo que ve la familia en cada estado: nunca el resultado de un hallazgo. */
export const FAMILY_SEARCH_STATUS: Record<FamilySearchStatus, Readonly<{ title: string; icon: string; variant: ChipVariant }>> = {
  SEARCHING: { title: 'Se está buscando', icon: 'user-search', variant: 'info' },
  PAUSED: { title: 'Búsqueda en pausa', icon: 'pause', variant: 'warning' },
  ENDED: { title: 'La búsqueda terminó', icon: 'flag', variant: 'neutral' },
};

export function familyClock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

/** «hoy 07:00», «mañana 07:00» o «el 12 dic a las 07:00». */
export function familyWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(date) - day(now)) / 86_400_000);
  if (diff === 0) return `hoy a las ${familyClock(iso)}`;
  if (diff === 1) return `mañana a las ${familyClock(iso)}`;
  if (diff === -1) return `ayer a las ${familyClock(iso)}`;
  return `el ${date.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })} a las ${familyClock(iso)}`;
}

/** «12 personas de 2 cuerpos en terreno», «Nadie en terreno en este momento». */
export function familyInFieldText(inField: PublicFamilyLink['inField']): string {
  if (!inField.people) return 'Nadie en terreno en este momento.';
  const people = `${inField.people} ${inField.people === 1 ? 'persona' : 'personas'}`;
  const tenants = inField.tenants > 1 ? ` de ${inField.tenants} cuerpos de bomberos` : '';
  return `${people}${tenants} en terreno.`;
}

/** «3 vistas · última 14:05» o «Sin abrir todavía». */
export function familyViewsText(link: FamilyLink): string {
  if (!link.views) return 'Sin abrir todavía';
  return `${link.views} ${link.views === 1 ? 'vista' : 'vistas'}${link.lastViewedAt ? ' · última ' + familyClock(link.lastViewedAt) : ''}`;
}

/**
 * La hora de retomar a partir de «07:00»: hoy si todavía no pasa, si no, mañana. `null` si el campo está vacío o mal
 * escrito.
 */
export function resumesAtFromClock(value: string, now: Date = new Date()): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at.toISOString();
}

/** El error de una acción en lenguaje humano. */
export function familyLinkErrorText(error: unknown, fallback: string): string {
  const { status, code } = readApiError(error);
  if (status === 0 || status === -1) return 'No hay conexión. Inténtalo de nuevo.';
  switch (code) {
    case 'TOO_MANY_FAMILY_LINKS':
      return `Ya hay ${MAX_ACTIVE_FAMILY_LINKS} enlaces activos. Revoca uno para crear otro.`;
    case 'INCIDENT_CLOSED':
      return 'La búsqueda ya está cerrada: no se pueden crear enlaces nuevos.';
    case 'NOT_A_SEARCH':
      return 'Esta emergencia no es una búsqueda de personas.';
    case 'NOT_COMMANDER':
      return 'Solo la central o quien tiene el mando puede hacerlo.';
    default:
      return fallback;
  }
}
