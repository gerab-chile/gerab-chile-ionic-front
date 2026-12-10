import { TASK_LABELS } from 'src/app/shared/command-board/command-board';
import {
  CrewMember,
  CrewSelection,
  DispatchStatus,
  SelfDispatchIncident,
  TabletDispatch,
  TabletRadioAction,
  VehicleTabletEvent,
  VehicleTabletState,
} from './vehicle-tablet.models';

/** Un evento en la cola de la tablet. `incident` acompaña a `SELF_DEPART` solo en el equipo (no se envía). */
export type QueuedEvent = Readonly<{ event: VehicleTabletEvent; incident?: SelfDispatchIncident; queuedAt: string }>;

const ORDER: Record<DispatchStatus, number> = { ALERTED: 0, EN_ROUTE: 1, ON_SCENE: 2, LEAVING_SCENE: 3, IN_STATION: 4, OUT_OF_SERVICE: 4 };

export const RADIO_STATUS: Record<TabletRadioAction, DispatchStatus> = {
  MARK_ON_SCENE: 'ON_SCENE',
  MARK_LEAVING_SCENE: 'LEAVING_SCENE',
  MARK_IN_STATION: 'IN_STATION',
  MARK_BREAKDOWN: 'OUT_OF_SERVICE',
  MARK_COLLISION: 'OUT_OF_SERVICE',
};

/**
 * Lo que muestra la tablet: el último estado del backend con los eventos que siguen en la cola aplicados encima. Así un
 * toque se ve al instante, también sin señal. Cada regla es idempotente (el estado nunca retrocede, la bomba no abre dos
 * tramos, un tripulante no se repite): un evento ya enviado que el backend ya aplicó no cambia nada al aplicarse otra vez.
 */
export function project(server: VehicleTabletState, queue: readonly QueuedEvent[]): VehicleTabletState {
  let state = server;
  for (const item of [...queue].sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))) {
    state = apply(state, item);
  }
  return state;
}

