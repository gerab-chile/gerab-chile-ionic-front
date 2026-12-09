import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, exhaustMap, finalize, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { ThemeService } from 'src/app/core/services/theme.service';
import { WhoamiService } from 'src/app/core/services/whoami';
import { saveFile } from 'src/app/modules/dispatch/data-access';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  FieldComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapPoint,
  MapShape,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  ToastService,
} from 'src/ui';
import {
  afterFireErrorText,
  clock,
  COST_KIND_LABELS,
  Damage,
  damageShapes,
  errorCode,
  incidentLabel,
  MANUAL_COST_LABELS,
  ManualCostKind,
  MATERIAL_REASON_LABELS,
  minutesText,
  money,
  numberText,
  REPORT_STATUS_LABELS,
  WildfireReport,
} from './after-fire';
import { AfterFireApi } from './after-fire.api';
import { WildfireReportPrintComponent } from './wildfire-report-print.component';

interface ManualRow {
  id: string;
  kind: ManualCostKind;
  description: string;
  amount: string;
}

/**
 * «Informe del incendio» (contrato 56): se arma solo con lo que ya está en GERAB (perímetro, carros, personas, agua,
 * material, daños y gastos de tesorería unidos) y se completa a mano (otros costos, costo de reposición del material,
 * notas). Un dato que falta dice «sin dato» y por qué, nunca 0. Quien tomó el 7-0 o cierra emergencias lo cierra
 * (congela) después del cierre operativo y lo reabre con motivo. Se imprime, sale en CSV y como «Solicitud de reembolso».
 */
