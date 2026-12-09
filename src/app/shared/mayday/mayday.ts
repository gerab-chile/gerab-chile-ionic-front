import {
  MaydayFieldsRequestDto,
  MaydayOutcome,
  MaydayPersonResponseDto,
  MaydayRequestDto,
  MaydayResponseDto,
  MaydaySituation,
} from 'src/app/core/api/operations/models';
import { duration } from 'src/app/modules/dispatch/data-access/dispatch-labels';

export type { MaydayOutcome, MaydaySituation };
export type Mayday = Readonly<MaydayResponseDto>;
export type MaydayPerson = Readonly<MaydayPersonResponseDto>;
export type MaydayInput = Readonly<MaydayRequestDto>;
export type MaydayFields = Readonly<MaydayFieldsRequestDto>;

/**
 * Lo que se toca en un MAYDAY (contrato 36). Sale por el lote del oficial o de la tablet con su id y su hora real,
 * también sin señal; la central usa sus dos rutas (solo declarar, actualizar y ubicado). Enviar al equipo de rescate y
 * cerrar son del mando.
 */
export type MaydayEventInput =
  | Readonly<{ type: 'MAYDAY_DECLARED'; mayday: MaydayInput }>
  // Contrato 53: también nombra unidades externas (`externalUnitIds`, en el evento).
  | Readonly<{ type: 'MAYDAY_UPDATED'; maydayId: string; maydayFields: MaydayFields; externalUnitIds?: string[] }>
  | Readonly<{ type: 'MAYDAY_LOCATED'; maydayId: string; firefighterId?: string }>
  | Readonly<{ type: 'MAYDAY_RESCUE_SENT'; maydayId: string; rescueDispatchIds: string[] }>
  | Readonly<{ type: 'MAYDAY_RESOLVED'; maydayId: string; outcome: MaydayOutcome; note?: string }>;

export type PendingMaydayEvent = Readonly<{ id: string; occurredAt: string; event: MaydayEventInput }>;

export const MAYDAY_EVENT_TYPES = new Set<string>(['MAYDAY_DECLARED', 'MAYDAY_UPDATED', 'MAYDAY_LOCATED', 'MAYDAY_RESCUE_SENT', 'MAYDAY_RESOLVED']);

export const MAYDAY_SITUATIONS: readonly Readonly<{ situation: MaydaySituation; label: string; icon: string }>[] = [
  { situation: 'TRAPPED', label: 'Atrapado', icon: 'lock' },
  { situation: 'LOST', label: 'Desorientado', icon: 'circle-dashed' },
  { situation: 'AIR', label: 'Sin aire o falla del equipo', icon: 'gauge' },
  { situation: 'INJURED', label: 'Lesionado', icon: 'square-plus' },
  { situation: 'COLLAPSE', label: 'Derrumbe', icon: 'triangle-alert' },
  { situation: 'FALL', label: 'Caída', icon: 'arrow-up' },
  { situation: 'OTHER', label: 'Otra', icon: 'pencil' },
];
export const SITUATION_LABELS = Object.fromEntries(MAYDAY_SITUATIONS.map((item) => [item.situation, item.label])) as Record<MaydaySituation, string>;

export const MAYDAY_OUTCOMES: readonly Readonly<{ outcome: MaydayOutcome; label: string; icon: string }>[] = [
  { outcome: 'RESCUED', label: 'Rescatado', icon: 'heart' },
  { outcome: 'SELF_EXITED', label: 'Salió por sus medios', icon: 'log-out' },
  { outcome: 'FALSE_ALARM', label: 'Falsa alarma', icon: 'x' },
];
export const OUTCOME_LABELS = Object.fromEntries(MAYDAY_OUTCOMES.map((item) => [item.outcome, item.label])) as Record<MaydayOutcome, string>;

export const MAYDAY_ACCESSES = ['Acceso A', 'Acceso B', 'Acceso C', 'Acceso D'];
export const MAYDAY_FLOORS = ['Subterráneo', '1er piso', '2º piso', '3er piso', 'Techo'];
export const MAYDAY_SECTORS = ['A', 'B', 'C', 'D'];

export const MAYDAY_REJECTION_LABELS: Record<string, string> = {
  MAYDAY_NOT_FOUND: 'ese MAYDAY no existe',
  MAYDAY_CLOSED: 'ese MAYDAY ya terminó',
  INVALID_MAYDAY_FIELDS: 'faltaban datos o un texto era muy largo',
};

