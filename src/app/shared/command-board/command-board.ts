import {
  BoardBriefingRequestDto,
  BoardCommandRequestRequestDto,
  BoardInitialReportRequestDto,
  BoardOrgGroupRequestDto,
  BoardOrgPositionRequestDto,
  BoardTaskRequestDto,
  CommandBoardResponseDto,
  CommandBoardUnitResponseDto,
  CommandRequestKind,
  CommandRequestResponseDto,
  CommandRequestStatus,
  IncidentMilestoneType,
  OrgGroupKind,
  SciPosition,
  UnitTaskKind,
  UnitTaskResponseDto,
} from 'src/app/core/api/operations/models';

export type { CommandRequestKind, CommandRequestStatus, OrgGroupKind, SciPosition, UnitTaskKind };
export type CommandBoard = Readonly<CommandBoardResponseDto>;
export type BoardUnit = Readonly<CommandBoardUnitResponseDto>;
export type UnitTask = Readonly<UnitTaskResponseDto>;
export type CommandRequest = Readonly<CommandRequestResponseDto>;
export type BoardTaskInput = Readonly<BoardTaskRequestDto>;
export type BoardRequestInput = Readonly<BoardCommandRequestRequestDto>;
export type BoardBriefing = Readonly<BoardBriefingRequestDto>;
export type BoardOrgGroupInput = Readonly<BoardOrgGroupRequestDto>;
export type BoardOrgPositionInput = Readonly<BoardOrgPositionRequestDto>;
export type BoardReportInput = Readonly<BoardInitialReportRequestDto>;

/**
 * Lo que el mando toca en el tablero (contrato 34). Sale por el lote del oficial (`command-events`) o por el de la
 * tablet puesto de mando, con su id y su hora real, también sin señal. Los hitos van solo por la tablet: el oficial ya
 * los marca en su panel.
 */
export type BoardEventInput =
  | Readonly<{ type: 'TASK_ASSIGNED'; unitDispatchId: string; task: BoardTaskInput }>
  | Readonly<{ type: 'TASK_CLEARED'; unitDispatchId: string }>
  | Readonly<{ type: 'REASSESSED'; note?: string }>
  | Readonly<{ type: 'COMMAND_TRANSFERRED'; toFirefighterId: string; briefing: BoardBriefing; note?: string }>
  | Readonly<{ type: 'COMMAND_REQUESTED'; request: BoardRequestInput }>
  | Readonly<{ type: 'ORG_POSITION_SET'; orgPosition: BoardOrgPositionInput }>
  | Readonly<{ type: 'ORG_GROUP_SAVED'; group: BoardOrgGroupInput }>
  | Readonly<{ type: 'ORG_GROUP_REMOVED'; groupId: string }>
  | Readonly<{ type: 'INITIAL_REPORT_SAVED'; report: BoardReportInput }>
  | Readonly<{ type: 'MILESTONE'; milestone: IncidentMilestoneType; note?: string }>
  | Readonly<{ type: 'VOID_MILESTONE'; voidsEventId: string }>;

/** Un evento ya en la cola, con su hora y quién lo marcó (para mostrarlo encima del tablero mientras sale). */
export type PendingBoardEvent = Readonly<{ id: string; occurredAt: string; event: BoardEventInput }>;

