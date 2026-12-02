import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { EquipmentInventoryApi, equipmentErrorText, EquipmentUnit, INSPECTION_TAG, inspectionText, placeText, unitDetailText } from 'src/app/shared/equipment';
import { ButtonComponent, CheckboxComponent, ChipComponent, EmptyStateComponent, FieldComponent, IconButtonComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';
import { InspectionSheetComponent } from './inspection-sheet.component';

/**
 * Inspecciones del mes (contrato 50): las piezas de la compañía (bodegas, carros y voluntarios) con inspección ese mes
 * y las atrasadas. Cada una se registra con su hoja (apta, reparación o baja); «Aptas las elegidas» registra varias de
 * una vez como aptas, hoy.
 */
@Component({
  selector: 'app-inspections-panel',
  imports: [ButtonComponent, CheckboxComponent, ChipComponent, EmptyStateComponent, FieldComponent, IconButtonComponent, IconComponent, InputComponent, InspectionSheetComponent, ListSkeletonComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <app-field label="Mes" for="inspections-month">
        <input app-input id="inspections-month" type="month" [value]="$month()" (input)="$month.set($any($event.target).value || $month())" />
      </app-field>
      <span class="grow"></span>
      @if ($units()?.length) {
        <button app-button type="button" variant="text" (click)="toggleAll()">{{ $picked().size === $units()!.length ? 'Ninguna' : 'Elegir todas' }}</button>
        <button app-button type="button" variant="success" [disabled]="!$picked().size" [loading]="$busy()" (click)="passPicked()">
          <app-icon name="check" [size]="20" />
          Aptas las elegidas ({{ $picked().size }})
        </button>
      }
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($units(); as units) {
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (u of units; track u.unitId; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-3 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <app-checkbox [checked]="$picked().has(u.unitId)" [attr.aria-label]="'Elegir ' + u.item.name + ' ' + u.serial" (checkedChange)="toggle(u.unitId, $event)" />
            <span class="flex min-w-0 grow basis-52 flex-col">
              <b class="text-body">{{ u.item.name }}</b>
              <span class="text-caption text-muted-foreground">{{ detail(u) }} · {{ place(u) }}</span>
              <span class="text-caption">{{ inspection(u) }}</span>
            </span>
            <app-chip [variant]="tag(u).tone"><app-icon [name]="tag(u).icon" [size]="14" />{{ tag(u).label }}</app-chip>
            <button app-button type="button" variant="tonal" (click)="$inspecting.set(u)">Registrar</button>
            <button app-icon-button type="button" icon="chevron-right" variant="ghost" [label]="'Ver ficha de ' + u.serial" [attr.aria-label]="'Ver ficha de ' + u.serial" (click)="openUnit(u)"></button>
          </li>
        } @empty {
          <li><app-empty-state icon="clipboard-check" title="Nada por inspeccionar" description="Ninguna pieza tiene inspección este mes ni atrasada." /></li>
        }
      </ul>
      @if ($overdue(); as overdue) {
        <p class="text-caption text-muted-foreground">{{ overdue }} {{ overdue === 1 ? 'pieza atrasada' : 'piezas atrasadas' }} de meses anteriores.</p>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando las inspecciones…" />
    }
    <app-inspection-sheet [unit]="$inspecting()" (saved)="$inspecting.set(null); reload()" (dismiss)="$inspecting.set(null)" />
  `,
})
export class InspectionsPanelComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $companyId = input.required<string>({ alias: 'companyId' });
  readonly $refresh = input(0, { alias: 'refresh' });
  /** `YYYY-MM`; por defecto, este mes (o el del push). */
  readonly $initialMonth = input<string | null>(null, { alias: 'month' });

  protected readonly $month = signal(new Date().toISOString().slice(0, 7));
  protected readonly $units = signal<readonly EquipmentUnit[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $picked = signal<ReadonlySet<string>>(new Set());
  protected readonly $busy = signal(false);
  protected readonly $inspecting = signal<EquipmentUnit | null>(null);
  protected readonly $overdue = computed(() => (this.$units() ?? []).filter((u) => u.inspection === 'OVERDUE').length);
  readonly #reload = signal(0);

  constructor() {
    toObservable(this.$initialMonth)
      .pipe(takeUntilDestroyed())
      .subscribe((month) => {
        if (month && /^\d{4}-\d{2}$/.test(month)) this.$month.set(month);
      });
    combineLatest([toObservable(this.$companyId), toObservable(this.$month), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([companyId, month]) =>
          this.#api.inspections(companyId, month).pipe(
            tap((units) => {
              this.$error.set(null);
              this.$picked.set(new Set());
              this.$units.set([...units].sort((a, b) => (a.nextInspectionOn ?? '').localeCompare(b.nextInspectionOn ?? '')));
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(equipmentErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected reload() {
    this.#reload.update((n) => n + 1);
  }

  protected toggle(id: string, checked: boolean) {
    this.$picked.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAll() {
    const units = this.$units() ?? [];
    this.$picked.set(this.$picked().size === units.length ? new Set() : new Set(units.map((u) => u.unitId)));
  }

  protected passPicked() {
    const ids = [...this.$picked()];
    if (!ids.length || this.$busy()) return;
    this.$busy.set(true);
    this.#api
      .inspectMany(ids.map((unitId) => ({ unitId, result: 'PASS' as const })))
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (result) => {
          const parts = [`Registraste ${result.created.length} ${result.created.length === 1 ? 'inspección' : 'inspecciones'} como aptas`];
          if (result.existing.length) parts.push(`${result.existing.length} ya estaban`);
          if (result.skipped.length) parts.push(`${result.skipped.length} no se pudieron`);
          this.#toast.show(parts.join(' · ') + '.', result.skipped.length ? 'warning' : 'success');
          this.reload();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(equipmentErrorText(code, status, details), 'error');
        },
      });
  }

  protected openUnit(u: EquipmentUnit) {
    void this.#router.navigate(['/company-equipment/units', u.unitId], { queryParams: { company: this.$companyId() } });
  }

  protected detail = unitDetailText;
  protected place = placeText;
  protected inspection = inspectionText;
  protected tag = (u: EquipmentUnit) => INSPECTION_TAG[u.inspection];
}
