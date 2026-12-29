import { RouterLink } from '@angular/router';
import { assignedViaText, commanderTitle, commandModeLabel } from 'src/app/shared/command';
import { taskText } from 'src/app/shared/command-board';
import { incidentTitle } from 'src/app/shared/drills';
import { addressChangedText } from 'src/app/shared/incident-location';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FilesService } from 'src/app/core/services/files';
import { toAttackCard } from 'src/app/shared/premises';
import { InterfaceZonesCardComponent } from 'src/app/shared/wildfire-prealert';
import { MassCasualtyMode, MassCasualtyModeComponent } from 'src/app/shared/mass-casualty';
import { minutesUntil } from 'src/app/shared/routing';
import { AttackCardComponent, ToastService, ButtonComponent, DrillBannerComponent, FirstActionsComponent, HeadingComponent, IconComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';
import {
  AGENCY_LABELS,
  clockTime,
  coverageChips,
  DISPATCH_STATUS_LABELS,
  DISPATCH_STATUS_TONE,
  DispatchDetail,
  duration,
  INCIDENT_STATUS_LABELS,
  IncidentDetail,
} from '../../../data-access';

type AgencyLine = IncidentDetail['agencyNotifications'][number];

const DOT: Record<string, string> = {
  alarm: 'bg-accent',
  warning: 'bg-warning',
  info: 'bg-info',
  success: 'bg-success',
  inactive: 'bg-inactive',
};

/**
 * Detalle de la emergencia elegida (columna derecha de escritorio-01): clave, tiempo, dirección, cobertura, carros con
 * su estado (un toque para cambiarlo por radio), avisos a instituciones y acciones (despachar otro carro, controlado,
 * cierre operativo). Bajo el encabezado, las primeras medidas de la clave (contrato 18), los grifos cercanos y la ficha
 * del lugar (contrato 30), con el tiempo de llegada de cada carro en ruta. La bitácora va aparte
 * (app-event-log).
 */
@Component({
  selector: 'app-incident-detail',
  imports: [RouterLink, InterfaceZonesCardComponent, MassCasualtyModeComponent, AttackCardComponent, DrillBannerComponent, ButtonComponent, FirstActionsComponent, HeadingComponent, IconComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col border', role: 'region', '[attr.aria-label]': 'title($incident().number, $incident().isDrill)' },
  template: `
    @let incident = $incident();
    @if (incident.isDrill) {
      <app-drill-banner class="px-4 pt-3" text="No es una emergencia real: no se avisa a otras instituciones y no cuenta en los informes." />
    }
    <header class="border-accent border-border flex flex-col gap-2 border-t-4 border-b px-4 pt-3.5 pb-3">
      <div class="flex items-baseline gap-2.5">
        @if (incident.type) {
          <span app-heading level="alarm-title" class="text-accent whitespace-nowrap">{{ incident.type.code }}</span>
        }
        <h2 app-heading level="card-title" class="grow">{{ incident.type?.name ?? 'Sin clave' }}</h2>
        <span class="text-body-lg font-mono" [attr.aria-label]="'Tiempo desde la alarma ' + $elapsed()">{{ $elapsed() }}</span>
      </div>
      <p class="text-caption text-muted-foreground">
        {{ title(incident.number, incident.isDrill) }} · {{ incident.address.label ?? 'Punto marcado en el mapa' }}
        @if (incident.reference) {
          · {{ incident.reference }}
        }
        @if ($firstDeparture()) {
          · alarma → 1ª salida {{ $firstDeparture() }}
        }
        · {{ statusLabel(incident.status) }}
      </p>
      <!-- Contrato 41: corregir la dirección o marcar el punto en medio de la emergencia. -->
      @if (!incident.location && incident.status !== 'CLOSED') {
        <app-notice variant="warning" icon="map-pin-off">
          Sin ubicación en el mapa: márcala para ver carros cercanos, grifos y rutas.
          <button actions app-button type="button" variant="tonal" (click)="$changeLocation.emit()">Marcar ubicación</button>
        </app-notice>
      } @else if (incident.status !== 'CLOSED' || $changedText()) {
        <p class="text-caption flex items-center gap-1.5">
          <app-icon name="map-pin" [size]="14" class="text-muted-foreground" />
          <span class="text-muted-foreground">{{ $changedText() ?? 'Ubicación de la llamada' }}</span>
          @if (incident.status !== 'CLOSED') {
            <button type="button" class="text-accent ml-auto font-bold underline-offset-4 hover:underline" (click)="$changeLocation.emit()">Cambiar ubicación</button>
          }
        </p>
      }
      <p class="text-caption flex items-center gap-1.5">
        <app-icon name="user" [size]="14" class="text-muted-foreground" />
        @if (incident.commander; as commander) {
          <span>
            {{ commanderTitle(incident.command?.effectiveSci) }}: <b>{{ commander.roleName ? commander.roleName + ' ' : '' }}{{ commander.name }}</b>
            <span class="text-muted-foreground">· {{ assignedVia(commander.assignedVia) }} {{ time(commander.since) }}</span>
          </span>
        } @else {
          <span class="text-muted-foreground">Sin oficial a cargo</span>
        }
        @if (incident.status !== 'CLOSED') {
          <button type="button" class="text-accent ml-auto font-bold underline-offset-4 hover:underline" (click)="$assignCommander.emit()">{{ incident.commander ? 'Cambiar' : 'Asignar' }}</button>
        }
      </p>
      @if ($coverage().length) {
        <div class="flex flex-wrap gap-1.5">
          @for (chip of $coverage(); track chip.text) {
            <span
              class="text-caption inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold"
              [class]="chip.complete ? 'bg-success-muted text-success-muted-foreground' : 'bg-warning-muted text-warning'">
              <app-icon [name]="chip.complete ? 'check' : 'clock'" [size]="14" [strokeWidth]="2.4" />
              {{ chip.text }}
            </span>
          }
        </div>
      }
      @if (sciLabel(incident.command?.effectiveSci, incident.isDrill); as sci) {
        <span class="text-caption bg-info-muted text-info inline-flex items-center gap-1 self-start rounded-full px-2.5 py-1 font-bold">
          <app-icon name="flag" [size]="14" [strokeWidth]="2.4" />
          {{ sci }}
        </span>
      }
      <a app-button variant="tonal" class="self-start" [routerLink]="['/dispatch/incidents', incident.id, 'map']">
        <app-icon name="map" [size]="20" />
        Mapa táctico
      </a>
    </header>

    <!-- T-150 · contrato 68: víctimas múltiples. La central lo activa y ve el conteo; «Ver víctimas» abre el tablero. -->
    <div class="border-border border-b px-4 py-3">
      <app-mass-casualty-mode
        [incidentId]="incident.id"
        [mode]="incident.massCasualty"
        [editable]="incident.status !== 'CLOSED'"
        (changed)="$massCasualtyChanged.emit($event)"
        (open)="$openVictims.emit()" />
    </div>

    <ng-content select="[missingPersons]" />

    @if ($firstActions().length) {
      <div class="border-border border-b px-4 py-1">
        <app-first-actions compact expanded [actions]="$firstActions()" />
      </div>
    }

    @if (incident.nearbyHydrants) {
      <div class="border-border border-b px-4 py-3">
        <app-nearby-hydrants compact [actionable]="$open()" [nearby]="incident.nearbyHydrants" (picked)="$hydrantPicked.emit($event)" />
      </div>
    }

    @if (incident.nearbyAeds) {
      <div class="border-border border-b px-4 py-3">
        <app-nearby-aeds compact phone [actionable]="$open()" [nearby]="incident.nearbyAeds" (picked)="$aedPicked.emit($event)" />
      </div>
    }

    @if ($attackCard(); as card) {
      <div class="border-border border-b px-4 py-3">
        <app-attack-card compact [noteAction]="$open()" [card]="card" (addNote)="$addNote.emit()" (fileOpened)="openFile($event)" />
      </div>
    }

    @if (incident.interfaceZones?.length) {
      <div class="border-border border-b px-4 py-3">
        <app-interface-zones-card compact fetch [zones]="incident.interfaceZones" />
      </div>
    }

    <section class="border-border flex flex-col gap-1 border-b px-4 py-3" aria-labelledby="dispatches-title">
      <div class="flex items-center gap-2">
        <app-section-label id="dispatches-title" class="grow">Carros en esta emergencia</app-section-label>
        @if ($open()) {
          <button app-button variant="text" type="button" class="min-h-touch" (click)="$dispatchMore.emit()">
            <app-icon name="plus" [size]="18" />
            Despachar carro
          </button>
        }
      </div>
      @for (dispatch of incident.dispatches; track dispatch.id) {
        <button
          type="button"
          class="text-body min-h-touch active:bg-muted hover:bg-muted -mx-2 flex items-center gap-3 rounded-lg px-2 text-left"
          [attr.aria-label]="'Cambiar estado de ' + dispatch.vehicleCode + ': ' + statusOf(dispatch)"
          (click)="$changeDispatch.emit(dispatch)">
          <span class="size-2.5 shrink-0 rounded-full" [class]="dotOf(dispatch)" aria-hidden="true"></span>
          <span class="text-body-lg w-12 shrink-0 font-mono">{{ dispatch.vehicleCode }}</span>
          <span class="grow">{{ statusOf(dispatch) }} · {{ eta(dispatch) ?? time(dispatch.statusAt) }}</span>
          @if (dispatch.task) {
            <span class="text-muted-foreground">{{ taskText(dispatch.task) }}</span>
          }
          <!-- Contrato 21: el grifo del que toma agua. -->
          @if (dispatch.connectedHydrant; as connected) {
            <span class="text-muted-foreground flex items-center gap-1 whitespace-nowrap"><app-icon name="plug" [size]="16" />grifo {{ connected.hydrant ?? '' }}</span>
          }
          <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
        </button>
      } @empty {
        <p class="text-body text-muted-foreground py-1">Sin carros despachados.</p>
      }
    </section>

    <!-- Voluntarios: respuestas a la alarma y asistencia (contrato 15), las pone quien usa el detalle. -->
    <section class="border-border border-b px-4 py-3 empty:hidden" aria-label="Voluntarios"><ng-content select="[attendance]" /></section>

    <section class="border-border flex flex-col gap-2 border-b px-4 py-3" aria-labelledby="agencies-title">
      <app-section-label id="agencies-title">Avisos a instituciones</app-section-label>
      <div class="flex flex-wrap gap-1.5">
        @for (line of incident.agencyNotifications; track line.code + (line.notification?.id ?? '')) {
          @if (line.notification; as notification) {
            <span class="text-caption bg-success-muted text-success-muted-foreground inline-flex min-h-9 items-center gap-1 rounded-full px-3 font-bold">
              <app-icon name="check" [size]="14" [strokeWidth]="2.6" />
              {{ agencyLabel(line) }} {{ time(notification.notifiedAt) }}
            </span>
          } @else {
            <button
              type="button"
              class="text-caption border-inactive text-foreground active:bg-muted inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed px-3 font-bold"
              [disabled]="!$open()"
              [attr.aria-label]="'Registrar aviso a ' + agencyLabel(line)"
              (click)="$notify.emit(line)">
              <app-icon name="phone" [size]="14" />
              {{ agencyLabel(line) }}{{ line.fromFinding ? ' · sugerido por el hallazgo' : '' }}
            </button>
          }
        }
        @if ($open()) {
          <button type="button" class="text-caption text-accent min-h-9 rounded-full px-2 font-bold" (click)="$addAgency.emit()">+ Otro aviso</button>
        }
      </div>
      <!-- T-067 · contrato 43: un enlace de solo lectura, sin datos personales, para Carabineros, el SAMU o el municipio. -->
      @if (!incident.isDrill) {
        <button app-button variant="text" type="button" class="self-start" (click)="$share.emit()">
          <app-icon name="share-2" [size]="18" />
          Compartir con una institución
        </button>
      }
      <!-- T-151 · contrato 72: la instrucción para los vecinos de una zona dibujada en el mapa táctico. -->
      @if ($open()) {
        <button app-button variant="text" type="button" class="self-start" (click)="$communityAlert.emit()">
          <app-icon name="megaphone" [size]="18" />
          Avisar a la comunidad
        </button>
      }
    </section>

    @if ($open()) {
      <div class="flex flex-wrap gap-2 px-4 py-3">
        @if (incident.status === 'ACTIVE') {
          <button app-button variant="tonal" type="button" (click)="$markControlled.emit()">Controlado</button>
        }
        <button app-button variant="tonal" type="button" (click)="$closeIncident.emit()">Cierre operativo</button>
      </div>
    } @else {
      <p class="text-body text-muted-foreground px-4 py-3">Con cierre operativo: los carros aún pueden informar su regreso.</p>
    }
  `,
})
export class IncidentDetailComponent {
  readonly $incident = input.required<IncidentDetail>({ alias: 'incident' });
  protected readonly title = incidentTitle;
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $firstActions = input<readonly string[]>([], { alias: 'firstActions' });
  readonly $changeDispatch = output<DispatchDetail>({ alias: 'changeDispatch' });
  readonly $notify = output<AgencyLine>({ alias: 'notify' });
  readonly $addAgency = output<void>({ alias: 'addAgency' });
  readonly $dispatchMore = output<void>({ alias: 'dispatchMore' });
  readonly $markControlled = output<void>({ alias: 'markControlled' });
  readonly $closeIncident = output<void>({ alias: 'closeIncident' });
  /** El mando por radio: la central lo asigna (contrato 11). */
  readonly $assignCommander = output<void>({ alias: 'assignCommander' });
  /** Contrato 20: un grifo cercano tocado, para cambiar su estado. */
  readonly $hydrantPicked = output<string>({ alias: 'hydrantPicked' });
  /** Un DEA cercano (contrato 31): abre su ficha y el cambio de estado. */
  readonly $aedPicked = output<string>({ alias: 'aedPicked' });

  /** Contrato 30: nota del lugar desde la central. */
  readonly $addNote = output<void>({ alias: 'addNote' });
  /** Contrato 41: abrir «Ubicación de la emergencia». */
  readonly $changeLocation = output<void>({ alias: 'changeLocation' });
  /** Contrato 43: abrir «Compartir con una institución». */
  readonly $share = output<void>({ alias: 'share' });
  readonly $communityAlert = output<void>({ alias: 'communityAlert' });
  /** Contrato 68: «Ver víctimas» y el modo recién cambiado (para volver a pedir el detalle). */
  readonly $openVictims = output<void>({ alias: 'openVictims' });
  readonly $massCasualtyChanged = output<MassCasualtyMode>({ alias: 'massCasualtyChanged' });
  protected readonly $changedText = computed(() => addressChangedText(this.$incident().address));
  protected readonly commanderTitle = commanderTitle;
  protected readonly assignedVia = assignedViaText;
  protected readonly sciLabel = commandModeLabel;
  protected readonly taskText = taskText;

  readonly #files = inject(FilesService);
  readonly #toast = inject(ToastService);
  protected readonly time = clockTime;
  protected readonly $attackCard = computed(() => toAttackCard(this.$incident().attackCard));
  protected readonly $open = computed(() => !['OPERATIONALLY_CLOSED', 'CLOSED'].includes(this.$incident().status));
  protected readonly $elapsed = computed(() => duration(this.$incident().createdAt, this.$now()));
  protected readonly $firstDeparture = computed(() => {
    const incident = this.$incident();
    return incident.firstDepartureAt ? duration(incident.createdAt, incident.firstDepartureAt, false) : null;
  });
  protected readonly $coverage = computed(() => coverageChips(this.$incident().coverage));

  /** «llega en 4 min» de un carro en ruta (contrato 30), descontado desde su hora de llegada. */
  protected eta(dispatch: DispatchDetail): string | null {
    if (dispatch.vehicleStatus !== 'EN_ROUTE') return null;
    const minutes = minutesUntil(dispatch.arrivalAt, this.$now().getTime()) ?? dispatch.etaMinutes;
    return minutes === null ? null : `llega en ${minutes} min`;
  }

  /** Plano o foto de la ficha del lugar: la URL firmada se pide al abrirlo (contrato 29). */
  protected openFile(fileId: string) {
    const target = window.open('', '_blank');
    void this.#files.renew(fileId).then((signed) => {
      if (signed && target) target.location.href = signed.url;
      else {
        target?.close();
        this.#toast.show('El archivo ya no está disponible.', 'warning');
      }
    });
  }

  protected statusOf(dispatch: DispatchDetail): string {
    return DISPATCH_STATUS_LABELS[dispatch.vehicleStatus] ?? dispatch.vehicleStatus;
  }

  protected dotOf(dispatch: DispatchDetail): string {
    return DOT[DISPATCH_STATUS_TONE[dispatch.vehicleStatus] ?? 'inactive'];
  }

  protected statusLabel(status: string): string {
    return INCIDENT_STATUS_LABELS[status] ?? status;
  }

  protected agencyLabel(line: AgencyLine): string {
    const detail = line.notification?.detail;
    return detail || AGENCY_LABELS[line.code] || line.name || line.code;
  }
}
