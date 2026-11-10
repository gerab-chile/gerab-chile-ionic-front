import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, HeadingComponent, IconComponent, SectionLabelComponent } from 'src/ui';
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
type Responders = IncidentDetail['responders'][number];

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
 * cierre operativo). La bitácora va aparte (app-event-log).
 */
@Component({
  selector: 'app-incident-detail',
  imports: [ButtonComponent, HeadingComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col border', role: 'region', '[attr.aria-label]': "'Emergencia ' + $incident().number" },
  template: `
    @let incident = $incident();
    <header class="border-accent border-border flex flex-col gap-2 border-t-4 border-b px-4 pt-3.5 pb-3">
      <div class="flex items-baseline gap-2.5">
        @if (incident.type) {
          <span app-heading level="alarm-title" class="text-accent whitespace-nowrap">{{ incident.type.code }}</span>
        }
        <h2 app-heading level="card-title" class="grow">{{ incident.type?.name ?? 'Sin clave' }}</h2>
        <span class="text-body-lg font-mono" [attr.aria-label]="'Tiempo desde la alarma ' + $elapsed()">{{ $elapsed() }}</span>
      </div>
      <p class="text-caption text-muted-foreground">
        Emergencia {{ incident.number }} · {{ incident.address.label ?? 'Punto marcado en el mapa' }}
        @if (incident.reference) {
          · {{ incident.reference }}
        }
        @if ($firstDeparture()) {
          · alarma → 1ª salida {{ $firstDeparture() }}
        }
        · {{ statusLabel(incident.status) }}
      </p>
      <p class="text-caption flex items-center gap-1.5">
        <app-icon name="user" [size]="14" class="text-muted-foreground" />
        @if (incident.commander; as commander) {
          <span>
            A cargo (7-0): <b>{{ commander.roleName ? commander.roleName + ' ' : '' }}{{ commander.name }}</b>
            <span class="text-muted-foreground">· {{ commander.assignedVia === 'DISPATCH_CENTER' ? 'asignado por la central' : 'tomó el mando' }} {{ time(commander.since) }}</span>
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
    </header>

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
          <span class="grow">{{ statusOf(dispatch) }} · {{ time(dispatch.statusAt) }}</span>
          @if (dispatch.task) {
            <span class="text-muted-foreground">{{ dispatch.task }}</span>
          }
          <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
        </button>
      } @empty {
        <p class="text-body text-muted-foreground py-1">Sin carros despachados.</p>
      }
    </section>

    <section class="border-border flex flex-col gap-1.5 border-b px-4 py-3" aria-labelledby="responders-title">
      <app-section-label id="responders-title">Voluntarios</app-section-label>
      @for (company of incident.responders; track company.companyId) {
        <details class="group">
          <summary class="text-body min-h-touch active:bg-muted -mx-2 flex cursor-pointer list-none items-center gap-2 rounded-lg px-2">
            <span class="w-14 font-bold">{{ company.companyNumber }}ª Cía</span>
            <span class="grow">{{ respondersLine(company) }}</span>
            <app-icon name="chevron-down" [size]="18" class="text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <ul class="flex flex-col pb-1 pl-16">
            @for (person of company.people; track person.firefighterId) {
              <li class="text-body flex items-center gap-2 py-1">
                <span class="size-2 shrink-0 rounded-full" [class]="responseDot(person.response)" aria-hidden="true"></span>
                <span class="grow">{{ person.name }}</span>
                <span class="text-caption text-muted-foreground">
                  {{ responseLabel(person.response, person.silent) }}{{ person.respondedAt ? ' · ' + time(person.respondedAt) : '' }}{{ person.etaMinutes !== null ? ' · ' + person.etaMinutes + ' min' : '' }}
                </span>
              </li>
            }
          </ul>
        </details>
      } @empty {
        <p class="text-body text-muted-foreground">Ningún voluntario recibió la alarma todavía.</p>
      }
    </section>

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
              {{ agencyLabel(line) }}
            </button>
          }
        }
        @if ($open()) {
          <button type="button" class="text-caption text-accent min-h-9 rounded-full px-2 font-bold" (click)="$addAgency.emit()">+ Otro aviso</button>
        }
      </div>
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
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $changeDispatch = output<DispatchDetail>({ alias: 'changeDispatch' });
  readonly $notify = output<AgencyLine>({ alias: 'notify' });
  readonly $addAgency = output<void>({ alias: 'addAgency' });
  readonly $dispatchMore = output<void>({ alias: 'dispatchMore' });
  readonly $markControlled = output<void>({ alias: 'markControlled' });
  readonly $closeIncident = output<void>({ alias: 'closeIncident' });
  /** El mando por radio: la central lo asigna (contrato 11). */
  readonly $assignCommander = output<void>({ alias: 'assignCommander' });

  protected readonly time = clockTime;
  protected readonly $open = computed(() => !['OPERATIONALLY_CLOSED', 'CLOSED'].includes(this.$incident().status));
  protected readonly $elapsed = computed(() => duration(this.$incident().createdAt, this.$now()));
  protected readonly $firstDeparture = computed(() => {
    const incident = this.$incident();
    return incident.firstDepartureAt ? duration(incident.createdAt, incident.firstDepartureAt, false) : null;
  });
  protected readonly $coverage = computed(() => coverageChips(this.$incident().coverage));

  protected statusOf(dispatch: DispatchDetail): string {
    return DISPATCH_STATUS_LABELS[dispatch.vehicleStatus] ?? dispatch.vehicleStatus;
  }

  protected dotOf(dispatch: DispatchDetail): string {
    return DOT[DISPATCH_STATUS_TONE[dispatch.vehicleStatus] ?? 'inactive'];
  }

  protected statusLabel(status: string): string {
    return INCIDENT_STATUS_LABELS[status] ?? status;
  }

  /** «4 van · 1 directo · 2 no pueden · 6 sin respuesta · 3 sin cuenta». */
  protected respondersLine(company: Responders): string {
    const parts = [
      company.goingToStation ? `${company.goingToStation} ${company.goingToStation === 1 ? 'va' : 'van'}` : null,
      company.goingToScene ? `${company.goingToScene} directo` : null,
      company.notAvailable ? `${company.notAvailable} no ${company.notAvailable === 1 ? 'puede' : 'pueden'}` : null,
      company.noResponse ? `${company.noResponse} sin respuesta` : null,
      company.withoutAccount ? `${company.withoutAccount} sin cuenta` : null,
    ];
    return parts.filter(Boolean).join(' · ') || 'Sin voluntarios';
  }

  protected responseLabel(response: string | null, silent: boolean): string {
    if (response === 'GOING_TO_STATION') return 'Va al cuartel';
    if (response === 'GOING_TO_SCENE') return 'Va directo';
    if (response === 'NOT_AVAILABLE') return 'No puede';
    return silent ? 'Con 0-8 (aviso sin sonido)' : 'Sin respuesta';
  }

  protected responseDot(response: string | null): string {
    if (response === 'GOING_TO_STATION' || response === 'GOING_TO_SCENE') return 'bg-success';
    if (response === 'NOT_AVAILABLE') return 'bg-accent';
    return 'bg-inactive';
  }

  protected agencyLabel(line: AgencyLine): string {
    const detail = line.notification?.detail;
    return detail || AGENCY_LABELS[line.code] || line.name || line.code;
  }
}
