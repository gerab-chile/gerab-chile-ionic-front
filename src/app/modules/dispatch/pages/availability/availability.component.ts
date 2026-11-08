import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, interval, startWith, switchMap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityBoard, ReceivedReportInput } from 'src/app/modules/kiosk/data-access';
import {
  ButtonComponent,
  CentralHeaderComponent,
  CentralNavItem,
  FieldComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  StatComponent,
  ToastService,
  TplStationScreenComponent,
} from 'src/ui';
import { AvailabilityBoardApi, CENTRAL_NAV } from '../../data-access';
import { CompanyColumnComponent } from './ui/company-column.component';
import { RecentReportsComponent } from './ui/recent-reports.component';

const REFRESH_MS = 5000;

/**
 * Disponibilidad del cuerpo (T-043 · lienzo-central/08 · contrato 09): por compañía, si sale, quiénes están en el
 * cuartel, los 0-9 fuera, los 0-8 y quién no ha reportado. La central anota los reportes que llegan por radio,
 * teléfono o WhatsApp. Se consulta cada 5 s hasta T-036.
 */
@Component({
  selector: 'app-availability',
  imports: [
    TplStationScreenComponent,
    CentralHeaderComponent,
    StatComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    FieldComponent,
    SelectComponent,
    ButtonComponent,
    CompanyColumnComponent,
    RecentReportsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './availability.component.html',
})
export class AvailabilityComponent {
  readonly #api = inject(AvailabilityBoardApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);

  readonly nav: CentralNavItem[] = CENTRAL_NAV;
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#auth.$user()?.tenantName ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  readonly $subtitle = computed(() => {
    const board = this.$board();
    return `Disponibilidad${board ? ` · vigente hasta las ${board.shiftChangeTime}` : ''}`;
  });

  readonly $board = signal<AvailabilityBoard | null>(null);
  readonly $loadError = signal(false);

  /** 0-9 disponibles, en los cuarteles, maquinistas 0-9, 0-8 y sin reporte. */
  readonly $stats = computed(() => {
    const totals = this.$board()?.totals;
    return [
      { value: totals?.onDuty ?? 0, label: '0-9 disponibles', tone: 'info' as const },
      { value: totals?.atStation ?? 0, label: 'en los cuarteles', tone: 'success' as const },
      { value: totals?.driversOnDuty ?? 0, label: 'maquinistas 0-9', tone: 'default' as const },
      { value: totals?.offDuty ?? 0, label: '0-8', tone: 'warning' as const },
      { value: totals?.noReport ?? 0, label: 'sin reporte', tone: 'default' as const },
    ];
  });

  // ---------- Registrar reporte recibido ----------
  readonly $people = computed(() =>
    [...(this.$board()?.companies.flatMap((c) => c.people) ?? [])].sort((a, b) => a.companyNumber - b.companyNumber || a.name.localeCompare(b.name)),
  );
  readonly statusOptions: SegmentedOption<ReceivedReportInput['status']>[] = [
    { value: 'ON_DUTY', label: '0-9 · disponible', tone: 'success' },
    { value: 'OFF_DUTY', label: '0-8 · no disponible' },
  ];
  readonly sourceOptions: SegmentedOption<ReceivedReportInput['source']>[] = [
    { value: 'RADIO', label: 'Radio' },
    { value: 'PHONE', label: 'Teléfono' },
    { value: 'WHATSAPP', label: 'WhatsApp' },
  ];
  readonly $firefighterId = signal<string | null>(null);
  readonly $status = signal<ReceivedReportInput['status']>('ON_DUTY');
  readonly $source = signal<ReceivedReportInput['source']>('RADIO');
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);
  /** El mismo id si se reintenta: el backend no duplica. */
  #pendingId: string | null = null;

  constructor() {
    interval(REFRESH_MS)
      .pipe(
        startWith(0),
        switchMap(() =>
          this.#api.board().pipe(
            catchError(() => {
              this.$loadError.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((board) => {
        this.$loadError.set(false);
        this.$board.set(board);
      });
  }

  pickFirefighter(value: string) {
    this.$firefighterId.set(value || null);
    this.$formError.set(null);
    this.#pendingId = null;
  }

  register() {
    const firefighterId = this.$firefighterId();
    if (!firefighterId) return this.$formError.set('Elige al voluntario.');
    const person = this.$people().find((p) => p.firefighterId === firefighterId);
    this.#pendingId ??= crypto.randomUUID();
    this.$saving.set(true);
    this.#api
      .registerReport({ id: this.#pendingId, firefighterId, status: this.$status(), source: this.$source() })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.#pendingId = null;
          this.$firefighterId.set(null);
          this.#toast.show(`Registrado: ${person?.name ?? 'voluntario'} ${this.$status() === 'ON_DUTY' ? '0-9' : '0-8'}.`, 'success');
          this.#api.board().subscribe((board) => this.$board.set(board));
        },
        error: (error) => {
          const { status } = readApiError(error);
          this.$formError.set(status === 403 ? 'No tienes permiso para registrar reportes.' : status === 404 ? 'Ese voluntario ya no está activo.' : 'No se pudo registrar. Vuelve a intentarlo.');
        },
      });
  }
}
