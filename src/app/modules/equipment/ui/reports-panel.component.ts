import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { dateTimeText, EquipmentInventoryApi, equipmentErrorText, EquipmentReport, REPORT_KIND_LABEL, RESOLUTION_LABEL, RESOLUTIONS, ReportResolution } from 'src/app/shared/equipment';
import {
  ButtonComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  SegmentedComponent,
  SegmentedOption,
  ToastService,
} from 'src/ui';

type Status = 'OPEN' | 'RESOLVED';

/**
 * Reportes de los voluntarios (contrato 50): dañada, contaminada, no le queda, perdida u otro, con la nota y la foto.
 * «Resolver» registra lo que se hizo; el cambio o la reparación se hacen desde la ficha del voluntario o de la pieza.
 */
@Component({
  selector: 'app-reports-panel',
  imports: [
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    OptionCardComponent,
    RadioComponent,
    SegmentedComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <app-segmented class="w-full @2xl:w-80" label="Estado" [options]="statuses" [(value)]="$status" />
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($reports(); as reports) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (r of reports; track r.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="r.firefighter.name">
            <div class="flex flex-wrap items-start gap-2">
              <span class="flex min-w-0 grow flex-col">
                <b class="text-body-lg">{{ r.firefighter.name }}</b>
                <span class="text-body">{{ r.item.name }}{{ r.serial ? ' · N° ' + r.serial : '' }}</span>
                <span class="text-caption text-muted-foreground">{{ when(r.createdAt) }}</span>
              </span>
              <app-chip [variant]="r.kind === 'CONTAMINATED' || r.kind === 'LOST' ? 'critical' : 'warning'"><app-icon name="flag" [size]="14" />{{ kind(r) }}</app-chip>
            </div>
            @if (r.note) {
              <p class="text-body">«{{ r.note }}»</p>
            }
            @if (r.status === 'RESOLVED') {
              <span class="text-caption text-success inline-flex items-center gap-1"><app-icon name="circle-check" [size]="14" />{{ resolution(r) }}{{ r.resolvedBy ? ' · ' + r.resolvedBy : '' }}{{ r.resolvedAt ? ' · ' + when(r.resolvedAt) : '' }}{{ r.resolutionNote ? ' · ' + r.resolutionNote : '' }}</span>
            }
            <div class="flex flex-wrap gap-2">
              @if (r.photo) {
                <button app-button type="button" variant="text" (click)="openPhoto(r)">
                  <app-icon name="image" [size]="18" />
                  Ver foto
                </button>
              }
              <button app-button type="button" variant="text" (click)="openPerson(r)">
                <app-icon name="user" [size]="18" />
                Ver su equipo
              </button>
              @if (r.unitId) {
                <button app-button type="button" variant="text" (click)="openUnit(r.unitId)">
                  <app-icon name="search" [size]="18" />
                  Ver la pieza
                </button>
              }
              @if (r.status === 'OPEN') {
                <span class="grow"></span>
                <button app-button type="button" (click)="openResolve(r)">Resolver</button>
              }
            </div>
          </article>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="circle-check" [title]="$status() === 'OPEN' ? 'Sin reportes abiertos' : 'Sin reportes resueltos'" description="Cuando un voluntario reporte un problema con su equipo, aparece aquí." />
        }
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando los reportes…" />
    }

    <app-form-sheet [open]="!!$resolving()" title="Resolver el reporte" [description]="$resolving() ? $resolving()!.firefighter.name + ' · ' + $resolving()!.item.name : null" [autofocus]="false" (dismiss)="$resolving.set(null)">
      <form id="resolve-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); resolve()">
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Qué se hizo">
          @for (r of resolutions; track r.value) {
            <label app-option-card [heading]="r.label">
              <input app-radio type="radio" name="report-resolution" [value]="r.value" [checked]="$resolution() === r.value" (change)="$resolution.set(r.value)" />
            </label>
          }
        </div>
        <app-field label="Nota (opcional)" for="resolve-note">
          <input app-input id="resolve-note" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
        <p class="text-caption text-muted-foreground">Esto solo registra lo que se hizo. El cambio se hace con «Cambiar» en su equipo; la reparación o la baja, en la ficha de la pieza.</p>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$resolving.set(null)">Volver</button>
        <button app-button type="submit" form="resolve-form" [loading]="$busy()">Resolver</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class ReportsPanelComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $companyId = input.required<string>({ alias: 'companyId' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly statuses: SegmentedOption<Status>[] = [
    { value: 'OPEN', label: 'Abiertos' },
    { value: 'RESOLVED', label: 'Resueltos' },
  ];
  protected readonly resolutions = RESOLUTIONS;
  protected readonly $status = signal<Status>('OPEN');
  protected readonly $reports = signal<readonly EquipmentReport[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $resolving = signal<EquipmentReport | null>(null);
  protected readonly $resolution = signal<ReportResolution>('EXCHANGED');
  protected readonly $note = signal('');
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $busy = signal(false);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$companyId), toObservable(this.$status), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([companyId, status]) =>
          this.#api.reports(companyId, status).pipe(
            tap((reports) => {
              this.$error.set(null);
              this.$reports.set(reports);
            }),
            catchError((error) => {
              const { code, status: http, details } = readApiError(error);
              this.$error.set(equipmentErrorText(code, http, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected openResolve(r: EquipmentReport) {
    this.$resolution.set(r.kind === 'DOES_NOT_FIT' ? 'EXCHANGED' : r.kind === 'CONTAMINATED' || r.kind === 'DAMAGED' ? 'REPAIRED' : r.kind === 'LOST' ? 'RETIRED' : 'NO_ACTION');
    this.$note.set('');
    this.$sheetError.set(null);
    this.$resolving.set(r);
  }

  protected resolve() {
    const r = this.$resolving();
    if (!r || this.$busy()) return;
    this.$busy.set(true);
    this.$sheetError.set(null);
    this.#api
      .resolve(r.id, this.$resolution(), this.$note().trim() || null)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show(`Reporte resuelto. Le avisamos a ${r.firefighter.name}.`, 'success');
          this.$resolving.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$sheetError.set(equipmentErrorText(code, status, details));
        },
      });
  }

  protected async openPhoto(r: EquipmentReport) {
    const url = await this.#api.photoUrl(r.photo).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir la foto.', 'error');
  }

  protected openPerson(r: EquipmentReport) {
    void this.#router.navigate(['/company-equipment/firefighters', r.firefighter.id], { queryParams: { name: r.firefighter.name, company: this.$companyId() } });
  }

  protected openUnit(unitId: string) {
    void this.#router.navigate(['/company-equipment/units', unitId], { queryParams: { company: this.$companyId() } });
  }

  protected when = dateTimeText;
  protected kind = (r: EquipmentReport) => REPORT_KIND_LABEL[r.kind];
  protected resolution = (r: EquipmentReport) => (r.resolution ? RESOLUTION_LABEL[r.resolution] : 'Resuelto');
}
