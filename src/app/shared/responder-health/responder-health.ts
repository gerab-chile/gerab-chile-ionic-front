import {
  HighImpactReason,
  HighImpactResponseDto,
  MyRehabRecordResponseDto,
  MyWellbeingOfferResponseDto,
  RehabEventResultResponseDto,
  RehabEventType,
  RehabNotifyTarget,
  RehabOutcome,
  RehabReturnFailure,
  RehabSettingsResponseDto,
  RehabSettingsValuesResponseDto,
  RehabVitalsReadingResponseDto,
  RehabVitalsResponseDto,
  ResponderHealthPersonResponseDto,
  ResponderHealthReportResponseDto,
  ResponderHealthResponseDto,
  ResponderHealthSettingsChangeResponseDto,
  ResponderRehabResponseDto,
  WellbeingOfferResponseDto,
  WellbeingRecipients,
  WellbeingRequestResponseDto,
  WellbeingRequestStatus,
  WellbeingResponse,
  WellbeingSettingsResponseDto,
  WorkState,
} from 'src/app/core/api/operations/models';

export type { HighImpactReason, RehabEventType, RehabNotifyTarget, RehabOutcome, RehabReturnFailure, WellbeingRecipients, WellbeingRequestStatus, WellbeingResponse, WorkState };
export type ResponderHealth = Readonly<ResponderHealthResponseDto>;
export type ResponderHealthPerson = Readonly<ResponderHealthPersonResponseDto>;
export type ResponderRehab = Readonly<ResponderRehabResponseDto>;
export type RehabVitals = Readonly<RehabVitalsResponseDto>;
export type RehabVitalsReading = Readonly<RehabVitalsReadingResponseDto>;
export type RehabSettingsValues = Readonly<RehabSettingsValuesResponseDto>;
export type RehabSettings = Readonly<RehabSettingsResponseDto>;
export type WellbeingSettings = Readonly<WellbeingSettingsResponseDto>;
export type HighImpact = Readonly<HighImpactResponseDto>;
export type WellbeingOffer = Readonly<WellbeingOfferResponseDto>;
export type MyWellbeingOffer = Readonly<MyWellbeingOfferResponseDto>;
export type MyRehabRecord = Readonly<MyRehabRecordResponseDto>;
export type WellbeingRequest = Readonly<WellbeingRequestResponseDto>;
export type ResponderHealthReport = Readonly<ResponderHealthReportResponseDto>;
export type ResponderHealthSettingsChange = Readonly<ResponderHealthSettingsChangeResponseDto>;
export type RehabEventResult = Readonly<RehabEventResultResponseDto>;

/** Los signos que se toman (contrato 70, sección 3), con su rango fisiológico. */
export type VitalsInput = Readonly<{ pulseBpm?: number | null; systolic?: number | null; diastolic?: number | null; temperatureC?: number | null; spo2?: number | null; respiratoryRate?: number | null }>;
export type VitalKey = keyof VitalsInput;
export const VITAL_RANGES: Readonly<Record<VitalKey, readonly [number, number]>> = {
  pulseBpm: [30, 220],
  systolic: [60, 260],
  diastolic: [30, 160],
  temperatureC: [33, 43],
  spo2: [50, 100],
  respiratoryRate: [4, 60],
};
export const VITAL_KEYS = Object.keys(VITAL_RANGES) as VitalKey[];
export const VITAL_LABELS: Readonly<Record<VitalKey, string>> = {
  pulseBpm: 'Pulso',
  systolic: 'Presión sistólica',
  diastolic: 'Presión diastólica',
  temperatureC: 'Temperatura',
  spo2: 'Saturación',
  respiratoryRate: 'Respiración',
};
export const REHAB_NOTE_MAX = 200;
export const REHAB_ML = [50, 3000] as const;

