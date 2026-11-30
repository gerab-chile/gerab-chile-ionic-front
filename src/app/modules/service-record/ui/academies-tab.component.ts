import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  Academy,
  ACADEMY_STATUS,
  academyWhen,
  isoDay,
  MONTH_NAMES,
  NoteSheetComponent,
  NoteSheetRequest,
  ServiceRecordApi,
  serviceRecordErrorText,
} from 'src/app/shared/service-record';
import { ButtonComponent, ChipComponent, EmptyStateComponent, IconButtonComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';
import { AttendanceCompany, AttendanceScopeInfo } from '../data-access';
import { AcademySheetComponent } from './academy-sheet.component';

/**
 * Las academias del mes (contrato 44): citarlas, editarlas, anularlas y «Pasar lista». La lista parte llena con
 * quienes marcaron entrada en el marcador dentro del horario.
 */
@Component({
  selector: 'app-academies-tab',
  imports: [AcademySheetComponent, ButtonComponent, ChipComponent, EmptyStateComponent, IconButtonComponent, IconComponent, ListSkeletonComponent, NoteSheetComponent, NoticeComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <nav class="flex items-center gap-2" aria-label="Mes">
        <button app-icon-button type="button" icon="chevron-left" label="Mes anterior" aria-label="Mes anterior" (click)="move(-1)"></button>
        <span class="text-body-lg min-w-36 text-center font-bold capitalize" aria-live="polite">{{ $monthLabel() }}</span>
        <button app-icon-button type="button" icon="chevron-right" label="Mes siguiente" aria-label="Mes siguiente" (click)="move(1)"></button>
      </nav>
      <span class="grow"></span>
      <button app-button type="button" (click)="create()">
        <app-icon name="plus" [size]="20" />
        Nueva academia
      </button>
    </div>

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($academies(); as academies) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (academy of academies; track academy.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="academy.kindLabel">
            <div class="flex items-start gap-2">
              <app-icon name="graduation-cap" [size]="22" class="text-muted-foreground mt-0.5" />
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body-lg">{{ academy.kindLabel }}</b>
                <span class="text-body font-mono">{{ when(academy) }}</span>
                <span class="text-caption text-muted-foreground">
                  {{ academy.companyNumber ? academy.companyNumber + 'ª Compañía' : 'Todo el cuerpo' }}{{ academy.place ? ' · ' + academy.place : '' }}{{ academy.stationName ? ' · marcador ' + academy.stationName : '' }}
                </span>
              </div>
              <app-chip [variant]="tag(academy).tone"><app-icon [name]="tag(academy).icon" [size]="14" />{{ tag(academy).label }}</app-chip>
            </div>
            @if (academy.status !== 'CANCELLED') {
              <span class="text-body">{{ academy.present }} presentes de {{ academy.cited }} citados</span>
              <div class="flex flex-wrap gap-2">
                <a app-button [variant]="academy.status === 'CLOSED' ? 'tonal' : 'primary'" [routerLink]="['/attendance/academies', academy.id]">
                  <app-icon name="list-checks" [size]="20" />
                  {{ academy.status === 'CLOSED' ? 'Ver la lista' : 'Pasar lista' }}
                </a>
                @if (academy.status === 'SCHEDULED') {
                  <button app-button type="button" variant="text" (click)="edit(academy)">Editar</button>
                  <button app-button type="button" variant="text" (click)="askCancel(academy)">Anular</button>
                }
              </div>
            }
          </article>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="graduation-cap" title="Sin academias este mes" description="Cita una con «Nueva academia»: les avisamos a los citados." />
        }
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando las academias…" />
    }

    <app-academy-sheet
      [open]="$sheetOpen()"
      [academy]="$editing()"
      [companies]="$scope()?.companies ?? []"
      [stations]="$scope()?.stations ?? []"
      [tenantWide]="$scope()?.tenantWide ?? false"
      [defaultCompanyId]="$company()?.id ?? null"
      (saved)="saved()"
      (dismiss)="$sheetOpen.set(false)" />

    <app-note-sheet [request]="$cancelRequest()" [busy]="$busy()" (send)="cancel($event)" (dismiss)="$cancelling.set(null)" />
  `,
})
export class AcademiesTabComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);

  readonly $company = input.required<AttendanceCompany | null>({ alias: 'company' });
  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly $month = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  protected readonly $monthLabel = computed(() => `${MONTH_NAMES[this.$month().getMonth()]} ${this.$month().getFullYear()}`);
  protected readonly $academies = signal<readonly Academy[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sheetOpen = signal(false);
  protected readonly $editing = signal<Academy | null>(null);
  protected readonly $cancelling = signal<Academy | null>(null);
  protected readonly $busy = signal(false);
  readonly #reload = signal(0);
  protected readonly $cancelRequest = computed<NoteSheetRequest | null>(() => {
    const academy = this.$cancelling();
    return academy
      ? { title: 'Anular la academia', description: `${academy.kindLabel} · ${academyWhen(academy)}. Sale del cálculo de asistencia de los citados.`, label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' }
      : null;
  });

  constructor() {
    combineLatest([toObservable(this.$company), toObservable(this.$month), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([company, month]) => {
          if (!company) return EMPTY;
          const from = isoDay(month);
          const to = isoDay(new Date(month.getFullYear(), month.getMonth() + 1, 0));
          return this.#api.academies(from, to, company.id).pipe(
            tap((academies) => {
              this.$error.set(null);
              this.$academies.set([...academies].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(serviceRecordErrorText(code, status, details));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected move(delta: number) {
    const month = this.$month();
    this.$academies.set(null);
    this.$month.set(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }

  protected create() {
    this.$editing.set(null);
    this.$sheetOpen.set(true);
  }

  protected edit(academy: Academy) {
    this.$editing.set(academy);
    this.$sheetOpen.set(true);
  }

  protected saved() {
    this.$sheetOpen.set(false);
    this.#reload.update((n) => n + 1);
  }

  protected askCancel(academy: Academy) {
    this.$cancelling.set(academy);
  }

  protected cancel(note: string | null) {
    const academy = this.$cancelling();
    if (!academy || !note || this.$busy()) return;
    this.$busy.set(true);
    this.#api
      .cancelAcademy(academy.id, note)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show('Anulaste la academia. Ya no cuenta para la asistencia.', 'success');
          this.$cancelling.set(null);
          this.#reload.update((n) => n + 1);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(serviceRecordErrorText(code, status, details), 'error');
        },
      });
  }

  protected when = academyWhen;
  protected tag = (academy: Academy) => ACADEMY_STATUS[academy.status];
}
