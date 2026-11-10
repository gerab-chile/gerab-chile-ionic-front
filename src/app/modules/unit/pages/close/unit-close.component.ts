import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PinPadComponent,
  SectionLabelComponent,
  SelectComponent,
  TplTabletUnitComponent,
  UnitHeaderComponent,
  SKELETONS,
} from 'src/ui';
import {
  CLOSE_WARNING_LABELS,
  CloseEquipmentInput,
  clockTime,
  EquipmentUnavailableReason,
  FUEL_LABELS,
  FUEL_LEVELS,
  FuelLevel,
  LogSigner,
  thousands,
  UNAVAILABLE_REASON_LABELS,
  UNAVAILABLE_REASONS,
  UnitDeviceStore,
  UnitStore,
  VEHICLE_TYPE_LABELS,
  VehicleLog,
  VehicleTabletApi,
} from '../../data-access';

interface EquipmentForm { used: boolean; usedQuantity: string; unavailableQuantity: string; reason: EquipmentUnavailableReason; note: string }

/**
 * Regreso y cierre de la bitácora (`tablet-carro-04`, contrato 10, punto 8): kilometraje y horómetro con su diferencia,
 * combustible, material menor, novedades con orden de mantención, resumen automático y la firma según la política del
 * cuerpo (`signerPolicy`). Las advertencias se muestran antes de cerrar pero no bloquean. El carro ya quedó disponible
 * en la central con el 6-10; el cierre se hace cuando el maquinista quiera.
 */
