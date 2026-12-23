import type {
  HospitalResponseDto,
  MassCasualtyCountsResponseDto,
  MassCasualtyEventRequestDto,
  MassCasualtyEventResultResponseDto,
  MassCasualtyModeResponseDto,
  MassCasualtyRejectCode,
  MassCasualtyResponseDto,
  MassCasualtyVictimDetailResponseDto,
  MassCasualtyVictimResponseDto,
  StartAnswersResponseDto,
  TriageAreaResponseDto,
  TriageCardBatchResponseDto,
  TriageCardLookupResponseDto,
  TriageCardResponseDto,
  TriageColor,
  VictimLocationRequestDto,
  VictimTransportResponseDto,
} from 'src/app/core/api/operations/models';

/**
 * Víctimas múltiples (T-150 · contrato 68): el modo por emergencia, las tarjetas QR, el triage START sin señal, la vista
 * del mando, los traslados y los hospitales. Aquí van los tipos, los nombres de cada color y las reglas puras (el color
 * START con su motivo y lo pendiente de la cola sobre la lista del backend).
 */
export type { TriageColor };
export type MassCasualty = Readonly<MassCasualtyResponseDto>;
export type MassCasualtyMode = Readonly<MassCasualtyModeResponseDto>;
export type MassCasualtyCounts = Readonly<MassCasualtyCountsResponseDto>;
export type TriageVictim = Readonly<MassCasualtyVictimResponseDto>;
export type TriageVictimDetail = Readonly<MassCasualtyVictimDetailResponseDto>;
export type TriageArea = Readonly<TriageAreaResponseDto>;
export type VictimTransport = Readonly<VictimTransportResponseDto>;
export type VictimLocation = Readonly<VictimLocationRequestDto>;
export type TriageCard = Readonly<TriageCardResponseDto>;
export type TriageCardBatch = Readonly<TriageCardBatchResponseDto>;
export type TriageCardLookup = Readonly<TriageCardLookupResponseDto>;
export type Hospital = Readonly<HospitalResponseDto>;
export type MassCasualtyEvent = Readonly<MassCasualtyEventRequestDto>;
export type MassCasualtyEventResult = Readonly<MassCasualtyEventResultResponseDto>;
export type MassCasualtyRejection = MassCasualtyRejectCode;

/** Las respuestas del START, en el orden del algoritmo. `null` o ausente: no se preguntó. */
export type StartAnswers = Readonly<{ [K in keyof StartAnswersResponseDto]?: boolean | null }>;
export type StartQuestionKey = keyof StartAnswersResponseDto;

/** Cómo se identifica la tarjeta: el QR escaneado o el número escrito a mano. */
export type TriageCardRef = Readonly<{ qr: string } | { number: string }>;

/** El orden de siempre: rojo, amarillo, verde, negro. */
export const TRIAGE_COLORS: readonly TriageColor[] = ['RED', 'YELLOW', 'GREEN', 'BLACK'];

/** El color nunca va solo: siempre con su nombre. */
export const TRIAGE_COLOR_LABELS: Readonly<Record<TriageColor, string>> = { RED: 'Rojo', YELLOW: 'Amarillo', GREEN: 'Verde', BLACK: 'Negro' };
/** «Área roja», «víctima amarilla». */
export const TRIAGE_COLOR_FEMININE: Readonly<Record<TriageColor, string>> = { RED: 'roja', YELLOW: 'amarilla', GREEN: 'verde', BLACK: 'negra' };
/** La prioridad de cada color, para quien no recuerda la tarjeta. */
export const TRIAGE_PRIORITY_LABELS: Readonly<Record<TriageColor, string>> = { RED: 'Inmediato', YELLOW: 'Urgente', GREEN: 'Leve', BLACK: 'Fallecido' };

/** Clases del color (tokens `triage-*`, iguales en claro y noche). El negro lleva borde para verse sobre el fondo de noche. */
export const TRIAGE_COLOR_CLASSES: Readonly<Record<TriageColor, string>> = {
  RED: 'bg-triage-red text-triage-red-foreground',
  YELLOW: 'bg-triage-yellow text-triage-yellow-foreground',
  GREEN: 'bg-triage-green text-triage-green-foreground',
  BLACK: 'bg-triage-black text-triage-black-foreground border border-border',
};
export const TRANSPORTED_CLASSES = 'bg-triage-transported text-triage-transported-foreground';