@Component({
  selector: 'app-wildfire-report',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    IconComponent,
    InputComponent,
    MapComponent,
    NoteSheetComponent,
    NoticeComponent,
    RouterLink,
    SectionLabelComponent,
    SegmentedComponent,
    WildfireReportPrintComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @if ($report(); as r) {
      @let editing = r.canEdit && r.status === 'DRAFT';
      <div class="flex flex-wrap items-center gap-2">
        <app-chip [variant]="r.status === 'CLOSED' ? 'success' : 'warning'">
          <app-icon [name]="r.status === 'CLOSED' ? 'lock' : 'pencil'" [size]="14" />{{ statusLabels[r.status] }}
        </app-chip>
        @if (r.isDrill) {
          <app-chip variant="warning"><app-icon name="flag" [size]="14" />Simulacro</app-chip>
        }
        <span class="text-caption text-muted-foreground grow">
          {{ r.status === 'CLOSED' ? 'Cerrado ' + when(r.closedAt) + (r.closedBy ? ' por ' + r.closedBy : '') : r.readyAt ? 'Listo para revisar desde ' + when(r.readyAt) : 'Se recalcula con cada cambio de la emergencia.' }}
        </span>
      </div>

      <div class="flex flex-wrap gap-2">
        <button app-button type="button" variant="tonal" (click)="print(false)"><app-icon name="printer" [size]="18" />Imprimir informe</button>
        <button app-button type="button" variant="tonal" (click)="print(true)"><app-icon name="receipt" [size]="18" />Solicitud de reembolso</button>
        <button app-button type="button" variant="text" [loading]="$busy() === 'csv'" (click)="exportCsv()"><app-icon name="download" [size]="18" />CSV</button>
      </div>

      @if (r.missing.length) {
        <app-notice variant="warning" title="Datos que faltan (no suman al total)">
          <ul class="list-disc pl-5">
            @for (m of r.missing; track m.code + (m.ref ?? '')) {
              <li>{{ m.text }}</li>
            }
          </ul>
        </app-notice>
      }

      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="wr-summary">
        <h2 id="wr-summary"><app-section-label>Resumen</app-section-label></h2>
        <p class="text-body-lg font-bold">{{ r.summary.typeCode ? r.summary.typeCode + ' · ' : '' }}{{ r.summary.typeName ?? 'Incendio forestal' }} · {{ code() }}</p>
        <p class="text-body text-muted-foreground">{{ r.summary.address ?? 'Sin dirección' }}{{ r.summary.communeName ? ', ' + r.summary.communeName : '' }}</p>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div><dt class="text-caption text-muted-foreground">Alarma</dt><dd class="text-body font-mono">{{ when(r.summary.alarmAt) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">6-7 controlado</dt><dd class="text-body font-mono">{{ when(r.summary.controlledAt) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">Duración</dt><dd class="text-body">{{ minutes(r.summary.durationMinutes) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">Superficie</dt><dd class="text-body font-bold">{{ number(r.summary.hectares, 'ha') }}</dd></div>
        </dl>
        <p class="text-body">Daños: {{ r.damages.protected }} protegidas · {{ r.damages.affected }} con daño · {{ r.damages.destroyed }} destruidas</p>
        @if (r.summary.interfaceZones.length) {
          <p class="text-body">Zonas de interfaz: {{ zonesText() }}</p>
        }
        @if ($perimeter().length) {
          <app-map class="rounded-card border-border h-72 border" label="Perímetro final y daños" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="$center()" [zoom]="14" [shapes]="$perimeter()" />
        }
        @if (r.perimeter.versions.length > 1) {
          <ul class="text-caption text-muted-foreground flex flex-col gap-0.5" aria-label="Avance del perímetro">
            @for (v of r.perimeter.versions; track v.version) {
              <li>{{ v.text }}</li>
            }
          </ul>
        }
      </section>

      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="wr-vehicles">
        <h2 id="wr-vehicles"><app-section-label>Carros</app-section-label></h2>
        @for (v of r.vehicles; track v.vehicleId) {
          <div class="border-border flex flex-col border-b pb-2 last:border-0">
            <span class="text-body-lg font-mono font-bold">{{ v.code }} <span class="text-body text-muted-foreground font-sans font-normal">· {{ minutes(v.minutes) }}</span></span>
            <span class="text-caption text-muted-foreground font-mono">Salida {{ when(v.departedAt) }} · 6-3 {{ when(v.onSceneAt) }} · 6-9 {{ when(v.leftSceneAt) }} · 6-10 {{ when(v.inStationAt) }}</span>
            <span class="text-caption text-muted-foreground">{{ number(v.km, 'km') }} · bomba {{ minutes(v.pumpMinutes) }} · agua {{ number(v.waterUsedLiters, 'l') }} · combustible {{ number(v.fuelLiters, 'l') }}</span>
          </div>
        } @empty {
          <p class="text-body text-muted-foreground">Sin carros despachados.</p>
        }
      </section>

      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="wr-people">
        <h2 id="wr-people"><app-section-label>Personas, agua y abastecimiento</app-section-label></h2>
        @for (c of r.people.companies; track c.name) {
          <p class="text-body"><b>{{ c.name }}</b> · {{ c.people }} {{ c.people === 1 ? 'persona' : 'personas' }} · en terreno {{ minutes(c.fieldMinutes) }} · logística {{ minutes(c.logisticsMinutes) }}</p>
        }
        @for (u of r.people.externalUnits; track u.callSign) {
          <p class="text-body"><b>{{ u.callSign }}</b> · {{ u.agencyName }} · {{ u.people }} personas · {{ minutes(u.minutes) }}</p>
        }
        @for (a of r.people.airAssets; track a.callSign) {
          <p class="text-body"><b>{{ a.callSign }}</b> · {{ a.agencyName ?? a.kind }} · {{ minutes(a.minutes) }}</p>
        }
        <p class="text-body text-muted-foreground">
          Agua: cisternas {{ number(r.water.tankerLiters, 'l') }} · carros {{ number(r.water.vehicleLiters, 'l') }} · {{ r.supply.portions }} raciones · {{ r.supply.donationsIn }} donaciones recibidas
        </p>
        <p class="text-body text-muted-foreground">Salud: {{ r.health.checked }} respondieron · {{ r.health.withSymptoms }} con síntomas · {{ r.health.injuries }} {{ r.health.injuries === 1 ? 'lesión' : 'lesiones' }}</p>
      </section>

      @if (r.material.length) {
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="wr-material">
          <h2 id="wr-material"><app-section-label>Material perdido, dañado o contaminado</app-section-label></h2>
          @for (m of r.material; track m.itemId + m.reason) {
            <div class="flex flex-wrap items-end gap-2">
              <span class="text-body min-w-40 grow">{{ m.quantity }} × {{ m.name }} · {{ reasons[m.reason] ?? m.reason }}</span>
              @if (editing) {
                <app-field label="Costo unitario ($)" [for]="'mat-' + m.itemId + m.reason">
                  <input app-input mono class="w-36" [id]="'mat-' + m.itemId + m.reason" type="number" inputmode="numeric" min="0" [value]="$materialCosts()[m.itemId + '|' + m.reason] ?? ''" (input)="setMaterial(m.itemId, m.reason, $any($event.target).value)" />
                </app-field>
              } @else {
                <span class="text-body font-mono">{{ money(m.total) }}</span>
              }
            </div>
          }
        </section>
      }

      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="wr-costs">
        <h2 id="wr-costs"><app-section-label>Costos</app-section-label></h2>
        <p class="text-body font-bold">Valorización con las tarifas del cuerpo</p>
        @for (c of r.costs.computed; track $index) {
          <p class="text-body flex flex-wrap justify-between gap-2">
            <span>{{ costKinds[c.kind] }} · {{ c.label }} · {{ number(c.quantity, c.unit) }} × {{ money(c.rate) }}</span>
            <span class="font-mono">{{ money(c.amount) }}</span>
          </p>
        } @empty {
          <p class="text-body text-muted-foreground">Sin tarifas. Configúralas en Administración › «Modo forestal» › «Costos».</p>
        }

        <div class="flex flex-wrap items-center gap-2">
          <p class="text-body grow font-bold">Gastos de tesorería unidos a la emergencia</p>
          @if (r.canEdit) {
            <a app-button variant="text" routerLink="/treasury" [queryParams]="{ tab: 'movements', incident: r.incidentId, incidentNumber: r.summary.number }"><app-icon name="plus" [size]="18" />Agregar gasto</a>
          }
        </div>
        @if (r.costs.missingReceipts) {
          <app-notice variant="warning" icon="receipt">{{ r.costs.missingReceipts }} {{ r.costs.missingReceipts === 1 ? 'gasto no tiene' : 'gastos no tienen' }} comprobante. Súbelo en Tesorería antes de pedir el reembolso.</app-notice>
        }
        @for (e of r.costs.expenses; track e.movementId) {
          <p class="text-body flex flex-wrap justify-between gap-2">
            <span>{{ e.occurredOn }} · {{ e.description }} · {{ e.categoryName }} · {{ e.treasuryName }}{{ e.hasReceipt ? '' : ' · sin comprobante' }}</span>
            <span class="font-mono">{{ money(e.amount) }}</span>
          </p>
        } @empty {
          <p class="text-body text-muted-foreground">Ningún gasto unido. En Tesorería, un gasto puede llevar «Emergencia (opcional)».</p>
        }

        <p class="text-body font-bold">Otros costos escritos a mano</p>
        @if (editing) {
          @for (row of $manual(); track row.id; let i = $index) {
            <div class="bg-background rounded-tile flex flex-col gap-2 p-2">
              <app-segmented [label]="'Tipo del costo ' + (i + 1)" [options]="manualOptions" [value]="row.kind" (valueChange)="setManual(i, { kind: $event })" />
              <div class="grid grid-cols-[1fr_9rem_auto] items-end gap-2">
                <app-field label="Detalle" [for]="'man-desc-' + i"><input app-input [id]="'man-desc-' + i" maxlength="200" placeholder="Arriendo de retroexcavadora" [value]="row.description" (input)="setManual(i, { description: $any($event.target).value })" /></app-field>
                <app-field label="Monto ($)" [for]="'man-amount-' + i"><input app-input mono [id]="'man-amount-' + i" type="number" inputmode="numeric" min="0" [value]="row.amount" (input)="setManual(i, { amount: $any($event.target).value })" /></app-field>
                <button app-button type="button" variant="text" [attr.aria-label]="'Quitar costo ' + (i + 1)" (click)="removeManual(i)"><app-icon name="trash-2" [size]="18" /></button>
              </div>
            </div>
          }
          <button app-button type="button" variant="tonal" class="self-start" (click)="addManual()"><app-icon name="plus" [size]="18" />Agregar otro costo</button>
        } @else {
          @for (m of r.costs.manual; track m.id) {
            <p class="text-body flex justify-between gap-2"><span>{{ manualKinds[m.kind] }} · {{ m.description }}</span><span class="font-mono">{{ money(m.amount) }}</span></p>
          } @empty {
            <p class="text-body text-muted-foreground">Ninguno.</p>
          }
        }

        <dl class="border-border grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-4">
          <div><dt class="text-caption text-muted-foreground">Gastos reales</dt><dd class="text-body-lg font-mono font-bold">{{ money(r.costs.totals.expenses) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">Valorización</dt><dd class="text-body-lg font-mono font-bold">{{ money(r.costs.totals.valuation) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">Material</dt><dd class="text-body-lg font-mono font-bold">{{ money(r.costs.totals.material) }}</dd></div>
          <div><dt class="text-caption text-muted-foreground">Total</dt><dd class="text-body-lg font-mono font-bold">{{ money(r.costs.totals.total) }}</dd></div>
        </dl>
        @if ($dirty()) {
          <p class="text-caption text-muted-foreground">Los totales se actualizan al guardar.</p>
        }
      </section>

      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="wr-notes">
        <h2 id="wr-notes"><app-section-label>Notas</app-section-label></h2>
        @if (editing) {
          <textarea app-input rows="3" class="py-3" maxlength="4000" aria-labelledby="wr-notes" [value]="$notes()" (input)="setNotes($any($event.target).value)"></textarea>
        } @else {
          <p class="text-body whitespace-pre-line">{{ r.notes || 'Sin notas.' }}</p>
        }
      </section>

      @if (r.canEdit) {
        <div class="flex flex-wrap gap-2">
          @if (r.status === 'DRAFT') {
            <button app-button type="button" [variant]="$dirty() ? 'primary' : 'tonal'" [disabled]="!$dirty()" [loading]="$busy() === 'save'" (click)="save()"><app-icon name="save" [size]="18" />Guardar cambios</button>
            <button app-button type="button" variant="outline" [loading]="$busy() === 'close'" [disabled]="$dirty()" (click)="close()"><app-icon name="lock" [size]="18" />Cerrar el informe</button>
          } @else {
            <button app-button type="button" variant="outline" (click)="$reopening.set(true)"><app-icon name="lock-open" [size]="18" />Reabrir</button>
          }
        </div>
      }

      @if (r.changes.length) {
        <section class="flex flex-col gap-1" aria-labelledby="wr-changes">
          <h2 id="wr-changes"><app-section-label>Historia</app-section-label></h2>
          @for (c of r.changes; track $index) {
            <p class="text-caption text-muted-foreground">{{ when(c.at) }} · {{ changeText(c.kind) }}{{ c.by ? ' · ' + c.by : '' }}{{ c.reason ? ' · ' + c.reason : '' }}</p>
          }
        </section>
      }

      <app-note-sheet [request]="$reopenRequest()" [busy]="$busy() === 'reopen'" (send)="reopen($event)" (dismiss)="$reopening.set(false)" />
      <div #sheet class="hidden">
        <app-wildfire-report-print [report]="r" [damages]="damages()" [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" [reimbursement]="$reimbursement()" />
      </div>
    } @else if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Armando el informe…</p>
    }
  `,
})
export class WildfireReportComponent {
  readonly #api = inject(AfterFireApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #whoami = inject(WhoamiService);
  readonly #theme = inject(ThemeService);
  readonly #realtime = inject(RealtimeService);

  readonly incidentId = input.required<string>();
  /** Los daños, para el mapa y el croquis impreso. */
  readonly damages = input<readonly Damage[]>([]);

  readonly tilesUrl = environment.mapTilesUrl;
  protected readonly statusLabels = REPORT_STATUS_LABELS;
  protected readonly costKinds = COST_KIND_LABELS;
  protected readonly manualKinds = MANUAL_COST_LABELS;
  protected readonly reasons = MATERIAL_REASON_LABELS;
  protected readonly money = money;
  protected readonly minutes = minutesText;
  protected readonly number = numberText;
  protected readonly when = clock;
  protected readonly manualOptions = (Object.keys(MANUAL_COST_LABELS) as ManualCostKind[]).map((value) => ({ value, label: MANUAL_COST_LABELS[value] }));

  protected readonly $report = signal<WildfireReport | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $manual = signal<ManualRow[]>([]);
  protected readonly $materialCosts = signal<Readonly<Record<string, string>>>({});
  protected readonly $notes = signal('');
  protected readonly $dirty = signal(false);
  protected readonly $reopening = signal(false);
  protected readonly $reimbursement = signal(false);
  protected readonly $reopenRequest = computed<NoteSheetRequest | null>(() =>
    this.$reopening() ? { title: 'Reabrir el informe', label: 'Motivo', hint: 'Por ejemplo: faltaba un gasto de combustible.', required: true, confirm: 'Reabrir' } : null,
  );
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly code = computed(() => {
    const r = this.$report();
    return r ? incidentLabel(r.summary.number, r.isDrill) : '';
  });
  protected readonly zonesText = computed(() => (this.$report()?.summary.interfaceZones ?? []).map((z) => z.name).join(', '));
  protected readonly $perimeter = computed<MapShape[]>(() => {
    const final = this.$report()?.perimeter.final;
    const shapes: MapShape[] = [];
    for (const ring of rings(final?.geometry)) {
      shapes.push({ id: `perimeter-${shapes.length}`, geometry: { type: 'Polygon', ring: ring.map(([lng, lat]) => ({ lat, lng })) }, symbol: 'PERIMETER', label: 'Perímetro final', tone: 'accent', hatch: true });
    }
    return shapes.length ? [...shapes, ...damageShapes(this.damages())] : [];
  });
  protected readonly $center = computed<MapPoint>(() => {
    const ring = rings(this.$report()?.perimeter.final?.geometry)[0];
    if (!ring?.length) return environment.mapDefaultCenter;
    return { lat: ring.reduce((s, p) => s + p[1], 0) / ring.length, lng: ring.reduce((s, p) => s + p[0], 0) / ring.length };
  });
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  /** La sala de la emergencia: se llena cuando llega el input (no se puede leer en el constructor). */
  readonly #room = signal('');

  constructor() {
    this.#realtime
      .watch({ rooms: () => [this.#room()], types: ['wildfire-report.updated', 'damage.updated'], pollMs: 120_000 })
      .pipe(
        exhaustMap(() => (this.$dirty() || !this.#room() ? EMPTY : this.#load())),
        takeUntilDestroyed(),
      )
      .subscribe();
    effect(() => {
      this.#room.set(`incident:${this.incidentId()}`);
      untracked(() => this.#load().subscribe());
    });
  }

  #load() {
    return this.#api.report(this.incidentId()).pipe(
      tap((report) => this.#apply(report)),
      catchError((error: unknown) => {
        if (!this.$report()) this.$error.set(errorCode(error) === 'WILDFIRE_NOT_ACTIVE' ? 'Esta emergencia no tiene modo forestal: no lleva informe del incendio.' : afterFireErrorText(error, 'No pudimos armar el informe.'));
        return EMPTY;
      }),
    );
  }

  #apply(report: WildfireReport) {
    this.$report.set(report);
    this.$error.set(null);
    this.$manual.set(report.costs.manual.map((m) => ({ id: m.id, kind: m.kind, description: m.description, amount: String(m.amount) })));
    this.$materialCosts.set(Object.fromEntries(report.material.filter((m) => m.unitCost !== null).map((m) => [`${m.itemId}|${m.reason}`, String(m.unitCost)])));
    this.$notes.set(report.notes ?? '');
    this.$dirty.set(false);
  }

  protected changeText(kind: string): string {
    return kind === 'CLOSED' ? 'Cerrado' : kind === 'REOPENED' ? 'Reabierto' : 'Actualizado';
  }

  protected setMaterial(itemId: string, reason: string, value: string) {
    this.$materialCosts.update((all) => ({ ...all, [`${itemId}|${reason}`]: value }));
    this.$dirty.set(true);
  }

  protected setManual(index: number, change: Partial<ManualRow>) {
    this.$manual.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
    this.$dirty.set(true);
  }

  protected addManual() {
    this.$manual.update((rows) => [...rows, { id: crypto.randomUUID(), kind: 'EXPENSE', description: '', amount: '' }]);
    this.$dirty.set(true);
  }

  protected removeManual(index: number) {
    this.$manual.update((rows) => rows.filter((_, i) => i !== index));
    this.$dirty.set(true);
  }

  protected setNotes(value: string) {
    this.$notes.set(value);
    this.$dirty.set(true);
  }

  protected save() {
    const report = this.$report();
    if (!report || this.$busy()) return;
    const manual = this.$manual();
    if (manual.some((row) => !row.description.trim() || !(Number(row.amount) >= 0) || row.amount.trim() === '')) {
      return this.#toast.show('Cada costo necesita su detalle y su monto.', 'warning');
    }
    const materialCosts = Object.entries(this.$materialCosts())
      .filter(([, value]) => value.trim() !== '' && Number(value) >= 0)
      .map(([key, value]) => {
        const [itemId, reason] = key.split('|');
        return { itemId, reason: reason as 'LOST' | 'DAMAGED' | 'CONTAMINATED', unitCost: Math.round(Number(value)) };
      });
    this.$busy.set('save');
    this.#api
      .saveReport(this.incidentId(), {
        manualCosts: manual.map((row) => ({ id: row.id, kind: row.kind, description: row.description.trim(), amount: Math.round(Number(row.amount)) })),
        materialCosts,
        notes: this.$notes().trim() || null,
        version: report.version,
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show('Informe guardado.', 'success');
        },
        error: (error: unknown) => {
          this.#toast.show(afterFireErrorText(error), 'error');
          if (errorCode(error) === 'STALE_UPDATE' || errorCode(error) === 'REPORT_CLOSED') this.#load().subscribe();
        },
      });
  }

  protected async close() {
    const report = this.$report();
    if (!report || this.$busy()) return;
    const ok = await this.#confirm.ask({
      title: 'Cerrar el informe',
      message: 'Los números quedan congelados aunque cambie la emergencia. Se puede reabrir con un motivo.',
      confirmText: 'Cerrar el informe',
    });
    if (!ok) return;
    this.$busy.set('close');
    this.#api
      .closeReport(this.incidentId(), report.version)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (closed) => {
          this.#apply(closed);
          this.#toast.show('Informe cerrado.', 'success');
        },
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error), 'error'),
      });
  }

  protected reopen(reason: string | null) {
    if (!reason?.trim()) return;
    this.$busy.set('reopen');
    this.#api
      .reopenReport(this.incidentId(), reason.trim())
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (report) => {
          this.$reopening.set(false);
          this.#apply(report);
          this.#toast.show('Informe reabierto.', 'success');
        },
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error), 'error'),
      });
  }

  protected exportCsv() {
    this.$busy.set('csv');
    this.#api
      .exportReport(this.incidentId(), `informe-incendio-${this.code()}.csv`)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: (file) => saveFile(file), error: (error: unknown) => this.#toast.show(afterFireErrorText(error, 'No se pudo descargar el CSV.'), 'error') });
  }

  protected print(reimbursement: boolean) {
    this.$reimbursement.set(reimbursement);
    // El impreso se rearma con el cambio antes de mandarlo a la impresora.
    setTimeout(() => printSheet(this.sheet()?.nativeElement.firstElementChild, `${reimbursement ? 'Solicitud de reembolso' : 'Informe del incendio'} ${this.code()}`, { footer: true }));
  }
}

function rings(geometry: { type?: string; coordinates?: unknown } | null | undefined): number[][][] {
  if (!geometry?.coordinates) return [];
  if (geometry.type === 'Polygon') return [(geometry.coordinates as number[][][])[0]];
  if (geometry.type === 'MultiPolygon') return (geometry.coordinates as number[][][][]).map((p) => p[0]);
  return [];
}