/** Lo que se manda por la cola (sin `id` ni `occurredAt`, que pone la cola). */
export type RehabEventInput =
  | Readonly<{ type: 'REHAB_ENTERED'; rehab: Readonly<{ id: string; firefighterId: string; markId?: string | null }> }>
  | Readonly<{ type: 'REHAB_VITALS'; rehab: Readonly<{ rehabId: string; vitals: VitalsInput; note?: string | null }> }>
  | Readonly<{ type: 'REHAB_HYDRATED'; rehab: Readonly<{ rehabId: string; ml?: number | null }> }>
  | Readonly<{ type: 'REHAB_EXITED'; rehab: Readonly<{ rehabId: string; outcome: RehabOutcome; override?: boolean; note?: string | null }> }>
  | Readonly<{ type: 'REHAB_LEAD_SET'; rehab: Readonly<{ firefighterId: string | null }> }>;
export type RehabEvent = RehabEventInput & Readonly<{ id: string; occurredAt: string }>;
/** Lo que sigue en la cola de este equipo, para mostrarlo encima de lo del backend. */
export type PendingRehabEvent = Readonly<{ incidentId: string; event: RehabEvent; firefighterId: string | null }>;

export const REHAB_EVENT_LABELS: Readonly<Record<RehabEventType, string>> = {
  REHAB_ENTERED: 'Enviar a rehabilitación',
  REHAB_VITALS: 'Signos',
  REHAB_HYDRATED: 'Hidratación',
  REHAB_EXITED: 'Salida de rehabilitación',
  REHAB_LEAD_SET: 'Encargado de rehabilitación',
};

/** Los rechazos de los eventos `REHAB_*` (sección 3), en lenguaje humano. */
export const REHAB_REJECTION_LABELS: Readonly<Record<string, string>> = {
  REHAB_DISABLED: 'La rehabilitación no está activa en esta emergencia.',
  REHAB_LEAD_DISABLED: 'El cuerpo no usa encargado de rehabilitación.',
  PERSON_NOT_IN_INCIDENT: 'Esa persona no tenía asistencia en la emergencia a esa hora.',
  REHAB_ALREADY_OPEN: 'Esa persona ya estaba en rehabilitación.',
  REHAB_NOT_FOUND: 'Esa rehabilitación no existe.',
  REHAB_CLOSED: 'Esa persona ya había salido de rehabilitación.',
  REHAB_MARK_INVALID: 'El lugar de rehabilitación ya no está en el mapa.',
  RETURN_RULE_NOT_MET: 'No cumple la regla del cuerpo para volver a la línea.',
  OVERRIDE_NOTE_REQUIRED: 'Para forzar el regreso hace falta una nota.',
  INVALID_VITALS: 'Un signo está fuera de rango. Revísalo y vuelve a tomarlo.',
  INVALID_REHAB_FIELDS: 'Faltaban datos o un texto era muy largo.',
  NOT_REHAB_LEAD: 'No eras el encargado de rehabilitación a esa hora.',
  NOT_COMMANDER: 'No estabas a cargo a esa hora.',
  NOT_COMMAND_POST: 'Se marcó fuera de la sesión de la tablet de mando.',
  FIREFIGHTER_NOT_LINKED: 'Tu cuenta no está ligada a un voluntario.',
  INCIDENT_CLOSED: 'La emergencia ya está cerrada.',
  INVALID_OCCURRED_AT: 'La hora del equipo no calza. Revisa la fecha y hora.',
  ID_CONFLICT: 'Se repitió un identificador. Vuelve a marcarlo.',
};

export const RETURN_FAILURE_LABELS: Readonly<Record<RehabReturnFailure, string>> = {
  REST: 'falta descanso',
  NO_VITALS: 'faltan signos después del descanso',
  PULSE: 'pulso',
  TEMPERATURE: 'temperatura',
  SYSTOLIC: 'presión sistólica',
  DIASTOLIC: 'presión diastólica',
  SPO2: 'saturación',
};

export const OUTCOME_LABELS: Readonly<Record<RehabOutcome, string>> = { RETURNED: 'Volvió a la línea', RELEASED: 'Se retiró por hoy', TO_EMS: 'A atención (SAMU)' };

