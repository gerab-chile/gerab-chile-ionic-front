import { PendingExpensesComponent } from '../../ui/pending-expenses.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { skip } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { Treasury, TreasuryApi, treasuryErrorText } from 'src/app/shared/treasury';
import { ChipComponent, FieldComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent } from 'src/ui';
import { DuesPanelComponent } from '../../ui/dues-panel.component';
import { FundsPanelComponent } from '../../ui/funds-panel.component';
import { MonthsPanelComponent } from '../../ui/months-panel.component';
import { MovementsPanelComponent } from '../../ui/movements-panel.component';
import { SummaryPanelComponent } from '../../ui/summary-panel.component';

type Tab = 'summary' | 'movements' | 'dues' | 'funds' | 'months';
const TABS: readonly Tab[] = ['summary', 'movements', 'dues', 'funds', 'months'];

/**
 * «Tesorería» (T-077 · contrato 51, `treasury:manage` o `treasury:see`): la del cuerpo o la de una compañía, con el
 * resumen del mes y las cuentas, los movimientos, las cuotas, los fondos con sus rendiciones y el cierre de mes. Con solo
 * lectura (`canManage` falso) se ven los mismos datos sin botones para cambiar. Se actualiza con `treasury.updated`.
 */
@Component({
  selector: 'app-treasury',
  imports: [PendingExpensesComponent, 
    ChipComponent,
    DuesPanelComponent,
    FieldComponent,
    FundsPanelComponent,
    HeadingComponent,
    IconComponent,
    ListSkeletonComponent,
    MonthsPanelComponent,
    MovementsPanelComponent,
    NoticeComponent,
    SegmentedComponent,
    SelectComponent,
    SummaryPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex grow flex-col gap-0.5">
        <h1 app-heading>Tesorería</h1>
        @if ($treasury(); as treasury) {
          <p class="text-body text-muted-foreground inline-flex items-center gap-2">
            {{ treasury.name }}
            @if (!treasury.canManage) {
              <app-chip><app-icon name="eye" [size]="14" />Solo lectura</app-chip>
            }
          </p>
        }
      </div>
      @if ($treasuries().length > 1) {
        <app-field label="Tesorería" for="treasury-pick">
          <select app-select id="treasury-pick" [value]="$treasuryId()" (change)="$treasuryId.set($any($event.target).value)">
            @for (t of $treasuries(); track t.id) {
              <option [value]="t.id">{{ t.name }}</option>
            }
          </select>
        </app-field>
      }
    </div>

    <app-segmented class="w-full" label="Sección" [options]="tabs" [(value)]="$tab" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($treasury(); as treasury) {
      <!-- Contrato 54: las cargas de combustible pagadas por el cuerpo en una emergencia. -->
      <app-pending-expenses [treasury]="treasury" [refresh]="$refresh()" (changed)="reloadTreasuries()" />
      @switch ($tab()) {
        @case ('movements') {
          <app-movements-panel [treasury]="treasury" [refresh]="$refresh()" [withoutFile]="$withoutFile()" />
        }
        @case ('dues') {
          <app-dues-panel [treasury]="treasury" [refresh]="$refresh()" />
        }
        @case ('funds') {
          <app-funds-panel [treasury]="treasury" [refresh]="$refresh()" />
        }
        @case ('months') {
          <app-months-panel [treasury]="treasury" [refresh]="$refresh()" />
        }
        @default {
          <app-summary-panel [treasury]="treasury" [refresh]="$refresh()" (openTab)="open($event)" (changed)="reloadTreasuries()" />
        }
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando la tesorería…" />
    }
  `,
})
export class TreasuryComponent {
  readonly #api = inject(TreasuryApi);
  readonly #realtime = inject(RealtimeService);
  readonly #query = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly tabs: SegmentedOption<Tab>[] = [
    { value: 'summary', label: 'Resumen' },
    { value: 'movements', label: 'Movimientos' },
    { value: 'dues', label: 'Cuotas' },
    { value: 'funds', label: 'Fondos' },
    { value: 'months', label: 'Cierres' },
  ];
  protected readonly $tab = signal<Tab>(((tab) => (TABS.includes(tab as Tab) ? (tab as Tab) : 'summary'))(this.#query.get('tab')));
  protected readonly $treasuries = signal<readonly Treasury[]>([]);
  protected readonly $treasuryId = signal('');
  protected readonly $treasury = computed(() => this.$treasuries().find((t) => t.id === this.$treasuryId()) ?? null);
  protected readonly $error = signal<string | null>(null);
  /** Sube con cada `treasury.updated`: los paneles vuelven a pedir. */
  protected readonly $refresh = signal(0);
  /** Desde el resumen: «N sin comprobante» abre los movimientos con ese filtro. */
  protected readonly $withoutFile = signal(false);

  constructor() {
    const wanted = this.#query.get('treasury');
    this.#api.treasuries().subscribe({
      next: (list) => {
        // Primero las que puedo cambiar (la de mi compañía), después el cuerpo y el resto.
        const sorted = [...list].sort((a, b) => Number(b.canManage) - Number(a.canManage) || Number(a.kind === 'TENANT') - Number(b.kind === 'TENANT') || a.name.localeCompare(b.name, 'es'));
        this.$treasuries.set(sorted);
        this.$treasuryId.set(sorted.find((t) => t.id === wanted)?.id ?? sorted[0]?.id ?? '');
        if (!sorted.length) this.$error.set('Tu cargo no ve ninguna tesorería.');
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(treasuryErrorText(code, status, details));
      },
    });
    this.#realtime
      .watch({ rooms: () => (this.$treasuryId() ? [`treasury:${this.$treasuryId()}`] : []), types: ['treasury.updated'], pollMs: 180_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.$refresh.update((n) => n + 1));
    registerPullToRefresh(async () => this.$refresh.update((n) => n + 1));
  }

  protected open(target: { tab: Tab; withoutFile?: boolean }) {
    this.$withoutFile.set(!!target.withoutFile);
    this.$tab.set(target.tab);
  }

  /** Cambió el nombre o los datos para transferir: se vuelve a pedir la lista. */
  protected reloadTreasuries() {
    this.#api.treasuries().subscribe({ next: (list) => this.$treasuries.update((old) => old.map((t) => list.find((n) => n.id === t.id) ?? t)) });
  }
}