export const TASK_KINDS: readonly Readonly<{ kind: UnitTaskKind; label: string; icon: string }>[] = [
  { kind: 'INTERIOR_ATTACK', label: 'Ataque interior', icon: 'flame' },
  { kind: 'EXTERIOR_ATTACK', label: 'Ataque exterior', icon: 'droplets' },
  { kind: 'WATER_SUPPLY', label: 'Abastecimiento', icon: 'droplet' },
  { kind: 'SEARCH_RESCUE', label: 'Búsqueda y rescate', icon: 'user-search' },
  // Contrato 36: el carro listo para entrar a buscar a un bombero en peligro (MAYDAY).
  { kind: 'RAPID_INTERVENTION', label: 'Equipo de rescate', icon: 'life-buoy' },
  { kind: 'VENTILATION', label: 'Ventilación', icon: 'wind' },
  { kind: 'EXPOSURE_PROTECTION', label: 'Protección de exposiciones', icon: 'shield-check' },
  { kind: 'UTILITIES', label: 'Corte de servicios', icon: 'plug' },
  { kind: 'LIGHTING', label: 'Iluminación', icon: 'sun' },
  { kind: 'MEDICAL', label: 'Atención de lesionados', icon: 'square-plus' },
  { kind: 'STAGING', label: 'En espera', icon: 'clock' },
  { kind: 'COMMAND_POST', label: 'Mando', icon: 'flag' },
  { kind: 'OTHER', label: 'Otra', icon: 'pencil' },
];
export const TASK_LABELS = Object.fromEntries(TASK_KINDS.map((item) => [item.kind, item.label])) as Record<UnitTaskKind, string>;

/** Los pedidos a la central del mockup («Pedir a la central»), con las claves 1-x de la plantilla RM. */
export const REQUEST_SHORTCUTS: readonly Readonly<{ key: string; label: string; request: Omit<BoardRequestInput, 'id'> }>[] = [
  { key: 'second-alarm', label: '2ª alarma', request: { kind: 'SECOND_ALARM' } },
  { key: 'mutual-aid', label: 'Otro cuerpo', request: { kind: 'MUTUAL_AID' } },
  { key: 'samu', label: 'SAMU', request: { kind: 'AGENCY', agencyCode: '1-2', detail: 'SAMU' } },
  { key: 'police', label: 'Carabineros', request: { kind: 'AGENCY', agencyCode: '1-0' } },
  { key: 'power', label: 'Emp. eléctrica', request: { kind: 'AGENCY', agencyCode: '1-4', detail: 'Empresa eléctrica' } },
  { key: 'gas', label: 'Emp. de gas', request: { kind: 'AGENCY', agencyCode: '1-4', detail: 'Empresa de gas' } },
];

export const REQUEST_KIND_LABELS: Record<CommandRequestKind, string> = {
  SECOND_ALARM: '2ª alarma',
  MORE_UNITS: 'Otra unidad',
  MUTUAL_AID: 'Otro cuerpo',
  AGENCY: 'Institución',
  OTHER: 'Otro pedido',
};

/** El estado de un pedido, con su ícono: nunca solo por color. */
export const REQUEST_STATUS: Record<CommandRequestStatus, Readonly<{ label: string; icon: string; tone: 'warning' | 'info' | 'success' | 'muted' }>> = {
  PENDING: { label: 'Pendiente', icon: 'clock', tone: 'warning' },
  ACKNOWLEDGED: { label: 'Recibido', icon: 'check', tone: 'info' },
  DONE: { label: 'Hecho', icon: 'circle-check', tone: 'success' },
  DECLINED: { label: 'Rechazado', icon: 'x', tone: 'muted' },
};

export const SCI_POSITIONS: readonly Readonly<{ position: SciPosition; label: string }>[] = [
  { position: 'SAFETY_OFFICER', label: 'Oficial de seguridad' },
  { position: 'LIAISON_OFFICER', label: 'Oficial de enlace' },
  { position: 'PUBLIC_INFORMATION_OFFICER', label: 'Información pública' },
  { position: 'OPERATIONS_CHIEF', label: 'Jefe de operaciones' },
  { position: 'PLANNING_CHIEF', label: 'Jefe de planificación' },
  { position: 'LOGISTICS_CHIEF', label: 'Jefe de logística' },
];

export const GROUP_KIND_LABELS: Record<OrgGroupKind, string> = { DIVISION: 'División', GROUP: 'Grupo' };

