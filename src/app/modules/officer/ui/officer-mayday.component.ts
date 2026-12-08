import { Router } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { ResponderAlert, ResponderAlertsComponent, ResponderAlertsStore, ResponderPositionsStore } from 'src/app/shared/responder-positions';
import { booleanAttribute, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { CommandBoardStore, taskText } from 'src/app/shared/command-board';
import { applyPendingMaydays, MAYDAY_EVENT_TYPES, MaydayComponent, MaydayEventInput, PendingMaydayEvent, RescueUnit } from 'src/app/shared/mayday';
import { PersonnelStore } from 'src/app/shared/personnel';
import { OfficerPanelStore } from '../data-access';

const ACTIVE_STATUSES = new Set(['ALERTED', 'EN_ROUTE', 'ON_SCENE']);

/**
 * El MAYDAY en las pantallas del oficial (contrato 36): la franja roja, «Bombero en peligro» y la hoja de seguimiento,
 * con lo marcado en el celular encima de la lectura del panel. Usa los almacenes de la página (`OfficerPanelStore`, y
 * si están, `PersonnelStore` y `CommandBoardStore`). Envían al equipo de rescate y cierran quien está a cargo y, con
 * SCI completo, el oficial de seguridad.
 *
 * Contrato 58: debajo, «Alertas del personal» (inmovilidad, fuera del sector y SOS) para quien tiene `incidents:command`
 * o la central, y la tablet de mando (`alerts`).
 */
@Component({
  selector: 'app-officer-mayday',
  imports: [MaydayComponent, ResponderAlertsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  providers: [ResponderPositionsStore, ResponderAlertsStore],
  template: `
    @if (panel.$panel(); as data) {
      <app-mayday
        [maydays]="$maydays()"
        [personnel]="$personnel()"
        [now]="$now()"
        [lastSeen]="positions.$lastSeen()"
        [rescueUnits]="$rescueUnits()"
        [canCommand]="$canCommand()"
        [canStartCheck]="$canCommand() && !!$personnel()"
        [editable]="!data.incident.operationallyClosedAt && data.incident.status !== 'CLOSED'"
        [button]="$button()"
        [compact]="$compact()"
        [sound]="$sound()"
        (send)="send($event)"
        (startCheck)="startCheck()" />
      @if ($showAlerts()) {
        <app-responder-alerts [canLocate]="$canLocate()" [editable]="!data.incident.operationallyClosedAt && data.incident.status !== 'CLOSED'" (locate)="locate($event)" />
      }
    }
  `,
})
export class OfficerMaydayComponent {
  protected readonly panel = inject(OfficerPanelStore);
  readonly #personnel = inject(PersonnelStore, { optional: true });
  readonly #board = inject(CommandBoardStore, { optional: true });
  private readonly control = viewChild(MaydayComponent);

  readonly incidentId = input.required<string>();
  /** Contrato 57: la última posición de quien está en peligro (solo se pide con un MAYDAY activo). */
  protected readonly positions = inject(ResponderPositionsStore);
  /** «Bombero en peligro» en esta pantalla. */
  readonly $button = input(true, { alias: 'button' });
  /** Franjas chicas y sin sirena: encima de otra pantalla que ya la muestra (la tablet de mando, contrato 37). */
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $sound = input(true, { alias: 'sound' });
  /** Contrato 58: «Alertas del personal». `null`: según los permisos; la tablet de mando pasa `true`. */
  readonly $alerts = input<boolean | null>(null, { alias: 'alerts' });
  /** «Ver en el mapa» lleva al mapa del oficial (la tablet de mando no lo tiene). */
  readonly $canLocate = input(true, { alias: 'canLocate' });
  readonly #alerts = inject(ResponderAlertsStore);
  readonly #router = inject(Router);
  readonly #whoami = inject(WhoamiService);
  protected readonly $showAlerts = computed(() => {
    const explicit = this.$alerts();
    if (explicit !== null) return explicit;
    if (this.$compact()) return false;
    const permissions = this.#whoami.$permissions();
    return permissions.has('incidents:command') || permissions.has('dispatch-center:operate');
  });

  protected readonly $now = signal(new Date());
  protected readonly $personnel = computed(() => this.#personnel?.$personnel() ?? null);

  protected readonly $maydays = computed(() => {
    const panel = this.panel.$panel();
    if (!panel) return [];
    const id = this.incidentId();
    // Lo recién aceptado sigue encima hasta que llega un panel más nuevo.
    const panelAt = this.panel.$panelAt();
    const settled = this.panel.outbox.$settled().filter((entry) => entry.at > panelAt - 5_000).map((entry) => entry.item);
    const pending: PendingMaydayEvent[] = [...settled, ...this.panel.outbox.$events()]
      .filter((item) => item.incidentId === id && MAYDAY_EVENT_TYPES.has(item.event.type))
      .map((item) => ({ id: item.event.id, occurredAt: item.event.occurredAt, event: item.event as unknown as MaydayEventInput }));
    const people = this.$personnel()?.people ?? [];
    const units = this.$rescueUnits();
    return applyPendingMaydays(
      panel.maydays,
      pending,
      'Tú',
      (firefighterId) => people.find((person) => person.firefighterId === firefighterId) ?? null,
      (dispatchId) => units.find((unit) => unit.dispatchId === dispatchId)?.vehicleCode ?? null,
      (id) => this.$personnel()?.externalUnits?.find((unit) => unit.externalUnitId === id)?.callSign ?? null,
    );
  });

  /** Quienes están en un MAYDAY activo (el control de personal ofrece «Ver MAYDAY»). */
  readonly $inMayday = computed(() => this.$maydays().filter((mayday) => mayday.status === 'ACTIVE').flatMap((mayday) => mayday.people.map((person) => person.firefighterId)));

  /** Los carros de la emergencia que están en camino o en el lugar; del tablero si está, con su tarea. */
  protected readonly $rescueUnits = computed<readonly RescueUnit[]>(() => {
    const board = this.#board?.$board();
    if (board) {
      return board.units
        .filter((unit) => ACTIVE_STATUSES.has(unit.vehicleStatus))
        .map((unit) => ({ dispatchId: unit.dispatchId, vehicleCode: unit.vehicleCode, rapid: unit.task?.kind === 'RAPID_INTERVENTION', task: unit.task ? taskText(unit.task) : null }));
    }
    return (this.panel.$panel()?.incident.dispatches ?? [])
      .filter((dispatch) => ACTIVE_STATUSES.has(dispatch.vehicleStatus))
      .map((dispatch) => ({ dispatchId: dispatch.id, vehicleCode: dispatch.vehicleCode, rapid: dispatch.task?.kind === 'RAPID_INTERVENTION', task: dispatch.task ? taskText(dispatch.task) : null }));
  });

  protected readonly $canCommand = computed(() => {
    if (this.panel.$isCommander()) return true;
    const board = this.#board?.$board();
    const me = this.panel.$panel()?.me.firefighterId;
    return !!me && board?.command.effectiveSci === 'FULL' && board.orgChart.positions.some((item) => item.position === 'SAFETY_OFFICER' && item.firefighterId === me);
  });

  constructor() {
    effect(() => {
      if (this.$maydays().some((mayday) => mayday.status === 'ACTIVE')) this.positions.connect(this.incidentId());
    });
    effect(() => {
      if (this.$showAlerts()) this.#alerts.connect(this.incidentId());
    });
    const timer = setInterval(() => this.$now.set(new Date()), 1_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** «Ver en el mapa»: el mapa táctico con la persona marcada. */
  protected locate(alert: ResponderAlert) {
    void this.#router.navigate(['/officer', this.incidentId(), 'map'], { queryParams: { responder: alert.firefighterId } });
  }

  /** Declara un MAYDAY (con las personas del control de personal) y abre la hoja. */
  declare(firefighterIds: readonly string[] = []) {
    this.control()?.declare(firefighterIds);
  }

  protected send(event: MaydayEventInput) {
    void this.panel.outbox.enqueue(this.incidentId(), event);
  }

  /** Decisión 5: el control de personal no parte solo; se ofrece en un toque. */
  protected startCheck() {
    const personnel = this.$personnel();
    const ids = personnel?.people.filter((person) => person.inZone).map((person) => person.firefighterId) ?? [];
    if (ids.length) void this.panel.outbox.enqueue(this.incidentId(), { type: 'ACCOUNTABILITY_STARTED', checkId: crypto.randomUUID(), expectedFirefighterIds: ids });
  }
}