@Component({
  selector: 'app-unit-close',
  imports: [...SKELETONS, 
    ButtonComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    PinPadComponent,
    RouterLink,
    SectionLabelComponent,
    SelectComponent,
    TplTabletUnitComponent,
    UnitHeaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let draft = $draft();
    <app-tpl-tablet-unit>
      <app-unit-header tplHeader [tenantName]="$tenantName()" [code]="$code()" [title]="$title()" [detail]="draft ? draft.crewCount + ' a bordo' : null" status="Regreso · cierre de bitácora" statusVariant="info" />

      @if ($closed(); as closed) {
        <section class="mx-auto flex max-w-2xl flex-col items-center gap-4 py-10 text-center" role="status">
          <app-icon name="circle-check" [size]="64" class="text-success" />
          <h1 app-heading level="alarm-title">{{ closed.closedVia === 'DISPATCH_CENTER' ? 'La central cerró esta bitácora' : 'Bitácora enviada a validación' }}</h1>
          <p class="text-body-lg text-muted-foreground">{{ closedLine(closed) }}</p>
          @for (warning of closed.warnings; track warning) {
            <app-notice variant="warning" class="w-full text-left">{{ warningLabels[warning] }}</app-notice>
          }
          <a app-button size="lg" routerLink="/unit" replaceUrl>Volver al inicio</a>
        </section>
      } @else if (draft) {
        <div class="grid gap-5 lg:grid-cols-[1fr_26rem]">
          <section class="bg-card border-border rounded-card flex flex-col gap-5 border p-6" aria-labelledby="close-title">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h1 app-heading level="alarm-title" id="close-title">Cierre de la salida{{ draft.incidentType ? ' · ' + draft.incidentType.code : '' }}</h1>
              <p class="text-body text-muted-foreground font-mono">{{ $span() }}</p>
            </div>
            @if (draft.returned; as returned) {
              <app-notice variant="warning" [title]="'Devuelta por ' + (returned.by ?? 'el oficial') + ' · ' + clock(returned.at)">
                «{{ returned.reason }}». Corrige lo que haga falta y vuelve a cerrar; se precargó el cierre anterior.
              </app-notice>
            }

            <div class="grid gap-4 md:grid-cols-3">
              <app-field label="Kilometraje de salida" for="km-start" hint="Del último cierre">
                <input app-input mono id="km-start" [value]="draft.odometerStartKm === null ? 'Sin dato' : thousands(draft.odometerStartKm)" readonly />
              </app-field>
              <app-field label="Kilometraje de llegada" for="km-end" [hint]="$kmHint()" [error]="$kmError()">
                <input app-input mono id="km-end" inputmode="numeric" maxlength="9" autocomplete="off" [value]="$km()" (input)="$km.set($any($event.target).value)" [invalid]="!!$kmError()" />
              </app-field>
              <app-field label="Horómetro de la bomba" for="pump-hours" [hint]="$hoursHint()">
                <input app-input mono id="pump-hours" inputmode="decimal" maxlength="9" autocomplete="off" [value]="$hours()" (input)="$hours.set($any($event.target).value)" />
              </app-field>
            </div>

            <fieldset class="flex flex-col gap-2">
              <legend class="text-body text-muted-foreground pb-2">Combustible al llegar</legend>
              <div class="grid grid-cols-5 gap-2">
                @for (level of fuelLevels; track level) {
                  <button app-button type="button" size="lg" [variant]="$fuel() === level ? 'alarm' : 'tonal'" [attr.aria-pressed]="$fuel() === level" (click)="$fuel.set(level)">{{ fuelLabels[level] }}</button>
                }
              </div>
              @if ($fuel() === 'RESERVE' || $fuel() === 'QUARTER') {
                <p class="text-body text-warning flex items-center gap-2"><app-icon name="fuel" [size]="18" />Bajo 1/2: se avisará a material mayor para cargar antes de la próxima salida.</p>
              }
            </fieldset>

            <section class="flex flex-col" aria-labelledby="equipment-title">
              <h2 id="equipment-title"><app-section-label>Material menor</app-section-label></h2>
              @for (item of draft.equipment; track item.itemId; let first = $first) {
                @let form = $equipment()[item.itemId] ?? blank;
                <div class="flex flex-col gap-2 py-3" [class.border-t]="!first" [class.border-border]="!first">
                  <label class="flex min-h-touch cursor-pointer items-center gap-4">
                    <input type="checkbox" class="peer sr-only" [checked]="form.used" (change)="patch(item.itemId, { used: !form.used })" />
                    <span
                      class="peer-focus-visible:outline-foreground flex size-9 shrink-0 items-center justify-center rounded-lg border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2"
                      [class]="form.used ? 'bg-success border-success text-background' : 'border-muted-foreground'"
                      aria-hidden="true">
                      @if (form.used) {
                        <app-icon name="check" [size]="20" [strokeWidth]="3" />
                      }
                    </span>
                    <span class="text-body-lg grow">{{ item.name }} × {{ item.quantity }}{{ item.unavailableQuantity ? ' · ' + item.unavailableQuantity + ' ya no disponibles' : '' }}</span>
                    <span class="text-body text-muted-foreground">{{ form.used ? 'Se usó' : 'No se usó' }}</span>
                  </label>
                  @if (form.used) {
                    <div class="grid gap-3 pl-13 md:grid-cols-[8rem_10rem_12rem_1fr]">
                      <app-field label="Usados" [for]="'used-' + item.itemId">
                        <input app-input mono [id]="'used-' + item.itemId" inputmode="numeric" maxlength="3" [value]="form.usedQuantity" (input)="patch(item.itemId, { usedQuantity: $any($event.target).value })" />
                      </app-field>
                      <app-field label="Quedan no disponibles" [for]="'unavailable-' + item.itemId">
                        <input app-input mono [id]="'unavailable-' + item.itemId" inputmode="numeric" maxlength="3" [value]="form.unavailableQuantity" (input)="patch(item.itemId, { unavailableQuantity: $any($event.target).value })" />
                      </app-field>
                      <app-field label="Motivo" [for]="'reason-' + item.itemId">
                        <select app-select [id]="'reason-' + item.itemId" [value]="form.reason" (change)="patch(item.itemId, { reason: $any($event.target).value })">
                          @for (reason of reasons; track reason) {
                            <option [value]="reason">{{ reasonLabels[reason] }}</option>
                          }
                        </select>
                      </app-field>
                      <app-field label="Nota" [for]="'note-' + item.itemId">
                        <input app-input [id]="'note-' + item.itemId" maxlength="200" placeholder="Opcional" [value]="form.note" (input)="patch(item.itemId, { note: $any($event.target).value })" />
                      </app-field>
                    </div>
                  }
                </div>
              } @empty {
                <p class="text-body text-muted-foreground py-2">El carro no tiene material menor registrado.</p>
              }
            </section>

            <app-field label="Novedades del carro" for="vehicle-notes">
              <textarea app-input id="vehicle-notes" rows="2" maxlength="2000" [value]="$notes()" (input)="$notes.set($any($event.target).value)"></textarea>
            </app-field>
            <label class="text-body-lg flex min-h-touch cursor-pointer items-center gap-3">
              <input type="checkbox" class="size-6" [checked]="$maintenance()" (change)="$maintenance.set(!$maintenance())" />
              <app-icon name="wrench" [size]="20" class="text-info" />
              Crea orden de mantención
            </label>
          </section>

          <aside class="flex flex-col gap-4">
            <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-5" aria-labelledby="summary-title">
              <h2 id="summary-title"><app-section-label>Resumen automático</app-section-label></h2>
              <dl class="text-body-lg flex flex-col gap-2">
                @for (row of $summary(); track row.label) {
                  <div class="flex justify-between gap-3"><dt class="text-muted-foreground">{{ row.label }}</dt><dd class="text-right font-mono">{{ row.value }}</dd></div>
                }
              </dl>
            </section>
            <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-5" aria-labelledby="signatures-title">
              <h2 id="signatures-title"><app-section-label>Firmas</app-section-label></h2>
              <div class="flex items-center gap-3">
                <span class="border-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed" aria-hidden="true"></span>
                <div class="flex flex-col">
                  <p class="text-body-lg font-bold">{{ $signerTitle() }}</p>
                  <p class="text-body text-muted-foreground">Firma al cerrar{{ draft.signerPolicy === 'CREW_NO_PIN' ? ', sin PIN' : ' con su PIN' }}</p>
                </div>
              </div>
              <div class="flex items-center gap-3">
                <span class="border-warning flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed" aria-hidden="true"></span>
                <div class="flex flex-col">
                  <p class="text-body-lg font-bold">Validación del oficial</p>
                  <p class="text-body text-muted-foreground">{{ draft.officer ? draft.officer.name + ' · ' : '' }}le llega a su celular</p>
                </div>
              </div>
            </section>

            @for (warning of $warnings(); track warning) {
              <app-notice variant="warning">{{ warningLabels[warning] }} Puedes cerrar igual.</app-notice>
            }
            <span class="grow"></span>
            <button app-button type="button" size="xl" full class="normal-case!" [disabled]="!$canClose()" (click)="openSign()">
              <app-icon name="pencil" [size]="22" />
              Cerrar y enviar a validación
            </button>
          </aside>
        </div>
      } @else if ($loadError(); as error) {
        <app-notice variant="critical">{{ error }}</app-notice>
        <div class="flex gap-3">
          <button app-button type="button" variant="tonal" (click)="draftResource.reload()">Reintentar</button>
          <a app-button variant="outline" routerLink="/unit">Volver</a>
        </div>
      } @else {
        <div class="grid gap-5 lg:grid-cols-[1fr_26rem]">
          <div class="bg-card border-border rounded-card border p-6"><app-form-skeleton [fields]="5" label="Cargando el cierre…" /></div>
          <app-card-skeleton [lines]="6" />
        </div>
      }
    </app-tpl-tablet-unit>

    <app-form-sheet [open]="$signing()" title="Firma del cierre" [description]="$signDescription()" (dismiss)="$signing.set(false)">
      @if ($signer(); as signer) {
        @if (draft?.signerPolicy === 'CREW_NO_PIN') {
          <p class="text-body-lg">Firma {{ signer.name }}.</p>
        } @else {
          <p class="text-body-lg font-bold self-center">PIN de {{ signer.name }}</p>
          <app-pin-pad action="Firmar" [busy]="$saving()" (entered)="close($event)" (dismiss)="$signer.set(null)" />
        }
      } @else {
        <div class="flex flex-col gap-2">
          @for (signer of draft?.signers ?? []; track signer.firefighterId) {
            <button app-button type="button" variant="tonal" size="lg" (click)="$signer.set(signer)">{{ signer.name }}</button>
          } @empty {
            <p class="text-body text-muted-foreground">No hay quién pueda firmar: la salida no tiene tripulación registrada.</p>
          }
        </div>
      }
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$signer() ? $signer.set(null) : $signing.set(false)">{{ $signer() ? 'Elegir a otra persona' : 'Cancelar' }}</button>
        @if ($signer() && draft?.signerPolicy === 'CREW_NO_PIN') {
          <button app-button type="button" [loading]="$saving()" (click)="close(undefined)">Firmar y cerrar</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitCloseComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #store = inject(UnitStore);
  readonly #device = inject(UnitDeviceStore);
  /** De la ruta `close/:dispatchId`. */
  readonly dispatchId = input.required<string>();

  protected readonly clock = clockTime;
  protected readonly thousands = thousands;
  protected readonly fuelLevels = FUEL_LEVELS;
  protected readonly fuelLabels = FUEL_LABELS;
  protected readonly warningLabels = CLOSE_WARNING_LABELS;
  protected readonly reasons = UNAVAILABLE_REASONS;
  protected readonly reasonLabels = UNAVAILABLE_REASON_LABELS;
  protected readonly blank: EquipmentForm = { used: false, usedQuantity: '', unavailableQuantity: '', reason: 'RECHARGE', note: '' };

  protected readonly draftResource = rxResource({ params: () => this.dispatchId(), stream: ({ params }) => this.#api.closeDraft(params) });
  protected readonly $draft = computed(() => (this.draftResource.hasValue() ? this.draftResource.value() : null));
  protected readonly $loadError = computed(() => {
    const error = this.draftResource.error();
    if (!error) return null;
    const { code, status } = readApiError((error as { cause?: unknown }).cause ?? error);
    if (code === 'VEHICLE_NOT_DISPATCHED') return 'Esta salida no es de este carro.';
    return status === 0 ? 'No hay conexión. El cierre se puede hacer al recuperarla; lo marcado en la salida ya está guardado en la tablet.' : 'No se pudo cargar el cierre.';
  });

  protected readonly $km = signal('');
  protected readonly $hours = signal('');
  protected readonly $fuel = signal<FuelLevel | null>(null);
  protected readonly $equipment = signal<Record<string, EquipmentForm>>({});
  protected readonly $notes = signal('');
  protected readonly $maintenance = signal(false);
  protected readonly $signing = signal(false);
  protected readonly $signer = signal<LogSigner | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  readonly #closedNow = signal<VehicleLog | null>(null);
  /** Recién cerrada aquí, o ya cerrada antes (por esta tablet o por la central): el borrador trae `vehicleLog`. */
  protected readonly $closed = computed(() => this.#closedNow() ?? this.$draft()?.vehicleLog ?? null);
  readonly #closeId = crypto.randomUUID();
  private readonly pinPad = viewChild(PinPadComponent);

  constructor() {
    // Devuelta por el oficial: el cierre anterior queda precargado para corregir solo lo observado.
    effect(() => {
      const previous = this.$draft()?.returned?.previous;
      if (!previous || untracked(() => this.$km() || this.$fuel())) return;
      untracked(() => {
        if (previous.odometerEndKm !== null) this.$km.set(String(previous.odometerEndKm));
        if (previous.pumpHoursEnd !== null) this.$hours.set(String(previous.pumpHoursEnd).replace('.', ','));
        this.$fuel.set(previous.fuelLevel);
        this.$notes.set(previous.notes ?? '');
        this.$maintenance.set(previous.maintenanceRequested);
        this.$equipment.set(
          Object.fromEntries(
            previous.equipment.map((item) => [
              item.itemId,
              {
                used: item.used,
                usedQuantity: item.usedQuantity === null ? '' : String(item.usedQuantity),
                unavailableQuantity: item.unavailableQuantity === null ? '' : String(item.unavailableQuantity),
                reason: item.unavailableReason ?? 'RECHARGE',
                note: item.note ?? '',
              },
            ]),
          ),
        );
      });
    });
  }

  protected readonly $tenantName = computed(() => this.#device.$pairing()?.tenantName ?? '');
  protected readonly $code = computed(() => this.#device.$pairing()?.vehicle.code ?? '');
  protected readonly $title = computed(() => {
    const vehicle = this.#device.$pairing()?.vehicle;
    return vehicle ? `${VEHICLE_TYPE_LABELS[vehicle.type]}${vehicle.companyNumber ? ` · ${vehicle.companyNumber}ª Compañía` : ''}` : '';
  });

  readonly #kmValue = computed(() => (/^\d{1,7}$/.test(this.$km().replace(/\./g, '')) ? Number(this.$km().replace(/\./g, '')) : null));
  readonly #hoursValue = computed(() => {
    const raw = this.$hours().replace(/\./g, '').replace(',', '.');
    return /^\d{1,6}(\.\d)?$/.test(raw) ? Number(raw) : null;
  });
  protected readonly $kmError = computed(() => (this.$km() && this.#kmValue() === null ? 'Escribe solo números, sin decimales.' : null));
  protected readonly $kmHint = computed(() => {
    const start = this.$draft()?.odometerStartKm;
    const end = this.#kmValue();
    return start != null && end !== null ? `${thousands(end - start)} km recorridos` : null;
  });
  protected readonly $hoursHint = computed(() => {
    const start = this.$draft()?.pumpHoursStart;
    const end = this.#hoursValue();
    if (start == null) return 'Por ejemplo: 1.285,1';
    return end === null ? `Al salir: ${thousands(start, 1)}` : `${end - start >= 0 ? '+' : ''}${thousands(end - start, 1)} h`;
  });
  /** Las que el front puede adelantar; el backend agrega las que necesitan la distancia o el agua. */
  protected readonly $warnings = computed(() => {
    const draft = this.$draft();
    const km = this.#kmValue();
    const hours = this.#hoursValue();
    const warnings: (keyof typeof CLOSE_WARNING_LABELS)[] = [];
    if (draft?.odometerStartKm != null && km !== null && km < draft.odometerStartKm) warnings.push('ODOMETER_BACKWARDS');
    if (draft?.pumpHoursStart != null && hours !== null && hours < draft.pumpHoursStart) warnings.push('PUMP_HOURS_BACKWARDS');
    return warnings;
  });
  protected readonly $canClose = computed(() => this.#kmValue() !== null && !!this.$fuel() && (!this.$hours() || this.#hoursValue() !== null));

  protected readonly $span = computed(() => {
    const draft = this.$draft();
    if (!draft?.departedAt) return '';
    const end = draft.returnedAt ?? new Date().toISOString();
    const minutes = Math.round((Date.parse(end) - Date.parse(draft.departedAt)) / 60000);
    return `${clockTime(draft.departedAt)} → ${clockTime(end)} · ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  });
  protected readonly $summary = computed(() => {
    const draft = this.$draft();
    if (!draft) return [];
    const minutes = (from: string | null, to: string | null) => (from && to ? ` · ${Math.round((Date.parse(to) - Date.parse(from)) / 60000)} min` : '');
    return [
      { label: 'Salida', value: draft.departedAt ? `${clockTime(draft.departedAt)} · ${draft.crewCount} a bordo` : 'Sin registro' },
      { label: 'Llegada al lugar', value: draft.arrivedAt ? `${clockTime(draft.arrivedAt)}${minutes(draft.departedAt, draft.arrivedAt)}` : 'Sin registro' },
      { label: 'Bomba en uso', value: `${draft.pumpMinutes} min` },
      { label: 'Agua usada', value: draft.waterUsedLiters === null ? 'Sin dato' : `≈ ${thousands(draft.waterUsedLiters)} L${draft.hydrants.length ? ` (${draft.hydrants.join(', ')})` : ''}` },
      { label: 'Retiro', value: draft.leftSceneAt ? clockTime(draft.leftSceneAt) : 'Sin registro' },
      { label: 'En el cuartel', value: draft.returnedAt ? clockTime(draft.returnedAt) : 'Al cerrar' },
    ];
  });
  protected readonly $signerTitle = computed(() => {
    const draft = this.$draft();
    if (!draft) return '';
    return draft.signerPolicy === 'DRIVER_PIN' ? `Maquinista${draft.driver ? ' · ' + draft.driver.name : ''}` : 'Un tripulante de la salida';
  });
  protected readonly $signDescription = computed(() =>
    this.$draft()?.signerPolicy === 'DRIVER_PIN' ? 'Firma un maquinista habilitado para el carro.' : 'Firma cualquier tripulante de esta salida.',
  );

  protected patch(itemId: string, change: Partial<EquipmentForm>) {
    this.$equipment.update((forms) => ({ ...forms, [itemId]: { ...(forms[itemId] ?? this.blank), ...change } }));
  }

  protected openSign() {
    this.$error.set(null);
    const signers = this.$draft()?.signers ?? [];
    this.$signer.set(signers.length === 1 ? signers[0]! : null);
    this.$signing.set(true);
  }

  protected async close(pin: string | undefined) {
    const draft = this.$draft();
    const signer = this.$signer();
    const km = this.#kmValue();
    const fuel = this.$fuel();
    if (!draft || !signer || km === null || !fuel) return;
    this.$saving.set(true);
    this.$error.set(null);

    // Los eventos de la salida (6-10 incluido) salen antes que el cierre, así los totales del backend los cuentan.
    const outbox = this.#store.outbox;
    await outbox.flush();
    if (outbox.$queue().some((item) => item.event.dispatchId === this.dispatchId())) {
      this.$saving.set(false);
      this.$error.set('No hay conexión. Quedan eventos de la salida por enviar; cierra al recuperar la señal.');
      return;
    }

    const hours = this.#hoursValue();
    const notes = this.$notes().trim();
    this.#api
      .close(this.dispatchId(), {
        id: this.#closeId,
        closedAt: new Date().toISOString(),
        odometerKm: km,
        ...(hours === null ? {} : { pumpHours: hours }),
        fuelLevel: fuel,
        equipment: this.#equipmentInput(),
        ...(notes ? { notes } : {}),
        maintenanceRequested: this.$maintenance(),
        signerFirefighterId: signer.firefighterId,
        ...(pin ? { signerPin: pin } : {}),
      })
      .subscribe({
        next: (log) => {
          this.$saving.set(false);
          this.$signing.set(false);
          this.#closedNow.set(log);
          this.#store.refresh();
        },
        error: (error) => {
          this.$saving.set(false);
          this.pinPad()?.clear();
          this.$error.set(closeError(error));
          // Ya cerrada (por la central o con otro id): se recarga el borrador, que la trae en `vehicleLog`.
          if (readApiError(error).code === 'VEHICLE_LOG_ALREADY_CLOSED') {
            this.$signing.set(false);
            this.#store.refresh();
            this.draftResource.reload();
          }
        },
      });
  }

  protected closedLine(log: VehicleLog): string {
    const at = log.closedAt ? ` a las ${clockTime(log.closedAt)}` : '';
    if (log.closedVia === 'DISPATCH_CENTER') return `La revisó y cerró ${log.closedBy?.name ?? 'la central'}${at}. No hace falta cerrarla en la tablet.`;
    return `${log.closedBy ? `Firmó ${log.closedBy.name}` : 'Se cerró'}${at}. El oficial la valida desde su celular.`;
  }

  #equipmentInput(): CloseEquipmentInput[] {
    return (this.$draft()?.equipment ?? []).map((item) => {
      const form = this.$equipment()[item.itemId] ?? this.blank;
      const used = Number(form.usedQuantity);
      const unavailable = Number(form.unavailableQuantity);
      return {
        itemId: item.itemId,
        used: form.used,
        ...(form.used && form.usedQuantity && Number.isInteger(used) ? { usedQuantity: used } : {}),
        ...(form.used && form.unavailableQuantity && Number.isInteger(unavailable) ? { unavailableQuantity: unavailable, unavailableReason: form.reason } : {}),
        ...(form.used && form.note.trim() ? { note: form.note.trim() } : {}),
      };
    });
  }
}

function closeError(error: unknown): string {
  const { code, details, status } = readApiError(error);
  switch (code) {
    case 'INVALID_PIN': {
      const left = Number(details['remainingAttempts']);
      return Number.isFinite(left) ? `PIN incorrecto. Te quedan ${left} intentos.` : 'PIN incorrecto.';
    }
    case 'PIN_LOCKED':
      return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
    case 'PIN_NOT_SET':
      return 'Esta persona no tiene PIN. Puede crearlo en la app, en Mi perfil.';
    case 'PIN_REQUIRED':
      return 'Falta el PIN.';
    case 'DRIVER_NOT_QUALIFIED':
      return 'Esta persona no está habilitada para el carro. Firma un maquinista habilitado.';
    case 'SIGNER_NOT_IN_CREW':
      return 'Esta persona no fue en la salida. Firma alguien de la tripulación.';
    case 'VEHICLE_LOG_ALREADY_CLOSED':
      return 'Esta bitácora ya estaba cerrada.';
    case 'INVALID_OCCURRED_AT':
      return 'La hora de la tablet no calza. Revisa la fecha y hora del equipo.';
    default:
      return status === 0 ? 'No hay conexión. Lo escrito sigue en pantalla; vuelve a intentarlo.' : 'No se pudo cerrar. Vuelve a intentarlo.';
  }
}