/** Una pregunta del START: el texto, la ayuda, los dos botones y a dónde lleva cada uno (otra pregunta o un color). */
export type StartStep = Readonly<{
  key: StartQuestionKey;
  question: string;
  help: string;
  yes: string;
  no: string;
}>;
type StartOutcome = Readonly<{ color: TriageColor; reason: string }>;
type StartNext = StartQuestionKey | StartOutcome;

/** Las preguntas de la lámina VictimasTriage, con su ayuda en una línea. */
export const START_STEPS: Readonly<Record<StartQuestionKey, StartStep>> = {
  walks: { key: 'walks', question: '¿Camina?', help: 'Pide a quienes puedan caminar que vayan al área verde.', yes: 'Sí', no: 'No' },
  breathes: { key: 'breathes', question: '¿Respira?', help: 'Mira, escucha y siente durante 10 segundos.', yes: 'Sí', no: 'No' },
  breathesAfterAirway: { key: 'breathesAfterAirway', question: 'Abre la vía aérea. ¿Respira ahora?', help: 'Inclina la cabeza y eleva el mentón.', yes: 'Sí', no: 'No' },
  respiratoryRateOver30: { key: 'respiratoryRateOver30', question: '¿Más de 30 respiraciones por minuto?', help: 'Cuenta durante 15 segundos y multiplica por 4.', yes: 'Más de 30', no: '30 o menos' },
  perfusionDelayed: { key: 'perfusionDelayed', question: '¿Llenado capilar sobre 2 segundos o sin pulso radial?', help: 'Presiona la uña y cuenta cuánto tarda en volver el color.', yes: 'Sí', no: 'No' },
  obeysCommands: { key: 'obeysCommands', question: '¿Obedece órdenes simples?', help: '«Apriete mi mano», «abra los ojos».', yes: 'Sí', no: 'No' },
};

/** El árbol START (el mismo `startColor` del backend): por cada pregunta, a dónde lleva el sí y el no. */
const START_TREE: Readonly<Record<StartQuestionKey, Readonly<{ yes: StartNext; no: StartNext }>>> = {
  walks: { yes: { color: 'GREEN', reason: 'Camina por sus propios medios.' }, no: 'breathes' },
  breathes: { yes: 'respiratoryRateOver30', no: 'breathesAfterAirway' },
  breathesAfterAirway: { yes: { color: 'RED', reason: 'Respira solo tras abrir la vía aérea.' }, no: { color: 'BLACK', reason: 'No respira tras abrir la vía aérea.' } },
  respiratoryRateOver30: { yes: { color: 'RED', reason: 'Respiración sobre 30 por minuto.' }, no: 'perfusionDelayed' },
  perfusionDelayed: { yes: { color: 'RED', reason: 'Mala perfusión.' }, no: 'obeysCommands' },
  obeysCommands: { yes: { color: 'YELLOW', reason: 'Respira, perfunde y obedece; no camina.' }, no: { color: 'RED', reason: 'No obedece órdenes simples.' } },
};

export const START_FIRST: StartQuestionKey = 'walks';

/**
 * Recorre el START con las respuestas: la pregunta que falta (`next`) o el color con su motivo. Con respuestas
 * incompletas no hay color propuesto, igual que en el backend (`proposedColor: null`).
 */
export function startWalk(answers: StartAnswers): Readonly<{ next: StartQuestionKey; asked: readonly StartQuestionKey[] } | { result: StartOutcome; asked: readonly StartQuestionKey[] }> {
  const asked: StartQuestionKey[] = [];
  let key: StartQuestionKey = START_FIRST;
  for (;;) {
    const answer = answers[key];
    if (answer === true || answer === false) {
      asked.push(key);
      const next = START_TREE[key][answer ? 'yes' : 'no'];
      if (typeof next !== 'string') return { result: next, asked };
      key = next;
    } else {
      return { next: key, asked };
    }
  }
}