export const MAYDAY_WARNING_LABELS: Record<string, string> = {
  ALREADY_IN_MAYDAY: 'Esa persona ya estaba en un MAYDAY activo: lo marcado se sumó a ese.',
  NOT_IN_INCIDENT: 'Esa persona no tiene asistencia en la emergencia. Quedó en el MAYDAY igual.',
  OUT_OF_ORDER: 'Llegó un cambio más nuevo antes: quedó en la bitácora sin cambiar los datos.',
};

/** «J. Soto (B-1)», «J. Soto (B-1) y R. Vega (B-1)», «1 bombero sin identificar». */
export function maydayWho(mayday: Pick<Mayday, 'people' | 'unknownCount'>): string {
  const names = mayday.people.map((person) => `${person.name}${person.vehicleCode ? ' (' + person.vehicleCode + ')' : ''}`);
  if (mayday.unknownCount) names.push(mayday.unknownCount === 1 ? '1 bombero sin identificar' : `${mayday.unknownCount} bomberos sin identificar`);
  if (!names.length) return 'Bombero sin identificar';
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

/** «acceso A, 2º piso, sector C». */
export function maydayWhere(mayday: Pick<Mayday, 'access' | 'floor' | 'sector'>): string | null {
  const parts = [mayday.access, mayday.floor, mayday.sector ? `sector ${mayday.sector}` : null].filter((part): part is string => !!part);
  return parts.length ? parts.join(', ') : null;
}

/** «J. Soto (B-1) · atrapado». */
export function maydayTitle(mayday: Mayday): string {
  return [maydayWho(mayday), mayday.situation ? SITUATION_LABELS[mayday.situation].toLowerCase() : null].filter(Boolean).join(' · ');
}

/** «Acceso A, 2º piso · equipo de rescate: Q-1». */
export function maydayDetail(mayday: Mayday): string | null {
  const where = maydayWhere(mayday);
  const parts = [
    // Contrato 58: el SOS del propio voluntario.
    mayday.source === 'SELF' ? 'Desde su celular' : null,
    where ? where[0]!.toUpperCase() + where.slice(1) : null,
    mayday.rescue.length ? `equipo de rescate: ${mayday.rescue.map((item) => item.vehicleCode).join(', ')}` : 'sin equipo de rescate enviado'];
  return parts.filter(Boolean).join(' · ') || null;
}

/** «1:20» (minutos y segundos) desde la declaración; desde la hora, «1:05:20». */
export function maydayElapsed(mayday: Pick<Mayday, 'declaredAt'>, now: Date): string {
  const long = now.getTime() - Date.parse(mayday.declaredAt) >= 3_600_000;
  return long ? duration(mayday.declaredAt, now, true).replace(/^0/, '') : duration(mayday.declaredAt, now, false);
}

export function activeMaydays(maydays: readonly Mayday[]): readonly Mayday[] {
  return maydays.filter((mayday) => mayday.status === 'ACTIVE');
}

/** El MAYDAY que sigue al de `id`: el mismo, o el activo al que se sumó (`aliases`, o alguien en común). */
export function findMayday(maydays: readonly Mayday[], id: string, aliases: Readonly<Record<string, string>> = {}, firefighterIds: readonly string[] = []): Mayday | null {
  const target = aliases[id] ?? id;
  return (
    maydays.find((mayday) => mayday.id === target) ??
    (firefighterIds.length ? (maydays.find((mayday) => mayday.status === 'ACTIVE' && mayday.people.some((person) => firefighterIds.includes(person.firefighterId))) ?? null) : null)
  );
}

type PersonOf = (firefighterId: string) => Readonly<{ name: string; vehicleCode: string | null }> | null;
type VehicleOf = (dispatchId: string) => string | null;

/**
 * Lo marcado en este equipo que la lectura todavía no trae, encima de ella: el MAYDAY aparece al instante, también
 * sin señal. Un MAYDAY con alguien que ya está en otro activo se suma a ese, como hace el backend.
 */
export function applyPendingMaydays(
  maydays: readonly Mayday[],
  pending: readonly PendingMaydayEvent[],
  author: string | null,
  personOf: PersonOf,
  vehicleOf: VehicleOf,
  // Contrato 53: la sigla de una unidad externa sumada desde este equipo, para verla al instante.
  externalOf: (externalUnitId: string) => string | null = () => null,
): readonly Mayday[] {
  let list = [...maydays];
  const alias = new Map<string, string>();
  const person = (firefighterId: string, at: string): MaydayPerson => {
    const found = personOf(firefighterId);
    return { firefighterId, name: found?.name ?? 'Bombero', vehicleCode: found?.vehicleCode ?? null, located: false, locatedAt: null, addedAt: at };
  };
  const patch = (mayday: Mayday, fields: MaydayFields, at: string): Mayday => {
    const removed = new Set(fields.removedFirefighterIds ?? []);
    const added = (fields.firefighterIds ?? []).filter((id) => !mayday.people.some((item) => item.firefighterId === id)).map((id) => person(id, at));
    return {
      ...mayday,
      people: [...mayday.people.filter((item) => !removed.has(item.firefighterId)), ...added],
      unknownCount: fields.unknownCount ?? mayday.unknownCount,
      situation: fields.situation !== undefined ? fields.situation : mayday.situation,
      access: fields.access !== undefined ? fields.access : mayday.access,
      floor: fields.floor !== undefined ? fields.floor : mayday.floor,
      sector: fields.sector !== undefined ? fields.sector : mayday.sector,
      point: fields.point !== undefined ? fields.point : mayday.point,
      note: fields.note !== undefined ? fields.note : mayday.note,
    };
  };
  const update = (id: string, change: (mayday: Mayday) => Mayday) => {
    const target = alias.get(id) ?? id;
    list = list.map((mayday) => (mayday.id === target && mayday.status === 'ACTIVE' ? change(mayday) : mayday));
  };

  for (const { occurredAt: at, event } of [...pending].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    switch (event.type) {
      case 'MAYDAY_DECLARED': {
        const input = event.mayday;
        if (list.some((mayday) => mayday.id === input.id)) break;
        const ids = input.firefighterIds ?? [];
        const existing = ids.length ? list.find((mayday) => mayday.status === 'ACTIVE' && mayday.people.some((item) => ids.includes(item.firefighterId))) : undefined;
        if (existing) {
          alias.set(input.id, existing.id);
          update(existing.id, (mayday) => patch(mayday, { firefighterIds: ids }, at));
          break;
        }
        const created: Mayday = {
          id: input.id,
          status: 'ACTIVE',
          declaredAt: at,
          declaredBy: author,
          source: 'OFFICER',
          people: ids.map((id) => person(id, at)),
          // Contrato 53: las unidades externas se ven cuando el backend las confirma (con su sigla).
          externalUnits: [],
          unknownCount: input.unknownCount ?? 0,
          situation: input.situation ?? null,
          access: input.access ?? null,
          floor: input.floor ?? null,
          sector: input.sector ?? null,
          point: input.point ?? null,
          note: input.note ?? null,
          rescue: [],
          locatedAt: null,
          resolvedAt: null,
          outcome: null,
          resolvedBy: null,
          drill: false,
        };
        list = [created, ...list];
        break;
      }
      case 'MAYDAY_UPDATED':
        update(event.maydayId, (mayday) => {
          const patched = patch(mayday, event.maydayFields, at);
          const added = (event.externalUnitIds ?? [])
            .filter((id) => !(patched.externalUnits ?? []).some((unit) => unit.externalUnitId === id))
            .map((externalUnitId) => ({ externalUnitId, callSign: externalOf(externalUnitId) ?? 'Unidad externa', addedAt: at }));
          return added.length ? { ...patched, externalUnits: [...(patched.externalUnits ?? []), ...added] } : patched;
        });
        break;
      case 'MAYDAY_LOCATED':
        update(event.maydayId, (mayday) => {
          const people = mayday.people.map((item) => (!event.firefighterId || item.firefighterId === event.firefighterId ? { ...item, located: true, locatedAt: item.locatedAt ?? at } : item));
          return { ...mayday, people, locatedAt: people.every((item) => item.located) ? at : mayday.locatedAt };
        });
        break;
      case 'MAYDAY_RESCUE_SENT':
        update(event.maydayId, (mayday) => ({
          ...mayday,
          rescue: [
            ...mayday.rescue,
            ...event.rescueDispatchIds
              .filter((id) => !mayday.rescue.some((item) => item.dispatchId === id))
              .map((dispatchId) => ({ dispatchId, vehicleCode: vehicleOf(dispatchId) ?? '—', sentAt: at, sentBy: author })),
          ],
        }));
        break;
      case 'MAYDAY_RESOLVED':
        update(event.maydayId, (mayday) => ({ ...mayday, status: 'RESOLVED', outcome: event.outcome, resolvedAt: at, resolvedBy: author, note: event.note ?? mayday.note }));
        break;
    }
  }
  return list;
}