export const HIGH_IMPACT_REASON_LABELS: Readonly<Record<HighImpactReason, string>> = {
  FATALITY: 'Persona fallecida',
  CHILD: 'Niño o niña afectado',
  FIREFIGHTER_INJURED: 'Bombero herido',
  MAYDAY: 'MAYDAY',
  MASS_CASUALTY: 'Víctimas múltiples',
  OTHER: 'Otro motivo',
};
/** Los motivos que se calculan solos (los que el cuerpo puede activar). */
export const AUTOMATIC_REASONS: readonly HighImpactReason[] = ['FATALITY', 'FIREFIGHTER_INJURED', 'MAYDAY', 'MASS_CASUALTY'];
/** Los que se marcan a mano. */
export const MANUAL_REASONS: readonly HighImpactReason[] = ['FATALITY', 'CHILD', 'FIREFIGHTER_INJURED', 'MAYDAY', 'MASS_CASUALTY', 'OTHER'];
export const HIGH_IMPACT_ORDER: readonly HighImpactReason[] = ['FATALITY', 'CHILD', 'FIREFIGHTER_INJURED', 'MAYDAY', 'MASS_CASUALTY', 'OTHER'];

export const NOTIFY_TARGET_LABELS: Readonly<Record<RehabNotifyTarget, string>> = {
  COMMANDER: 'Quien está a cargo',
  COMMAND_POST: 'Tablet de mando (en pantalla)',
  SECTOR_CHIEF: 'Jefe del sector',
  SAFETY_OFFICER: 'Oficial de seguridad',
  DISPATCH_CENTER: 'Central de alarmas',
};
export const RECIPIENTS_LABELS: Readonly<Record<WellbeingRecipients, string>> = { ALL_ATTENDANCE: 'Toda la asistencia de la emergencia', IN_ZONE: 'Solo quienes estuvieron en zona' };
export const REQUEST_STATUS_LABELS: Readonly<Record<WellbeingRequestStatus, string>> = { OPEN: 'Por llamar', ATTENDED: 'Atendida', WITHDRAWN: 'Retirada' };

export const REHAB_SETTING_RANGES = {
  workLimitMinutes: [20, 90],
  warnBeforeMinutes: [0, 20],
  cylindersBeforeRehab: [1, 4],
  minRestMinutes: [5, 30],
  pulseBelow: [80, 140],
  temperatureBelowC: [37, 39.5],
  systolicBelow: [120, 200],
  diastolicBelow: [80, 120],
  spo2AtLeast: [85, 99],
} as const;
export const WELLBEING_LIMITS = { offerWindowDays: [1, 14], message: 600, session: 200, supportName: 120, supportPhone: 30, otherText: 200 } as const;

// ------------------------------------------------------------------ el reloj (el mismo de `rules/responder-health.ts`)

const MINUTE = 60_000;

/** Cómo se lee cada estado: con texto e ícono, nunca solo por el color. */
export const WORK_STATE_INFO: Readonly<Record<WorkState, Readonly<{ label: string; icon: string; tone: 'success' | 'warning' | 'critical' | 'info' }>>> = {
  OK: { label: 'Bien', icon: 'circle-check', tone: 'success' },
  ROTATE_SOON: { label: 'Rotar pronto', icon: 'clock', tone: 'warning' },
  ROTATE_NOW: { label: 'Rotar ahora', icon: 'triangle-alert', tone: 'critical' },
  IN_REHAB: { label: 'Descansando', icon: 'coffee', tone: 'info' },
  CANNOT_RETURN: { label: 'No vuelve a la línea', icon: 'heart-off', tone: 'critical' },
};

/** Cada persona con el reloj corriendo en el equipo (el backend lo calcula al leer; aquí sigue cada minuto). */
export type HealthRow = Readonly<{
  person: ResponderHealthPerson;
  workMinutes: number;
  state: WorkState;
  rotateInMinutes: number | null;
  restMinutes: number | null;
  /** Lo que todavía no llega al backend. */
  pending: boolean;
}>;