/** El color START propuesto, o `null` con respuestas incompletas. */
export function startColor(answers: StartAnswers): TriageColor | null {
  const walk = startWalk(answers);
  return 'result' in walk ? walk.result.color : null;
}

/** El motivo del color propuesto («Mala perfusión.»), o `null`. */
export function startReason(answers: StartAnswers): string | null {
  const walk = startWalk(answers);
  return 'result' in walk ? walk.result.reason : null;
}

/** Solo las respuestas del camino recorrido: si se cambió una respuesta anterior, las de otra rama se descartan. */
export function trimAnswers(answers: StartAnswers): StartAnswers {
  const { asked } = startWalk(answers);
  return Object.fromEntries(asked.map((key) => [key, answers[key]]));
}

/** Lo que lee la cámara: un QR de tarjeta del cuerpo empieza con `GERAB-T:`. */
export const TRIAGE_CARD_PREFIX = 'GERAB-T:';
export function isTriageCardQr(value: string): boolean {
  return value.trim().startsWith(TRIAGE_CARD_PREFIX);
}

/** «54», «t54», «T-0054» → «T-0054». `null` si no es un número de tarjeta. */
export function normalizeCardNumber(value: string): string | null {
  const digits = value.trim().toUpperCase().replace(/^T-?/, '');
  if (!/^\d{1,7}$/.test(digits)) return null;
  return `T-${digits.padStart(4, '0')}`;
}

/** El estado de una víctima en la lista: «Por trasladar», «En el lugar» (negro) o «Trasladada · Hospital · M-12 · 14:31». */
export function victimStatusText(victim: Pick<TriageVictim, 'color' | 'status' | 'transport'>, clock: (iso: string) => string): string {
  if (victim.status === 'TRANSPORTED' && victim.transport) {
    const t = victim.transport;
    return `Trasladada · ${t.hospitalName} · ${t.ambulance} · ${clock(t.departedAt)}`;
  }
  return victim.color === 'BLACK' ? 'En el lugar' : 'Por trasladar';
}

/** Los textos de cada rechazo del lote, en lenguaje humano. */
export const MASS_CASUALTY_REJECTION_TEXT: Readonly<Record<string, string>> = {
  MASS_CASUALTY_NOT_ACTIVE: 'el modo víctimas múltiples no estaba activo a esa hora.',
  INCIDENT_CLOSED: 'la emergencia ya está cerrada.',
  VICTIM_NOT_FOUND: 'la víctima no está registrada en esta emergencia.',
  VICTIM_EXISTS: 'esa víctima ya estaba registrada.',
  CARD_NOT_FOUND: 'la tarjeta no es de este cuerpo o el número no existe.',
  CARD_IN_USE: 'la tarjeta ya está unida a otra víctima.',
  VICTIM_HAS_CARD: 'la víctima ya tiene una tarjeta.',
  BLACK_NOT_TRANSPORTABLE: 'una víctima en negro no se traslada: queda en el lugar.',
  ALREADY_TRANSPORTED: 'ya estaba trasladada. Corrige el traslado.',
  NOT_TRANSPORTED: 'todavía no tiene un traslado que corregir.',
  HOSPITAL_NOT_FOUND: 'ese hospital ya no está en la lista.',
  INVALID_EVENT: 'faltan datos, la ubicación está a más de 10 km o la hora del celular está adelantada.',
  NOT_ALLOWED: 'no estabas en la emergencia a esa hora.',
  ID_CONFLICT: 'el registro se repitió con otro contenido.',
};
export function massCasualtyRejectionText(code: string | null | undefined): string {
  return (code && MASS_CASUALTY_REJECTION_TEXT[code]) || 'no se pudo registrar.';
}

/** Lo que dice cada tipo de evento en un aviso («Traslado de T-0054 no se registró: …»). */
export const MASS_CASUALTY_EVENT_LABELS: Readonly<Record<MassCasualtyEvent['type'], string>> = {
  VICTIM_TRIAGED: 'Triage',
  COLOR_CHANGED: 'Cambio de color',
  CARD_LINKED: 'Tarjeta',
  NOTE_SET: 'Nota',
  LOCATION_SET: 'Ubicación',
  TRANSPORTED: 'Traslado',
  TRANSPORT_CORRECTED: 'Corrección del traslado',
};

