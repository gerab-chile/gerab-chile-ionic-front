import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  dateTimeText,
  dayText,
  EQUIPMENT_STATUS_TAG,
  EquipmentInventoryApi,
  equipmentErrorText,
  EquipmentMovement,
  EquipmentUnitDetail,
  INSPECTION_RESULT_LABEL,
  INSPECTION_TAG,
  inspectionText,
  MOVEMENT_LABEL,
  placeText,
  RETIRE_REASONS,
  RetireReason,
  unitDetailText,
  unitExpiryText,
} from 'src/app/shared/equipment';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import { InspectionSheetComponent } from '../../ui/inspection-sheet.component';

interface UnitForm {
  serial: string;
  size: string;
  brand: string;
  model: string;
  manufacturedOn: string;
  inServiceOn: string;
  expiresOnOverride: string;
}

/**
 * La ficha de una pieza (contrato 50): dónde está, su vencimiento (y si se corrigió a mano), la próxima inspección, el
 * reporte abierto, las inspecciones y el historial. Desde aquí se inspecciona, se corrigen sus datos, se manda a
 * reparación o vuelve, y se da de baja.
 */
@Component({
  selector: 'app-equipment-unit',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    InspectionSheetComponent,
    ListSkeletonComponent,
    NoticeComponent,
    RouterLink,
    SectionLabelComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/company-equipment" [queryParams]="$company() ? { company: $company(), tab: 'stock' } : { tab: 'stock' }">
      <app-icon name="arrow-left" [size]="20" />
      Equipo de la compañía
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($unit(); as u) {
      <div class="flex flex-wrap items-start gap-3">
        <div class="flex grow flex-col gap-0.5">
          <h1 app-heading>{{ u.item.name }}</h1>
          <p class="text-body text-muted-foreground">{{ detail(u) }}</p>
        </div>
        <app-chip [variant]="status(u).tone"><app-icon [name]="status(u).icon" [size]="14" />{{ status(u).label }}</app-chip>
        @if (u.inspection !== 'NOT_REQUIRED') {
          <app-chip [variant]="inspectionTag(u).tone"><app-icon [name]="inspectionTag(u).icon" [size]="14" />{{ inspectionTag(u).label }}</app-chip>
        }
      </div>

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs grid gap-3 border p-4 @2xl:grid-cols-2" aria-label="Datos de la pieza">
        <div class="flex flex-col">
          <span class="text-caption text-muted-foreground">Dónde está</span>
          <span class="text-body">{{ place(u) }}</span>
        </div>
        <div class="flex flex-col">
          <span class="text-caption text-muted-foreground">Vencimiento</span>
          <span class="text-body">{{ expiry(u) }}{{ u.expiresOnOverridden ? ' (corregido a mano)' : '' }}</span>
        </div>
        <div class="flex flex-col">
          <span class="text-caption text-muted-foreground">Fabricación · entrada en servicio</span>
          <span class="text-body">{{ day(u.manufacturedOn) || '—' }} · {{ day(u.inServiceOn) || '—' }}</span>
        </div>
        <div class="flex flex-col">
          <span class="text-caption text-muted-foreground">Inspección</span>
          <span class="text-body">{{ inspection(u) || 'No se inspecciona' }}{{ u.lastInspectionOn ? ' · última: ' + day(u.lastInspectionOn) : '' }}</span>
        </div>
      </section>

      @if (u.openReport; as report) {
        <app-notice variant="info" title="Reporte abierto">Lo reportó su voluntario el {{ day(report.createdAt) }}. Resuélvelo en «Reportes».</app-notice>
      }

      @if (u.location !== 'RETIRED') {
        <div class="flex flex-wrap gap-2">
          @if (u.location !== 'REPAIR') {
            <button app-button type="button" (click)="$inspecting.set(true)">
              <app-icon name="clipboard-check" [size]="20" />
              Registrar inspección
            </button>
          }
          <button app-button type="button" variant="tonal" (click)="openEdit(u)">
            <app-icon name="pencil" [size]="20" />
            Corregir datos
          </button>
          @if (u.location === 'STATION') {
            <button app-button type="button" variant="tonal" [loading]="$busy()" (click)="toRepair(u)">
              <app-icon name="wrench" [size]="20" />
              A reparación
            </button>
          }
          @if (u.location === 'REPAIR') {
            <button app-button type="button" variant="tonal" [loading]="$busy()" (click)="backFromRepair(u)">
              <app-icon name="rotate-ccw" [size]="20" />
              Volvió de reparación
            </button>
          }
          @if (u.location === 'STATION' || u.location === 'REPAIR' || u.location === 'VEHICLE') {
            <button app-button type="button" variant="text" (click)="$retiring.set(true)">Dar de baja</button>
          }
        </div>
        @if (u.location === 'FIREFIGHTER') {
          <p class="text-caption text-muted-foreground">Para mandarla a reparación o darla de baja, primero regístrala como devuelta o cambiada en la ficha del voluntario.</p>
        }
      }

      <app-section-label>Inspecciones</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (i of u.inspections; track i.id; let first = $first) {
          <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="text-body"><b>{{ result(i.result) }}</b> · {{ day(i.inspectedOn) }}</span>
            <span class="text-caption text-muted-foreground">{{ i.by ?? '' }}{{ i.note ? ' · ' + i.note : '' }}</span>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin inspecciones registradas.</li>
        }
      </ul>

      <app-section-label>Historial</app-section-label>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (m of u.history; track m.id; let first = $first) {
          <li class="flex flex-col px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="text-body"><b>{{ movement(m) }}</b>{{ m.from ? ' · desde ' + m.from.name : '' }}{{ m.to ? ' · a ' + m.to.name : '' }}</span>
            <span class="text-caption text-muted-foreground">{{ when(m.occurredAt) }}{{ m.by ? ' · ' + m.by : '' }}{{ m.reason ? ' · ' + m.reason : '' }}{{ m.note ? ' · ' + m.note : '' }}</span>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin movimientos.</li>
        }
      </ul>

      <app-inspection-sheet [unit]="$inspecting() ? u : null" (saved)="$inspecting.set(false); reload()" (dismiss)="$inspecting.set(false)" />

      <app-form-sheet [open]="!!$form()" title="Corregir datos" [description]="u.item.name" (dismiss)="$form.set(null)">
        @if ($form(); as form) {
          <form id="unit-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveEdit(u)">
            <div class="grid grid-cols-2 gap-3">
              <app-field label="N° de serie" for="unit-serial">
                <input app-input mono id="unit-serial" maxlength="60" autocomplete="off" [value]="form.serial" (input)="patch({ serial: $any($event.target).value })" />
              </app-field>
              <app-field label="Talla" for="unit-size">
                <input app-input id="unit-size" maxlength="20" autocomplete="off" [value]="form.size" (input)="patch({ size: $any($event.target).value })" />
              </app-field>
              <app-field label="Marca" for="unit-brand">
                <input app-input id="unit-brand" maxlength="60" autocomplete="off" [value]="form.brand" (input)="patch({ brand: $any($event.target).value })" />
              </app-field>
              <app-field label="Modelo" for="unit-model">
                <input app-input id="unit-model" maxlength="60" autocomplete="off" [value]="form.model" (input)="patch({ model: $any($event.target).value })" />
              </app-field>
              <app-field label="Fabricación" for="unit-made">
                <input app-input id="unit-made" type="date" [value]="form.manufacturedOn" (input)="patch({ manufacturedOn: $any($event.target).value })" />
              </app-field>
              <app-field label="Entrada en servicio" for="unit-service">
                <input app-input id="unit-service" type="date" [value]="form.inServiceOn" (input)="patch({ inServiceOn: $any($event.target).value })" />
              </app-field>
            </div>
            <app-field label="Vence (corrección a mano)" for="unit-expires" hint="Vacío: se calcula con la vida útil del catálogo.">
              <input app-input id="unit-expires" type="date" [value]="form.expiresOnOverride" (input)="patch({ expiresOnOverride: $any($event.target).value })" />
            </app-field>
            @if ($formError(); as error) {
              <app-notice variant="warning">{{ error }}</app-notice>
            }
          </form>
        }
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$form.set(null)">Volver</button>
          <button app-button type="submit" form="unit-form" [loading]="$busy()">Guardar</button>
        </ng-container>
      </app-form-sheet>

      <app-form-sheet [open]="$retiring()" title="Dar de baja" [description]="u.item.name + ' · ' + detail(u)" (dismiss)="$retiring.set(false)">
        <form id="retire-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); retire(u)">
          <app-field label="Motivo" for="retire-reason">
            <select app-select id="retire-reason" [value]="$reason()" (change)="$reason.set($any($event.target).value)">
              @for (r of reasons; track r.value) {
                <option [value]="r.value">{{ r.label }}</option>
              }
            </select>
          </app-field>
          <app-field label="Nota (opcional)" for="retire-note">
            <input app-input id="retire-note" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="$retireNote()" (input)="$retireNote.set($any($event.target).value)" />
          </app-field>
          @if ($formError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$retiring.set(false)">Volver</button>
          <button app-button type="submit" form="retire-form" variant="destructive" [loading]="$busy()">Dar de baja</button>
        </ng-container>
      </app-form-sheet>
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando la pieza…" />
    }
  `,
})
export class EquipmentUnitComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  readonly $id = input.required<string>({ alias: 'id' });
  readonly $company = input<string>('', { alias: 'company' });
  protected readonly $unit = signal<EquipmentUnitDetail | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $inspecting = signal(false);
  protected readonly $retiring = signal(false);
  protected readonly $reason = signal<RetireReason>('DAMAGED');
  protected readonly $retireNote = signal('');
  protected readonly $form = signal<UnitForm | null>(null);
  protected readonly $formError = signal<string | null>(null);
  protected readonly reasons = RETIRE_REASONS;
  readonly #reload = signal(0);
  protected readonly $isOpen = computed(() => !!this.$form() || this.$retiring());

  constructor() {
    combineLatest([toObservable(this.$id), toObservable(this.#reload)])
      .pipe(
        switchMap(([id]) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected reload() {
    this.#reload.update((n) => n + 1);
  }

  protected openEdit(u: EquipmentUnitDetail) {
    this.$formError.set(null);
    this.$form.set({
      serial: u.serial,
      size: u.size ?? '',
      brand: u.brand ?? '',
      model: u.model ?? '',
      manufacturedOn: u.manufacturedOn ?? '',
      inServiceOn: u.inServiceOn ?? '',
      expiresOnOverride: u.expiresOnOverridden ? (u.expiresOn ?? '') : '',
    });
  }

  protected patch(change: Partial<UnitForm>) {
    this.$form.update((form) => (form ? { ...form, ...change } : form));
  }

  protected saveEdit(u: EquipmentUnitDetail) {
    const form = this.$form();
    if (!form) return;
    if (!form.serial.trim()) return this.$formError.set('Escribe el N° de serie.');
    this.#run(
      this.#api.updateUnit(u.unitId, {
        version: u.version,
        serial: form.serial.trim(),
        size: form.size.trim() || null,
        brand: form.brand.trim() || null,
        model: form.model.trim() || null,
        manufacturedOn: form.manufacturedOn || null,
        inServiceOn: form.inServiceOn || null,
        expiresOnOverride: form.expiresOnOverride || null,
      }),
      'Datos guardados.',
    );
  }

  protected toRepair(u: EquipmentUnitDetail) {
    this.#run(this.#api.repair({ unitIds: [u.unitId] }), 'La pieza quedó en reparación.');
  }

  protected backFromRepair(u: EquipmentUnitDetail) {
    this.#run(this.#api.repairReturn({ unitIds: [u.unitId] }), 'La pieza volvió a la bodega.');
  }

  protected retire(u: EquipmentUnitDetail) {
    this.#run(this.#api.retire({ unitIds: [u.unitId], reason: this.$reason(), note: this.$retireNote().trim() || null }), 'La pieza quedó de baja.');
  }

  #run(request: Observable<unknown>, success: string) {
    if (this.$busy()) return;
    this.$busy.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$busy.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        this.$form.set(null);
        this.$retiring.set(false);
        this.reload();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        const text = equipmentErrorText(code, status, details);
        if (this.$isOpen()) this.$formError.set(text);
        else this.#toast.show(text, 'error');
        if (code === 'STALE_UPDATE') this.reload();
      },
    });
  }

  #load(id: string) {
    return this.#api.unit(id).pipe(
      tap((unit) => {
        this.$error.set(null);
        this.$unit.set(unit);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(equipmentErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected day = dayText;
  protected when = dateTimeText;
  protected detail = unitDetailText;
  protected expiry = unitExpiryText;
  protected inspection = inspectionText;
  protected place = placeText;
  protected status = (u: EquipmentUnitDetail) => EQUIPMENT_STATUS_TAG[u.status];
  protected inspectionTag = (u: EquipmentUnitDetail) => INSPECTION_TAG[u.inspection];
  protected result = (r: keyof typeof INSPECTION_RESULT_LABEL) => INSPECTION_RESULT_LABEL[r];
  protected movement = (m: EquipmentMovement) => MOVEMENT_LABEL[m.kind];
}