function apply(state: VehicleTabletState, { event, incident }: QueuedEvent): VehicleTabletState {
  if (event.type === 'SELF_DEPART') {
    if (state.dispatch || !incident) return state;
    const dispatch = selfDispatch(event.dispatchId, incident, event.occurredAt, state.vehicle.waterTankLiters);
    return { ...state, dispatch: depart(dispatch, event.crew, event.occurredAt, state) };
  }

  const dispatch = state.dispatch;
  if (!dispatch || dispatch.dispatchId !== event.dispatchId) return state;

  switch (event.type) {
    case 'DEPART':
      return { ...state, dispatch: depart(dispatch, event.crew, event.occurredAt, state) };
    case 'CANNOT_DEPART':
      return event.reason === 'BREAKDOWN' ? finish(state, dispatch, 'OUT_OF_SERVICE', event.occurredAt) : state;
    case 'RADIO_CODE': {
      const status = RADIO_STATUS[event.action];
      if (ORDER[status] <= ORDER[dispatch.status]) return state;
      if (status === 'IN_STATION' || status === 'OUT_OF_SERVICE') return finish(state, dispatch, status, event.occurredAt);
      // Al 6-9 el backend desconecta el grifo solo (contrato 21).
      const water = status === 'LEAVING_SCENE' ? { ...dispatch.water, hydrant: null, hydrantId: null, hydrantConnectedAt: null } : dispatch.water;
      // Al llegar (6-3) el backend deja de calcular la ruta (contrato 30).
      const arrived = status === 'ON_SCENE';
      const route = arrived ? { route: null, etaMinutes: null, arrivalAt: null } : {};
      return { ...state, dispatch: { ...dispatch, status, statusAt: event.occurredAt, arrivedAt: arrived ? event.occurredAt : dispatch.arrivedAt, water, ...route } };
    }
    case 'PUMP_STARTED':
      return dispatch.pump.inUseSince ? state : { ...state, dispatch: { ...dispatch, pump: { ...dispatch.pump, inUseSince: event.occurredAt } } };
    case 'PUMP_STOPPED': {
      const since = dispatch.pump.inUseSince;
      if (!since) return state;
      const minutes = Math.max(0, Math.round((Date.parse(event.occurredAt) - Date.parse(since)) / 60000));
      return { ...state, dispatch: { ...dispatch, pump: { inUseSince: null, totalMinutes: dispatch.pump.totalMinutes + minutes } } };
    }
    case 'HYDRANT_STATUS_REPORTED': {
      const nearby = dispatch.incident.nearbyHydrants;
      if (!nearby) return state;
      const update = <T extends { id: string; status: string; statusNote: string | null }>(hydrant: T): T =>
        hydrant.id === event.hydrantId ? { ...hydrant, status: event.hydrantStatus, statusNote: event.note ?? null } : hydrant;
      const nearbyHydrants = { ...nearby, hydrants: nearby.hydrants.map(update), nearestOutside: nearby.nearestOutside && update(nearby.nearestOutside) };
      return { ...state, dispatch: { ...dispatch, incident: { ...dispatch.incident, nearbyHydrants } } };
    }
    // Contrato 31: el DEA marcado se ve al instante (fuera de servicio, con su forma tachada), también sin señal.
    case 'AED_STATUS_REPORTED': {
      const nearby = dispatch.incident.nearbyAeds;
      if (!nearby) return state;
      const update = <T extends { id: string; status: string }>(aed: T): T => (aed.id === event.aedId ? { ...aed, status: event.aedStatus } : aed);
      const nearbyAeds = { ...nearby, aeds: nearby.aeds.map(update), nearestOutside: nearby.nearestOutside && update(nearby.nearestOutside) };
      return { ...state, dispatch: { ...dispatch, incident: { ...dispatch.incident, nearbyAeds } } };
    }
    case 'HYDRANT_CONNECTED':
      return { ...state, dispatch: { ...dispatch, water: { ...dispatch.water, hydrant: event.hydrant, hydrantId: event.hydrantId ?? null, hydrantConnectedAt: event.occurredAt } } };
    // Contrato 21: el carro deja el grifo; el backend también lo hace solo al 6-9, al 6-10 y al cerrar la bitácora.
    case 'HYDRANT_DISCONNECTED':
      return { ...state, dispatch: { ...dispatch, water: { ...dispatch.water, hydrant: null, hydrantId: null, hydrantConnectedAt: null } } };
    case 'WATER_LEVEL': {
      const tank = state.vehicle.waterTankLiters;
      return { ...state, dispatch: { ...dispatch, water: { ...dispatch.water, percent: event.percent, liters: tank === null ? null : Math.round((tank * event.percent) / 100) } } };
    }
    // Contrato 30: la nota del lugar se ve al instante, «Sin revisar», también sin señal.
    // Contrato 32: el mapa táctico no es parte del estado; sus marcas pendientes las muestra `UnitTacticalMap`.
    case 'TACTICAL_MARK_SAVED':
    case 'TACTICAL_MARK_REMOVED':
    case 'WIND_REPORTED':
      return state;
    // Contrato 33: si el cuerpo usa la tablet del carro del oficial a cargo, esta pasa a puesto de mando al instante.
    // Contrato 34: la tarea de este carro se ve al instante; el resto del tablero lo muestra `UnitCommandBoard`.
    case 'TASK_ASSIGNED':
      if (event.unitDispatchId !== dispatch.dispatchId) return state;
      return {
        ...state,
        dispatch: {
          ...dispatch,
          task: {
            id: event.id,
            kind: event.task.kind,
            label: event.task.label || TASK_LABELS[event.task.kind],
            detail: event.task.detail ?? null,
            sector: event.task.sector ?? null,
            groupId: event.task.groupId ?? null,
            assignedAt: event.occurredAt,
            assignedBy: state.vehicle.code,
          },
        },
      };
    case 'TASK_CLEARED':
      return event.unitDispatchId === dispatch.dispatchId ? { ...state, dispatch: { ...dispatch, task: null } } : state;
    case 'REASSESSED':
    case 'COMMAND_TRANSFERRED':
    case 'COMMAND_REQUESTED':
    case 'ORG_POSITION_SET':
    case 'ORG_GROUP_SAVED':
    case 'ORG_GROUP_REMOVED':
    case 'INITIAL_REPORT_SAVED':
    case 'MILESTONE':
    case 'VOID_MILESTONE':
      return state;
    case 'TAKE_COMMAND':
      return dispatch.incident.command.commanderDevices.includes('FIRST_VEHICLE_TABLET') ? { ...state, dispatch: { ...dispatch, commandPost: true } } : state;
    case 'FIELD_NOTE': {
      const card = dispatch.incident.attackCard;
      const location = event.fieldNote.location ?? dispatch.incident.location;
      if (!card || !location || card.fieldNotes.some((note) => note.id === event.id)) return state;
      const note = {
        id: event.id,
        kind: event.fieldNote.kind,
        title: event.fieldNote.title,
        detail: event.fieldNote.detail ?? null,
        severity: event.fieldNote.severity,
        location,
        reviewStatus: 'PENDING' as const,
        origin: 'VEHICLE_TABLET' as const,
        vehicleCode: state.vehicle.code,
        authorName: null,
        occurredAt: event.occurredAt,
      };
      return { ...state, dispatch: { ...dispatch, incident: { ...dispatch.incident, attackCard: { ...card, fieldNotes: [note, ...card.fieldNotes] } } } };
    }
    case 'CREW_CONFIRMED': {
      if (dispatch.crew.some((member) => member.firefighterId === event.firefighterId)) return state;
      const member = memberFrom(dispatch, event.firefighterId, 'CREW', 'CONFIRMED', event.occurredAt);
      return member ? { ...state, dispatch: { ...dispatch, crew: [...dispatch.crew, member] } } : state;
    }
    default:
      return state;
  }
}

