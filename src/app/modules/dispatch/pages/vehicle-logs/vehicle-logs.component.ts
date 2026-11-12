import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { CLOSE_WARNING_LABELS } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import {
  ButtonComponent,
  CentralHeaderComponent,
  ChipComponent,
  DATA_TABLE,
  EmptyStateComponent,
  HeadingComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  ToastService,
  TplStationScreenComponent,
  SKELETONS,
} from 'src/ui';
import { VehicleLogStatus } from 'src/app/core/api/operations/models';
import { centralNavFor, clockTime, VehicleLogsApi, VehicleLogSummary } from '../../data-access';
import { MaterialNavComponent } from '../shared/material-nav.component';
import { CentralCloseFormComponent } from './ui/central-close-form.component';
import { VehicleLogDetailComponent } from './ui/vehicle-log-detail.component';
import { reviewError, VehicleLogReview, VehicleLogReviewComponent } from './ui/vehicle-log-review.component';

type Tab = Extract<VehicleLogStatus, 'OPEN' | 'PENDING_VALIDATION'>;
const REFRESH_MS = 30_000;

/**
 * Bitácoras de los carros en la central (contrato 10, punto 12 · M6): «Sin cerrar» (carros que ya volvieron y no cerraron
 * en la tablet) y «Por validar» (cerradas, esperan al oficial). Al elegir una, a la derecha: el cierre desde la central
 * o la bitácora cerrada. La aprobación es de M7.
 */