/**
 * El estado de una persona a `now`. El backend entrega los minutos a la hora de la lectura (`fetchedAt`): si sigue en la
 * línea y la emergencia no está cerrada, el reloj sigue. Con la persona en rehabilitación y la regla evaluada con
 * signos, `CANNOT_RETURN` sale solo cuando falla un signo (no por falta de descanso).
 */
export function healthRow(person: ResponderHealthPerson, settings: RehabSettingsValues, now: number, fetchedAt: number, frozenAt: string | null, pending = false): HealthRow {
  const end = frozenAt ? Math.min(now, Date.parse(frozenAt)) : now;
  if (person.rehab && !person.rehab.exitedAt) {
    const restMinutes = Math.max(0, Math.floor((end - Date.parse(person.rehab.enteredAt)) / MINUTE));
    const check = person.rehab.returnCheck ? localReturnCheck(person.rehab, settings, end) : null;
    const cannot = person.workState === 'CANNOT_RETURN' || !!check?.failing.some(isVitalFailure);
    return { person, workMinutes: person.workMinutes, state: cannot ? 'CANNOT_RETURN' : 'IN_REHAB', rotateInMinutes: null, restMinutes, pending };
  }
  const running = person.workSince && !frozenAt ? Math.max(0, Math.floor((end - fetchedAt) / MINUTE)) : 0;
  const workMinutes = person.workMinutes + running;
  const { state, rotateInMinutes } = workState(workMinutes, person.cylinders, settings);
  return { person, workMinutes, state, rotateInMinutes, restMinutes: null, pending };
}

export function workState(workMinutes: number, cylinders: number, settings: Pick<RehabSettingsValues, 'workLimitMinutes' | 'warnBeforeMinutes' | 'cylindersBeforeRehab'>): Readonly<{ state: WorkState; rotateInMinutes: number | null }> {
  if (workMinutes >= settings.workLimitMinutes || cylinders >= settings.cylindersBeforeRehab) return { state: 'ROTATE_NOW', rotateInMinutes: 0 };
  if (settings.warnBeforeMinutes > 0 && workMinutes >= settings.workLimitMinutes - settings.warnBeforeMinutes) return { state: 'ROTATE_SOON', rotateInMinutes: settings.workLimitMinutes - workMinutes };
  return { state: 'OK', rotateInMinutes: null };
}

export const isVitalFailure = (failure: RehabReturnFailure): boolean => failure !== 'REST' && failure !== 'NO_VITALS';

/** La regla para volver (sección 2): los últimos signos tomados después del descanso mínimo. */
export function localReturnCheck(rehab: Pick<ResponderRehab, 'enteredAt' | 'vitals'>, settings: Pick<RehabSettingsValues, 'minRestMinutes' | 'returnRule'>, at: number): Readonly<{ ok: boolean; failing: RehabReturnFailure[] }> {
  const entered = Date.parse(rehab.enteredAt);
  const result = (failing: RehabReturnFailure[]) => ({ ok: failing.length === 0, failing });
  if (at - entered < settings.minRestMinutes * MINUTE) return result(['REST']);
  const from = entered + settings.minRestMinutes * MINUTE;
  const after = (rehab.vitals ?? []).filter((reading) => reading.at && Date.parse(reading.at) >= from && Date.parse(reading.at) <= at);
  if (!after.length) return result(['NO_VITALS']);
  const last = lastOf(after);
  const rule = settings.returnRule;
  const failing: RehabReturnFailure[] = [];
  if (typeof last.pulseBpm === 'number' && !(last.pulseBpm < rule.pulseBelow)) failing.push('PULSE');
  if (typeof last.temperatureC === 'number' && !(last.temperatureC < rule.temperatureBelowC)) failing.push('TEMPERATURE');
  if (typeof last.systolic === 'number' && !(last.systolic < rule.systolicBelow)) failing.push('SYSTOLIC');
  if (typeof last.diastolic === 'number' && !(last.diastolic < rule.diastolicBelow)) failing.push('DIASTOLIC');
  if (typeof last.spo2 === 'number' && !(last.spo2 >= rule.spo2AtLeast)) failing.push('SPO2');
  return result(failing);
}