/** Lo que se escribe desde la pantalla (sin `id` ni `occurredAt`: los pone la cola). */
export type MassCasualtyEventInput =
  | Readonly<{ type: 'VICTIM_TRIAGED'; victimId: string; card?: TriageCardRef; color: TriageColor; answers?: StartAnswers; location?: VictimLocation | null; note?: string | null }>
  | Readonly<{ type: 'COLOR_CHANGED'; victimId: string; color: TriageColor; answers?: StartAnswers; reason?: string | null }>
  | Readonly<{ type: 'CARD_LINKED'; victimId: string; card: TriageCardRef }>
  | Readonly<{ type: 'NOTE_SET'; victimId: string; note: string | null }>
  | Readonly<{ type: 'LOCATION_SET'; victimId: string; location: VictimLocation }>
  | Readonly<{ type: 'TRANSPORTED'; victimId: string; ambulance: string; hospitalId?: string | null; hospitalName?: string | null; departedAt: string }>
  | Readonly<{
      type: 'TRANSPORT_CORRECTED';
      victimId: string;
      ambulance?: string;
      hospitalId?: string | null;
      hospitalName?: string | null;
      departedAt?: string;
      reason: string;
    }>;

/** Una víctima registrada en este equipo que todavía no llega: se muestra «por enviar» en la lista. */
export type PendingTriage = Readonly<{ incidentId: string; event: MassCasualtyEvent }>;

/**
 * La lista del backend con lo que sigue en la cola de este equipo encima: víctimas nuevas «por enviar», el color
 * cambiado, la nota y el traslado. El conteo se recalcula. Lo pendiente nunca se pierde de la vista mientras no salga.
 */
export function applyPendingVictims(data: MassCasualty, pending: readonly PendingTriage[], hospitals: readonly Hospital[] = []): MassCasualty {
  if (!pending.length) return data;
  const victims = new Map<string, TriageVictim & { pending?: boolean }>(data.victims.map((victim) => [victim.id, victim]));
  const events = [...pending].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt));
  let next = data.victims.reduce((max, victim) => Math.max(max, victim.number), 0);
  for (const { event } of events) {
    const current = victims.get(event.victimId);
    switch (event.type) {
      case 'VICTIM_TRIAGED': {
        if (current || !event.color) break;
        next += 1;
        const card = event.card?.number ? normalizeCardNumber(event.card.number) : null;
        victims.set(event.victimId, {
          id: event.victimId,
          label: card ?? 'Víctima sin tarjeta',
          cardNumber: card,
          number: next,
          color: event.color,
          colorChangedAt: event.occurredAt,
          triagedAt: event.occurredAt,
          triagedBy: { name: null, userCode: null },
          location: event.location ? { lat: event.location.lat, lng: event.location.lng, accuracyM: event.location.accuracyM ?? null } : null,
          areaId: null,
          status: 'ON_SCENE',
          transport: null,
          ...(event.note ? { note: event.note } : {}),
          pending: true,
        });
        break;
      }
      case 'COLOR_CHANGED':
        if (current && event.color && event.occurredAt >= current.colorChangedAt) victims.set(current.id, { ...current, color: event.color, colorChangedAt: event.occurredAt, pending: true });
        break;
      case 'NOTE_SET':
        if (current) victims.set(current.id, { ...current, note: event.note ?? null, pending: true });
        break;
      case 'LOCATION_SET':
        if (current && event.location) victims.set(current.id, { ...current, location: { lat: event.location.lat, lng: event.location.lng, accuracyM: event.location.accuracyM ?? null }, pending: true });
        break;
      case 'CARD_LINKED': {
        const card = event.card?.number ? normalizeCardNumber(event.card.number) : null;
        if (current && !current.cardNumber) victims.set(current.id, { ...current, cardNumber: card, label: card ?? current.label, pending: true });
        break;
      }
      case 'TRANSPORTED':
      case 'TRANSPORT_CORRECTED': {
        if (!current || current.color === 'BLACK') break;
        const before = current.transport;
        const hospitalName = event.hospitalName ?? hospitals.find((h) => h.id === event.hospitalId)?.name ?? before?.hospitalName ?? 'Hospital';
        victims.set(current.id, {
          ...current,
          status: 'TRANSPORTED',
          transport: {
            ambulance: event.ambulance ?? before?.ambulance ?? '',
            hospitalId: event.hospitalId ?? (event.hospitalName ? null : (before?.hospitalId ?? null)),
            hospitalName,
            departedAt: event.departedAt ?? before?.departedAt ?? event.occurredAt,
            by: null,
            at: event.occurredAt,
          },
          pending: true,
        });
        break;
      }
    }
  }
  const list = sortVictims([...victims.values()]);
  return { ...data, victims: list, counts: countVictims(list) };
}