export const BRIEFING_ITEMS: readonly Readonly<{ key: keyof BoardBriefing; label: string }>[] = [
  { key: 'situation', label: 'Situación: qué hay y cómo evoluciona' },
  { key: 'objectives', label: 'Objetivos y tareas de cada unidad' },
  { key: 'resources', label: 'Recursos: carros, gente y lo que viene en camino' },
  { key: 'hazards', label: 'Riesgos y seguridad del personal' },
  { key: 'pending', label: 'Pedidos pendientes a la central' },
];

export const SECTORS = ['A', 'B', 'C', 'D'] as const;

/** «Ataque interior · 1er piso · sector A». */
export function taskText(task: Pick<UnitTask, 'label' | 'detail' | 'sector'> | null | undefined): string {
  if (!task) return 'Sin tarea';
  return [task.label, task.detail, task.sector ? `sector ${task.sector}` : null].filter(Boolean).join(' · ');
}

/** «Reevaluar en 2 min», «Reevaluar ahora» o «Reevaluar · atrasado 3 min»; null sin oficial a cargo. */
export function reassessmentText(dueAt: string | null | undefined, now: Date): Readonly<{ text: string; overdue: boolean }> | null {
  if (!dueAt) return null;
  const minutes = Math.ceil((Date.parse(dueAt) - now.getTime()) / 60_000);
  if (minutes > 0) return { text: `Reevaluar en ${minutes} min`, overdue: false };
  if (minutes === 0) return { text: 'Reevaluar ahora', overdue: true };
  return { text: `Reevaluar · atrasado ${-minutes} min`, overdue: true };
}

/** Las personas de la emergencia a las que se puede transferir el mando o dar un cargo: la tripulación de cada carro. */
export function boardPeople(board: CommandBoard): readonly Readonly<{ firefighterId: string; name: string; vehicleCode: string }>[] {
  const seen = new Set<string>();
  const people: { firefighterId: string; name: string; vehicleCode: string }[] = [];
  for (const unit of board.units) {
    for (const member of unit.crew) {
      if (seen.has(member.firefighterId)) continue;
      seen.add(member.firefighterId);
      people.push({ firefighterId: member.firefighterId, name: member.name, vehicleCode: unit.vehicleCode });
    }
  }
  return people;
}

/**
 * El tablero con lo que todavía está en la cola encima: el mando ve lo que marcó al instante, también sin señal. Gana
 * el último por hora, como en el backend.
 */