/** El último valor de cada signo. */
export function lastOf(readings: readonly (VitalsInput & { at?: string | null })[]): VitalsInput & { at: string | null } {
  const out: Record<string, number | string | null> = { at: null };
  for (const reading of [...readings].sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))) {
    for (const key of VITAL_KEYS) if (reading[key] !== null && reading[key] !== undefined) out[key] = reading[key] as number;
    out['at'] = reading.at ?? null;
  }
  return out as VitalsInput & { at: string | null };
}

/** El campo fuera de rango o `vitals` si no hay ninguno; `null` si sirve (sección 3). */
export function vitalsError(vitals: VitalsInput): VitalKey | 'vitals' | null {
  const present = VITAL_KEYS.filter((key) => vitals[key] !== null && vitals[key] !== undefined);
  if (!present.length) return 'vitals';
  for (const key of present) {
    const value = vitals[key] as number;
    const [min, max] = VITAL_RANGES[key];
    if (!Number.isFinite(value) || value < min || value > max || (key !== 'temperatureC' && !Number.isInteger(value))) return key;
  }
  if (typeof vitals.systolic === 'number' && typeof vitals.diastolic === 'number' && vitals.diastolic >= vitals.systolic) return 'diastolic';
  return null;
}

/** Lo que sigue en la cola, encima de la lista del backend: se ve al tiro, también sin señal. */
export function applyPendingRehab(data: ResponderHealth, pending: readonly PendingRehabEvent[], minRestMinutes: number): ResponderHealth {
  if (!pending.length) return data;
  let people = [...data.people];
  let rehabLead = data.rehabLead;
  const byRehab = (rehabId: string) => people.findIndex((person) => person.rehab?.id === rehabId);
  for (const { event } of [...pending].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))) {
    switch (event.type) {
      case 'REHAB_ENTERED': {
        const index = people.findIndex((person) => person.firefighterId === event.rehab.firefighterId);
        if (index < 0 || (people[index]!.rehab && !people[index]!.rehab!.exitedAt)) break;
        const rehab: ResponderRehab = {
          id: event.rehab.id,
          enteredAt: event.occurredAt,
          exitedAt: null,
          markId: event.rehab.markId ?? null,
          outcome: null,
          restMinutes: 0,
          hydratedAt: null,
          hydratedMl: null,
          returnCheck: data.canSeeVitals ? { ok: false, failing: ['REST'] } : null,
          ...(data.canSeeVitals ? { vitals: [], firstVitals: null, lastVitals: null } : {}),
        };
        people[index] = { ...people[index]!, rehab, workState: 'IN_REHAB', rotateInMinutes: null, restSince: event.occurredAt };
        break;
      }
      case 'REHAB_VITALS': {
        const index = byRehab(event.rehab.rehabId);
        const rehab = people[index]?.rehab;
        if (!rehab) break;
        const reading: RehabVitalsReading = { id: event.id, at: event.occurredAt, note: event.rehab.note ?? null, recordedBy: 'Tú', ...event.rehab.vitals };
        const vitals = [...(rehab.vitals ?? []), reading];
        people[index] = { ...people[index]!, rehab: { ...rehab, vitals, firstVitals: rehab.firstVitals ?? { at: event.occurredAt, ...event.rehab.vitals }, lastVitals: lastOf(vitals) } };
        break;
      }
      case 'REHAB_HYDRATED': {
        const index = byRehab(event.rehab.rehabId);
        const rehab = people[index]?.rehab;
        if (!rehab) break;
        people[index] = { ...people[index]!, rehab: { ...rehab, hydratedAt: event.occurredAt, hydratedMl: (rehab.hydratedMl ?? 0) + (event.rehab.ml ?? 0) || rehab.hydratedMl } };
        break;
      }
      case 'REHAB_EXITED': {
        const index = byRehab(event.rehab.rehabId);
        const person = people[index];
        if (!person?.rehab) break;
        if (event.rehab.outcome !== 'RETURNED') {
          people = people.filter((_, i) => i !== index);
          break;
        }
        const rested = Date.parse(event.occurredAt) - Date.parse(person.rehab.enteredAt) >= minRestMinutes * MINUTE;
        people[index] = { ...person, rehab: null, restSince: null, workState: 'OK', cylinders: rested ? 0 : person.cylinders, workMinutes: rested ? 0 : person.workMinutes, workSince: rested ? event.occurredAt : person.workSince };
        break;
      }
      case 'REHAB_LEAD_SET': {
        const id = event.rehab.firefighterId;
        const person = id ? data.people.find((candidate) => candidate.firefighterId === id) : null;
        rehabLead = id ? { firefighterId: id, name: person?.name ?? rehabLead?.name ?? 'Encargado', since: event.occurredAt } : null;
        break;
      }
    }
  }
  return { ...data, people, rehabLead };
}

