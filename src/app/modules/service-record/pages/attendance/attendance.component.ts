import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { skip } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { CompanyApi } from 'src/app/modules/company/data-access';
import { serviceRecordErrorText } from 'src/app/shared/service-record';
import { FieldComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent } from 'src/ui';
import { AttendanceScope, AttendanceScopeInfo } from '../../data-access';
import { AcademiesTabComponent } from '../../ui/academies-tab.component';
import { AttendanceTableComponent } from '../../ui/attendance-table.component';
import { ClaimsTabComponent, LeavesTabComponent } from '../../ui/requests-tabs.component';

type Tab = 'table' | 'academies' | 'leaves' | 'claims';
const TABS: SegmentedOption<Tab>[] = [
  { value: 'table', label: 'Asistencia' },
  { value: 'academies', label: 'Academias' },
  { value: 'leaves', label: 'Licencias' },
  { value: 'claims', label: 'Reclamos' },
];
const REFRESH_MS = 60_000;

/**
 * «Asistencia» de la compañía (T-075 · contrato 44), para quien tiene `attendance:manage` en su alcance: la tabla por
 * voluntario con CSV e impresión, las academias con «Pasar lista», las licencias y los reclamos por decidir.
 * Se actualiza con `academy.updated` y `leave.updated` de la sala del cuerpo. `?tab=` y `?company=` llegan desde un push.
 */
@Component({
  selector: 'app-attendance',
  imports: [AcademiesTabComponent, AttendanceTableComponent, ClaimsTabComponent, FieldComponent, HeadingComponent, LeavesTabComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex grow flex-col gap-0.5">
        <h1 app-heading>Asistencia</h1>
        @if ($company(); as company) {
          <p class="text-body text-muted-foreground">{{ company.number }}ª Compañía · {{ company.name }}</p>
        }
      </div>
      @if ($resolved() && ($scope()?.companies?.length ?? 0) > 1) {
        <app-field label="Compañía" for="attendance-company">
          <select app-select id="attendance-company" [value]="$companyId()" (change)="pickCompany($any($event.target).value)">
            @for (company of $scope()!.companies; track company.id) {
              <option [value]="company.id">{{ company.number }}ª Compañía · {{ company.name }}</option>
            }
          </select>
        </app-field>
      }
    </div>

    <app-segmented class="w-full @3xl:w-xl" label="Sección" [options]="tabs" [value]="$tab()" (valueChange)="pickTab($event)" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    } @else if (!$scope() || !$resolved()) {
      <app-list-skeleton rows="5" label="Cargando tu compañía…" />
    } @else if (!$company()) {
      <app-notice variant="info">Tu cargo no lleva la asistencia de ninguna compañía.</app-notice>
    } @else {
      @switch ($tab()) {
        @case ('table') {
          <app-attendance-table [company]="$company()" [refresh]="$refresh()" />
        }
        @case ('academies') {
          <app-academies-tab [company]="$company()" [scope]="$scope()" [refresh]="$refresh()" />
        }
        @case ('leaves') {
          <app-leaves-tab [company]="$company()" [refresh]="$refresh()" />
        }
        @case ('claims') {
          <app-claims-tab [company]="$company()" [refresh]="$refresh()" />
        }
      }
    }
  `,
})
export class AttendanceComponent {
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #scopeApi = inject(AttendanceScope);
  readonly #company = inject(CompanyApi);
  readonly #realtime = inject(RealtimeService);

  protected readonly tabs = TABS;
  protected readonly $tab = signal<Tab>(this.#tabFrom(this.#route.snapshot.queryParamMap.get('tab')));
  protected readonly $scope = signal<AttendanceScopeInfo | null>(null);
  protected readonly $companyId = signal<string | null>(this.#route.snapshot.queryParamMap.get('company'));
  protected readonly $company = computed(() => this.$scope()?.companies.find((c) => c.id === this.$companyId()) ?? null);
  protected readonly $error = signal<string | null>(null);
  /** Hasta saber qué compañía mostrar (la mía, si está en el alcance). */
  protected readonly $resolved = signal(false);
  /** Sube con cada aviso en vivo y al deslizar hacia abajo: las pestañas vuelven a pedir. */
  protected readonly $refresh = signal(0);

  constructor() {
    this.#scopeApi.load().subscribe({
      next: (scope) => {
        this.$scope.set(scope);
        if (this.$company() || scope.companies.length <= 1) {
          if (!this.$company()) this.$companyId.set(scope.companies[0]?.id ?? null);
          return this.$resolved.set(true);
        }
        // Mi compañía si está en el alcance; si no, la primera.
        const pick = (id: string | null) => {
          this.$companyId.set(id && scope.companies.some((c) => c.id === id) ? id : (scope.companies[0]?.id ?? null));
          this.$resolved.set(true);
        };
        this.#company.company().subscribe({ next: (mine) => pick(mine.company.id), error: () => pick(null) });
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(serviceRecordErrorText(code, status, details));
      },
    });

    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['academy.updated', 'leave.updated'], pollMs: REFRESH_MS })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.$refresh.update((n) => n + 1));
    registerPullToRefresh(async () => this.$refresh.update((n) => n + 1));

    effect(() => {
      const tab = this.$tab();
      const company = this.$companyId();
      void this.#router.navigate([], { queryParams: { tab: tab === 'table' ? null : tab, company }, queryParamsHandling: 'merge', replaceUrl: true });
    });
  }

  protected pickTab(tab: Tab) {
    this.$tab.set(tab);
  }

  protected pickCompany(id: string) {
    this.$companyId.set(id);
  }

  #tabFrom(value: string | null): Tab {
    return TABS.some((t) => t.value === value) ? (value as Tab) : 'table';
  }
}