@Component({
  selector: 'app-vehicle-logs',
  imports: [...SKELETONS, 
    TplStationScreenComponent,
    CentralHeaderComponent,
    ...DATA_TABLE,
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    HeadingComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    CentralCloseFormComponent,
    MaterialNavComponent,
    VehicleLogDetailComponent,
    VehicleLogReviewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-tpl-station-screen asideAt="end">
      <app-central-header tplHeader [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" subtitle="Material mayor · bitácoras de los carros" [nav]="$central().nav" [homeLink]="$central().homeLink" />

      <app-material-nav active="logs" />
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 app-heading>Bitácoras</h1>
        <app-segmented class="min-w-80" label="Bitácoras" [options]="$tabs()" [value]="$tab()" (valueChange)="pickTab($event)" />
      </div>
      @if ($loadError()) {
        <app-notice variant="warning">No pudimos actualizar. Se muestra lo último que llegó.</app-notice>
      }

      @if ($rows(); as rows) {
        @if (rows.length) {
          <div app-table-card>
            <table app-table>
              <thead>
                <tr>
                  <th app-th>Carro</th>
                  <th app-th>Emergencia</th>
                  <th app-th>{{ $tab() === 'OPEN' ? 'Volvió' : 'Cerrada' }}</th>
                  <th app-th>{{ $tab() === 'OPEN' ? 'Bitácora' : 'Avisos' }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows; track row.dispatchId) {
                  <tr app-tr selectable [selected]="row.dispatchId === $selectedId()" (click)="select(row.dispatchId)">
                    <td app-td class="font-mono font-bold">{{ row.vehicleCode }}</td>
                    <td app-td>N° {{ row.incidentNumber }}</td>
                    <td app-td class="font-mono">{{ $tab() === 'OPEN' ? when(row.returnedAt) : when(row.closedAt) }}</td>
                    <td app-td>
                      <div class="flex flex-wrap gap-1.5">
                        @if ($tab() === 'OPEN') {
                          <app-chip [variant]="row.vehicleLogId ? 'warning' : 'neutral'" dot>{{ row.vehicleLogId ? 'Abierta en la tablet' : 'Salió sin tablet' }}</app-chip>
                          @if (row.returnedReason) {
                            <app-chip variant="critical" [attr.title]="row.returnedReason">Devuelta · {{ row.returnedReason }}</app-chip>
                          }
                        } @else {
                          <app-chip>{{ row.closedVia === 'DISPATCH_CENTER' ? 'Central' : 'Tablet' }}</app-chip>
                          @for (warning of row.warnings; track warning) {
                            <app-chip variant="warning" [attr.title]="warningLabels[warning]">{{ shortWarning(warning) }}</app-chip>
                          }
                          @if (row.maintenanceRequested) {
                            <app-chip variant="info">Mantención</app-chip>
                          }
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <app-empty-state
            icon="clipboard-check"
            [title]="$tab() === 'OPEN' ? 'No hay bitácoras sin cerrar' : 'No hay bitácoras por validar'"
            [description]="$tab() === 'OPEN' ? 'Cada carro que vuelve al cuartel (6-10) aparece aquí hasta que se cierra su bitácora.' : 'Las bitácoras cerradas esperan aquí la validación del oficial.'" />
        }
      } @else if (!$loadError()) {
        <app-table-skeleton [rows]="5" [columns]="4" label="Cargando las bitácoras…" />
      }

      <ng-container tplAside>
        @if ($selected(); as row) {
          <section class="bg-card border-border rounded-card flex flex-col gap-4 border p-4" aria-labelledby="log-title">
            <div class="flex items-start justify-between gap-3">
              <div class="flex flex-col">
                <h2 app-heading level="card-title" id="log-title"><span class="font-mono">{{ row.vehicleCode }}</span> · Emergencia N° {{ row.incidentNumber }}</h2>
                @if ($draft(); as draft) {
                  <p class="text-body text-muted-foreground">{{ draft.incidentType ? draft.incidentType.code + ' · ' + draft.incidentType.name : 'Sin tipo' }}</p>
                }
              </div>
              <button app-button variant="text" type="button" aria-label="Ocultar el detalle" (click)="select(null)">Ocultar</button>
            </div>

            @if ($draft(); as draft) {
              @if (draft.vehicleLog; as log) {
                <app-vehicle-log-detail [draft]="draft" [log]="log" />
                @if (log.status === 'PENDING_VALIDATION') {
                  <app-vehicle-log-review [logId]="log.id" [saving]="$saving()" [error]="$reviewError()" (reviewed)="review(row, log.id, $event)" />
                }
              } @else {
                @if (draft.returned; as returned) {
                  <app-notice variant="warning" [title]="'Devuelta por ' + (returned.by ?? 'el oficial') + ' · ' + when(returned.at)">«{{ returned.reason }}»</app-notice>
                }
                @if ($central().homeLink === '/dispatch') {
                  <app-section-label>Cerrar desde la central</app-section-label>
                  <p class="text-body text-muted-foreground">{{ row.vehicleCode }} ya está en el cuartel. Revisa los datos con la tripulación y cierra.</p>
                  <app-central-close-form [draft]="draft" [saving]="$saving()" [error]="$closeError()" (submitClose)="close(row, $event)" />
                } @else {
                  <p class="text-body text-muted-foreground">{{ row.vehicleCode }} todavía no cierra su bitácora. Se cierra en la tablet del carro o en la central.</p>
                }
              }
            } @else if (draftResource.error()) {
              <app-notice variant="critical">No pudimos cargar la bitácora. Vuelve a intentarlo.</app-notice>
              <button app-button variant="tonal" type="button" (click)="draftResource.reload()">Reintentar</button>
            } @else {
              <app-list-skeleton [rows]="6" label="Cargando la bitácora…" />
            }
          </section>
        } @else {
          <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4">
            <app-section-label>Bitácoras de los carros</app-section-label>
            <p class="text-body text-muted-foreground">
              Elige una salida. Las «sin cerrar» se pueden cerrar aquí cuando el carro está en el cuartel; las «por validar» las aprueba o devuelve el oficial o la central.
            </p>
          </section>
        }
      </ng-container>
    </app-tpl-station-screen>
  `,
})
export class VehicleLogsComponent {
  readonly #api = inject(VehicleLogsApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  /** El encabezado de la central, o solo Material mayor para quien no opera la central. */
  readonly $central = computed(() => centralNavFor(this.#whoami.$permissions()));
  protected readonly warningLabels = CLOSE_WARNING_LABELS;
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);

  /** La pestaña y la salida elegida van en la URL: `?status=PENDING_VALIDATION&dispatch=…`. */
  readonly $tab = signal<Tab>(this.#route.snapshot.queryParamMap.get('status') === 'PENDING_VALIDATION' ? 'PENDING_VALIDATION' : 'OPEN');
  readonly $selectedId = signal<string | null>(this.#route.snapshot.queryParamMap.get('dispatch'));
  readonly $lists = signal<Record<Tab, VehicleLogSummary[]> | null>(null);
  readonly $loadError = signal(false);
  readonly $saving = signal(false);
  readonly $closeError = signal<string | null>(null);
  readonly $reviewError = signal<string | null>(null);
  #closeId = crypto.randomUUID();

  readonly $tabs = computed<SegmentedOption<Tab>[]>(() => {
    const lists = this.$lists();
    const count = (tab: Tab) => (lists ? ` · ${lists[tab].length}` : '');
    return [
      { value: 'OPEN', label: `Sin cerrar${count('OPEN')}` },
      { value: 'PENDING_VALIDATION', label: `Por validar${count('PENDING_VALIDATION')}` },
    ];
  });
  readonly $rows = computed(() => this.$lists()?.[this.$tab()] ?? null);
  readonly $selected = computed(() => {
    const id = this.$selectedId();
    const lists = this.$lists();
    return id && lists ? ([...lists.OPEN, ...lists.PENDING_VALIDATION].find((row) => row.dispatchId === id) ?? null) : null;
  });

  readonly draftResource = rxResource({ params: () => this.$selected()?.dispatchId, stream: ({ params }) => this.#api.draft(params) });
  readonly $draft = computed(() => (this.draftResource.hasValue() ? this.draftResource.value() : null));

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['vehicle-log.changed'], pollMs: REFRESH_MS })
      .pipe(
        switchMap(() =>
          forkJoin({ OPEN: this.#api.list('OPEN'), PENDING_VALIDATION: this.#api.list('PENDING_VALIDATION') }).pipe(
            map((lists) => ({ lists })),
            catchError(() => of({ lists: null })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ lists }) => {
        this.$loadError.set(!lists);
        if (lists) this.$lists.set(lists);
      });
  }

  pickTab(tab: Tab) {
    this.$tab.set(tab);
    this.select(null);
  }

  select(dispatchId: string | null) {
    this.$selectedId.set(dispatchId);
    this.$closeError.set(null);
    this.$reviewError.set(null);
    this.#closeId = crypto.randomUUID();
    void this.#router.navigate([], { queryParams: { status: this.$tab(), dispatch: dispatchId }, replaceUrl: true });
  }

  close(row: VehicleLogSummary, input: Parameters<CentralCloseFormComponent['$submitClose']['emit']>[0]) {
    this.$saving.set(true);
    this.$closeError.set(null);
    this.#api.close(row.dispatchId, { ...input, id: this.#closeId, closedAt: new Date().toISOString() }).subscribe({
      next: (log) => {
        this.$saving.set(false);
        const warnings = log.warnings.length ? ` Con ${log.warnings.length === 1 ? 'un aviso' : log.warnings.length + ' avisos'}.` : '';
        this.#toast.show(`Bitácora de ${row.vehicleCode} cerrada y enviada a validación.${warnings}`, 'success');
        this.#moveToPending(row);
      },
      error: (error) => {
        this.$saving.set(false);
        const { code } = readApiError(error);
        if (code === 'VEHICLE_LOG_ALREADY_CLOSED') {
          this.#toast.show(`La bitácora de ${row.vehicleCode} ya estaba cerrada.`, 'warning');
          return this.#moveToPending(row);
        }
        this.$closeError.set(
          code === 'VEHICLE_NOT_IN_STATION'
            ? `${row.vehicleCode} todavía no vuelve al cuartel. Marca su 6-10 en la emergencia y cierra después.`
            : code === 'INVALID_OCCURRED_AT'
              ? 'La hora del equipo no calza. Revisa la fecha y hora del computador.'
              : readApiError(error).status === 0
                ? 'No hay conexión. Lo escrito sigue en pantalla; vuelve a intentarlo.'
                : 'No pudimos cerrar la bitácora. Vuelve a intentarlo.',
        );
      },
    });
  }

  /** Aprobar o devolver (contrato 11): sale de «Por validar»; devuelta, vuelve a «Sin cerrar» con el motivo. */
  review(row: VehicleLogSummary, vehicleLogId: string, review: VehicleLogReview) {
    this.$saving.set(true);
    this.$reviewError.set(null);
    const request =
      review.action === 'approve'
        ? this.#api.approve(vehicleLogId, { id: this.#closeId, ...(review.note ? { note: review.note } : {}) })
        : this.#api.returnLog(vehicleLogId, { id: this.#closeId, reason: review.reason });
    request.subscribe({
      next: () => {
        this.$saving.set(false);
        this.#toast.show(review.action === 'approve' ? `Bitácora de ${row.vehicleCode} aprobada.` : `Bitácora de ${row.vehicleCode} devuelta a la tripulación.`, 'success');
        this.#reloadLists();
      },
      error: (error) => {
        this.$saving.set(false);
        const { text, taken } = reviewError(error);
        if (!taken) return this.$reviewError.set(text);
        this.#toast.show(text, 'warning');
        this.#reloadLists();
      },
    });
  }

  #reloadLists() {
    forkJoin({ OPEN: this.#api.list('OPEN'), PENDING_VALIDATION: this.#api.list('PENDING_VALIDATION') }).subscribe({
      next: (lists) => {
        this.$lists.set(lists);
        this.select(null);
      },
    });
  }

  /** Cerrada: pasa a «Por validar» y se muestra ahí, ya cerrada. */
  #moveToPending(row: VehicleLogSummary) {
    this.$tab.set('PENDING_VALIDATION');
    forkJoin({ OPEN: this.#api.list('OPEN'), PENDING_VALIDATION: this.#api.list('PENDING_VALIDATION') }).subscribe({
      next: (lists) => {
        this.$lists.set(lists);
        this.select(row.dispatchId);
        this.draftResource.reload();
      },
    });
  }

  protected when(iso: string | null): string {
    if (!iso) return '—';
    const date = new Date(iso);
    const today = new Date().toDateString() === date.toDateString();
    return today ? clockTime(iso) : `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${clockTime(iso)}`;
  }

  /** «Km atrás», «Km de más», «Horómetro», «Agua», «Combustible bajo». */
  protected shortWarning(code: keyof typeof CLOSE_WARNING_LABELS): string {
    return { ODOMETER_BACKWARDS: 'Km atrás', ODOMETER_JUMP: 'Km de más', PUMP_HOURS_BACKWARDS: 'Horómetro', PUMP_HOURS_JUMP: 'Horómetro', WATER_OVER_CAPACITY: 'Agua', LOW_FUEL: 'Combustible bajo' }[code];
  }
}