// ------------------------------------------------------------------ textos

export const decimal = (value: number): string => value.toFixed(1).replace('.', ',');

/** «Pulso 128 → 104 · presión 135/85 · temp. 37,6 °C · sat. 97 % · hidratado 03:52». */
export function vitalsLine(rehab: ResponderRehab, clock: (iso: string) => string): string {
  const first = rehab.firstVitals;
  const last = rehab.lastVitals;
  const parts: string[] = [];
  if (last?.pulseBpm != null) parts.push(first?.pulseBpm != null && first.pulseBpm !== last.pulseBpm && first.at !== last.at ? `Pulso ${first.pulseBpm} → ${last.pulseBpm}` : `Pulso ${last.pulseBpm}`);
  if (last?.systolic != null && last?.diastolic != null) parts.push(`presión ${last.systolic}/${last.diastolic}`);
  else if (last?.systolic != null) parts.push(`sistólica ${last.systolic}`);
  if (last?.temperatureC != null) parts.push(`temp. ${decimal(last.temperatureC)} °C`);
  if (last?.spo2 != null) parts.push(`sat. ${last.spo2} %`);
  if (last?.respiratoryRate != null) parts.push(`resp. ${last.respiratoryRate}`);
  if (rehab.hydratedAt) parts.push(`hidratado ${clock(rehab.hydratedAt)}`);
  if (!parts.length) return 'Sin signos todavía';
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Lo que dice la columna «Estado»: «Rotar en 6 min», «Descansando 8 min». */
export function stateText(row: HealthRow): string {
  if (row.state === 'ROTATE_SOON' && row.rotateInMinutes !== null) return `Rotar en ${row.rotateInMinutes} min`;
  if (row.state === 'IN_REHAB' && row.restMinutes !== null) return `Descansando · ${row.restMinutes} min`;
  return WORK_STATE_INFO[row.state].label;
}

/** «Ataque interior · B-1» (o «En rehabilitación»). */
export function taskText(person: ResponderHealthPerson): string {
  if (person.rehab && !person.rehab.exitedAt) return 'En rehabilitación';
  return [person.task, person.vehicleCode].filter(Boolean).join(' · ') || 'En zona';
}

/** El orden de la lista: lo que pide acción primero. */
const STATE_ORDER: Record<WorkState, number> = { ROTATE_NOW: 0, CANNOT_RETURN: 1, ROTATE_SOON: 2, IN_REHAB: 3, OK: 4 };
export function sortRows(rows: readonly HealthRow[]): HealthRow[] {
  return [...rows].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || b.workMinutes - a.workMinutes || a.person.name.localeCompare(b.person.name));
}

/** El número de la pestaña «Salud · 2»: quien tiene que rotar o no puede volver. */
export function healthAlerts(rows: readonly HealthRow[]): number {
  return rows.filter((row) => row.state === 'ROTATE_NOW' || row.state === 'CANNOT_RETURN').length;
}

export function reasonText(item: Readonly<{ reason: HighImpactReason; text: string | null }>): string {
  return item.reason === 'OTHER' && item.text ? item.text : HIGH_IMPACT_REASON_LABELS[item.reason];
}