function depart(dispatch: TabletDispatch, crew: readonly CrewSelection[], at: string, state: VehicleTabletState): TabletDispatch {
  if (ORDER[dispatch.status] >= ORDER.EN_ROUTE) return dispatch;
  // La lista elegida en la tablet manda (contrato 15: quien escaneó el QR y no va en ella, sale). Quien ya estaba en
  // `crew` (QR antes de la salida) conserva su origen y su hora.
  const members = crew.flatMap((selection) => {
    const already = dispatch.crew.find((member) => member.firefighterId === selection.firefighterId);
    return already ? [{ ...already, role: selection.role }] : (memberFrom(dispatch, selection.firefighterId, selection.role, 'DEPART', at, state) ?? []);
  });
  return { ...dispatch, status: 'EN_ROUTE', statusAt: at, departedAt: at, crew: members };
}

/** 6-10 o fuera de servicio: el despacho deja de estar en curso; con 6-10 la bitácora queda por cerrar. */
function finish(state: VehicleTabletState, dispatch: TabletDispatch, status: 'IN_STATION' | 'OUT_OF_SERVICE', at: string): VehicleTabletState {
  const pending = state.pendingCloses.some((close) => close.dispatchId === dispatch.dispatchId);
  return {
    ...state,
    dispatch: null,
    vehicle: status === 'OUT_OF_SERVICE' ? { ...state.vehicle, status: 'OUT_OF_SERVICE', outOfServiceReason: state.vehicle.outOfServiceReason ?? 'Informado desde la tablet' } : state.vehicle,
    pendingCloses:
      pending || !dispatch.departedAt
        ? state.pendingCloses
        : [...state.pendingCloses, { vehicleLogId: dispatch.vehicleLogId, dispatchId: dispatch.dispatchId, incidentId: dispatch.incident.id, incidentNumber: dispatch.incident.number, returnedAt: at, returnedReason: null }],
  };
}

function memberFrom(dispatch: TabletDispatch, firefighterId: string, role: CrewMember['role'], source: CrewMember['source'], at: string, state?: VehicleTabletState): CrewMember | null {
  const candidate = dispatch.crewCandidates.find((person) => person.firefighterId === firefighterId);
  const driver = state?.drivers.find((person) => person.firefighterId === firefighterId);
  const person = candidate ?? driver;
  return person ? { firefighterId, name: person.name, initials: person.initials, role, source, joinedAt: at } : null;
}

/** Salida libre todavía sin respuesta del backend: el despacho existe solo en la tablet. */
function selfDispatch(dispatchId: string, incident: SelfDispatchIncident, at: string, tankLiters: number | null): TabletDispatch {
  const { distanceMeters, dispatchedVehicles, ...rest } = incident;
  return {
    dispatchId,
    mode: 'SELF_DISPATCH',
    status: 'ALERTED',
    statusAt: at,
    alertedAt: at,
    departedAt: null,
    arrivedAt: null,
    incident: rest,
    distanceMeters,
    etaMinutes: null,
    arrivalAt: null,
    route: null,
    otherVehicles: dispatchedVehicles.map((vehicle) => ({ code: vehicle.code, status: 'EN_ROUTE', statusAt: at, etaMinutes: null, arrivalAt: null })),
    criticalEvents: [],
    crewCandidates: [],
    crew: [],
    pump: { inUseSince: null, totalMinutes: 0 },
    water: { liters: tankLiters, percent: 100, hydrant: null, hydrantId: null, hydrantConnectedAt: null },
    vehicleLogId: null,
    commandPost: false,
    task: null,
    rescue: null,
    // Contrato 53: el sector llega con el backend.
    sector: null,
    // Contrato 61: el apoyo a otro cuerpo llega con el backend.
    mutualAid: null,
  };
}