export function applyPending(board: CommandBoard, pending: readonly PendingBoardEvent[], author: string | null): CommandBoard {
  if (!pending.length) return board;
  let next: CommandBoard = board;
  for (const { id, occurredAt, event } of [...pending].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    switch (event.type) {
      case 'TASK_ASSIGNED': {
        const task: UnitTask = {
          id,
          kind: event.task.kind,
          label: event.task.label || TASK_LABELS[event.task.kind],
          detail: event.task.detail ?? null,
          sector: event.task.sector ?? null,
          groupId: event.task.groupId ?? null,
          assignedAt: occurredAt,
          assignedBy: author,
        };
        next = { ...next, units: next.units.map((unit) => (unit.dispatchId === event.unitDispatchId ? { ...unit, task } : unit)) };
        break;
      }
      case 'TASK_CLEARED':
        next = { ...next, units: next.units.map((unit) => (unit.dispatchId === event.unitDispatchId ? { ...unit, task: null } : unit)) };
        break;
      case 'REASSESSED': {
        const dueAt = new Date(Date.parse(occurredAt) + next.reassessment.intervalMinutes * 60_000).toISOString();
        next = { ...next, reassessment: { ...next.reassessment, lastAt: occurredAt, lastBy: author, dueAt, overdueMinutes: 0 } };
        break;
      }
      case 'COMMAND_REQUESTED': {
        if (next.requests.some((request) => request.id === event.request.id)) break;
        const shortcut = REQUEST_SHORTCUTS.find((item) => item.request.kind === event.request.kind && item.request.agencyCode === event.request.agencyCode && item.request.detail === event.request.detail);
        const request: CommandRequest = {
          id: event.request.id,
          kind: event.request.kind,
          agencyCode: event.request.agencyCode ?? null,
          agencyNotificationId: null,
          label: shortcut?.label ?? REQUEST_KIND_LABELS[event.request.kind],
          detail: event.request.detail ?? null,
          status: 'PENDING',
          requestedAt: occurredAt,
          requestedBy: author,
          acknowledgedAt: null,
          acknowledgedBy: null,
          handledAt: null,
          handledBy: null,
          note: null,
          // Contrato 53: el pedido nacido de un sector.
          sectorId: event.request.sectorId ?? null,
        };
        next = { ...next, requests: [request, ...next.requests] };
        break;
      }
      case 'ORG_POSITION_SET': {
        const positions = next.orgChart.positions.filter((item) => item.position !== event.orgPosition.position);
        const name = event.orgPosition.firefighterId ? (boardPeople(next).find((person) => person.firefighterId === event.orgPosition.firefighterId)?.name ?? null) : null;
        next = { ...next, orgChart: { ...next.orgChart, positions: [...positions, { position: event.orgPosition.position, firefighterId: event.orgPosition.firefighterId, name, setAt: occurredAt }] } };
        break;
      }
      case 'ORG_GROUP_SAVED': {
        const group = event.group;
        const leaderName = group.leaderFirefighterId ? (boardPeople(next).find((person) => person.firefighterId === group.leaderFirefighterId)?.name ?? null) : null;
        const saved = { id: group.id, kind: group.kind, name: group.name, leaderFirefighterId: group.leaderFirefighterId ?? null, leaderName, dispatchIds: [...(group.dispatchIds ?? [])] };
        const groups = next.orgChart.groups.some((item) => item.id === group.id) ? next.orgChart.groups.map((item) => (item.id === group.id ? saved : item)) : [...next.orgChart.groups, saved];
        next = { ...next, orgChart: { ...next.orgChart, groups } };
        break;
      }
      case 'ORG_GROUP_REMOVED':
        next = { ...next, orgChart: { ...next.orgChart, groups: next.orgChart.groups.filter((item) => item.id !== event.groupId) } };
        break;
      case 'INITIAL_REPORT_SAVED':
        next = {
          ...next,
          initialReport: {
            situation: event.report.situation ?? null,
            actions: event.report.actions ?? null,
            needs: event.report.needs ?? null,
            hazards: event.report.hazards ?? null,
            updatedAt: occurredAt,
            updatedBy: author,
          },
        };
        break;
      case 'MILESTONE':
        if (!next.milestones.some((item) => item.eventId === id)) next = { ...next, milestones: [...next.milestones, { eventId: id, type: event.milestone, occurredAt, by: author }] };
        break;
      case 'VOID_MILESTONE':
        next = { ...next, milestones: next.milestones.filter((item) => item.eventId !== event.voidsEventId) };
        break;
      // La transferencia cambia quién está a cargo: se ve cuando el backend la confirma.
      case 'COMMAND_TRANSFERRED':
        break;
    }
  }
  return next;
}

/** Rechazos y avisos del tablero, para la tablet y el oficial. */
export const BOARD_REJECTION_LABELS: Record<string, string> = {
  NOT_COMMANDER: 'no estabas a cargo a esa hora',
  NOT_COMMAND_POST: 'esta tablet ya no es el puesto de mando',
  DISPATCH_NOT_IN_INCIDENT: 'ese carro no es de esta emergencia',
  PERSON_NOT_IN_INCIDENT: 'esa persona no está en la emergencia',
  GROUP_NOT_FOUND: 'ese grupo ya no existe',
  INVALID_BOARD_FIELDS: 'faltaban datos o un texto era muy largo',
};
export const BOARD_WARNING_LABELS: Record<string, string> = {
  SAME_TASK: 'El carro ya tenía esa tarea.',
  BRIEFING_INCOMPLETE: 'El mando se transfirió con el traspaso incompleto. Quedó así en la bitácora.',
  NOT_IN_INCIDENT: 'Esa persona no va en un carro ni tiene asistencia. Quedó registrado igual.',
};