const COLOR_ORDER: Readonly<Record<TriageColor, number>> = { RED: 0, YELLOW: 1, GREEN: 2, BLACK: 3 };

/** Rojo, amarillo, verde, negro; las que siguen en el lugar primero y después por hora (como el backend). */
export function sortVictims<T extends TriageVictim>(victims: readonly T[]): T[] {
  return [...victims].sort(
    (a, b) => COLOR_ORDER[a.color] - COLOR_ORDER[b.color] || (a.status === 'TRANSPORTED' ? 1 : 0) - (b.status === 'TRANSPORTED' ? 1 : 0) || a.triagedAt.localeCompare(b.triagedAt),
  );
}

/** El conteo por color y trasladadas, siempre con los cuatro colores. */
export function countVictims(victims: readonly TriageVictim[]): MassCasualtyCounts {
  return {
    total: victims.length,
    transported: victims.filter((victim) => victim.status === 'TRANSPORTED').length,
    byColor: TRIAGE_COLORS.map((color) => {
      const mine = victims.filter((victim) => victim.color === color);
      const transported = mine.filter((victim) => victim.status === 'TRANSPORTED').length;
      return { color, total: mine.length, transported, onScene: mine.length - transported };
    }),
  };
}

/** Cuántas de un color hay en el conteo (0 si no viene). */
export function colorCount(counts: MassCasualtyCounts | null | undefined, color: TriageColor): number {
  return counts?.byColor.find((entry) => entry.color === color)?.total ?? 0;
}

/** El resumen en una línea: «12 víctimas · 3 rojas · 4 amarillas · 4 verdes · 1 negra · 2 trasladadas». */
export function countsText(counts: MassCasualtyCounts | null | undefined): string {
  if (!counts?.total) return 'Sin víctimas registradas';
  const plural = (n: number, color: TriageColor) => `${n} ${TRIAGE_COLOR_FEMININE[color]}${n === 1 ? '' : 's'}`;
  const parts = TRIAGE_COLORS.map((color) => [color, colorCount(counts, color)] as const)
    .filter(([, n]) => n > 0)
    .map(([color, n]) => plural(n, color));
  return [`${counts.total} ${counts.total === 1 ? 'víctima' : 'víctimas'}`, ...parts, ...(counts.transported ? [`${counts.transported} trasladada${counts.transported === 1 ? '' : 's'}`] : [])].join(' · ');
}

/** El tono del átomo `app-triage-chip` para cada color. */
export const TRIAGE_TONES: Readonly<Record<TriageColor, 'red' | 'yellow' | 'green' | 'black'>> = { RED: 'red', YELLOW: 'yellow', GREEN: 'green', BLACK: 'black' };

/** Las cinco cifras de `app-triage-counts`: los cuatro colores y las trasladadas. */
export function triageCountTiles(counts: MassCasualtyCounts | null | undefined): { tone: 'red' | 'yellow' | 'green' | 'black' | 'transported'; label: string; value: number }[] {
  return [
    ...TRIAGE_COLORS.map((color) => ({ tone: TRIAGE_TONES[color], label: TRIAGE_COLOR_LABELS[color], value: colorCount(counts, color) })),
    { tone: 'transported' as const, label: 'Trasladadas', value: counts?.transported ?? 0 },
  ];
}
