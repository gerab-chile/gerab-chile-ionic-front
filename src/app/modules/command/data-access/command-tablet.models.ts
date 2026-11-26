import {
  CommandTabletExitReason,
  CommandTabletIncidentResponseDto,
  CommandTabletOfficerResponseDto,
  CommandTabletSessionResponseDto,
  OpenedCommandTabletSessionResponseDto,
} from 'src/app/core/api/operations/models';

/** Tablet de mando (contrato 37): emparejada al cuerpo, sin cuartel ni carro. */
export type CommandPairing = Readonly<{ kioskToken: string; name: string; tenantName: string }>;
export type CommandTabletIncident = Readonly<CommandTabletIncidentResponseDto>;
export type CommandTabletOfficer = Readonly<CommandTabletOfficerResponseDto>;
export type CommandTabletSessionInfo = Readonly<CommandTabletSessionResponseDto>;
export type OpenedCommandTabletSession = Readonly<OpenedCommandTabletSessionResponseDto>;
export type CommandExitReason = CommandTabletExitReason;

/** La sesión abierta en esta tablet, guardada en el equipo: sobrevive a recargas y cortes de señal. */
export type CommandSession = Readonly<{
  sessionId: string;
  sessionToken: string;
  incidentId: string;
  incidentNumber: number;
  isDrill: boolean;
  officer: Readonly<{ firefighterId: string; name: string; rank: string | null }>;
  startedAt: string;
}>;

/** Por qué terminó la sesión (401 COMMAND_SESSION_ENDED): define a dónde vuelve la tablet. */
export type SessionEndReason = 'REPLACED' | 'LOGGED_OUT' | 'INACTIVE' | 'EXPIRED' | 'INCIDENT_CLOSED' | string;
