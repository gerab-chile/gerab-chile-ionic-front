import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { AvailabilityBoard, clock, ReceivedReportInput, StationPerson } from 'src/app/modules/kiosk/data-access';
import {
  ButtonComponent,
  CentralHeaderComponent,
  CentralNavItem,
  FieldComponent,
  FormSheetComponent,
  InputComponent,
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
import { NightGuardsComponent } from './ui/night-guards.component';
import { PreventiveGuardComponent } from './ui/preventive-guard.component';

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
    FormSheetComponent,
    InputComponent,
    SelectComponent,
    ButtonComponent,
    CompanyColumnComponent,
    RecentReportsComponent,
    NightGuardsComponent,
    PreventiveGuardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './availability.component.html',
})
export class AvailabilityComponent {
  readonly #api = inject(AvailabilityBoardApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #access = inject(AccessService);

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
    // Contrato 17: marcas, 0-9 y carros avisan por el cuerpo; sin conexión, cada 5 s como antes.
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['presence.changed', 'vehicle.updated', 'dispatch.created', 'dispatch.status-changed', 'night-guard.updated'], pollMs: REFRESH_MS })
      .pipe(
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

  // ---------- Corregir una salida olvidada ----------
  readonly $canCheckOut = computed(() => (this.#whoami.$whoami(), this.#access.can(PERMISSIONS.AVAILABILITY.REGISTER)));
  readonly $checkOutFor = signal<StationPerson | null>(null);
  readonly $checkOutTime = signal('');
  readonly $checkOutNote = signal('');
  readonly $checkOutError = signal<string | null>(null);
  readonly $checkingOut = signal(false);
  readonly time = clock;

  openCheckOut(person: StationPerson) {
    this.$checkOutFor.set(person);
    this.$checkOutTime.set(clock(new Date().toISOString()));
    this.$checkOutNote.set('');
    this.$checkOutError.set(null);
  }

  confirmCheckOut() {
    const person = this.$checkOutFor();
    const [hours, minutes] = this.$checkOutTime().split(':').map(Number);
    if (!person?.attendanceId || Number.isNaN(hours) || Number.isNaN(minutes)) return this.$checkOutError.set('Escribe la hora en que salió.');
    // La hora es de hoy; si queda más de un minuto después de ahora, fue antes de la medianoche (guardia nocturna).
    const at = new Date();
    at.setHours(hours, minutes, 0, 0);
    if (at.getTime() > Date.now() + 60_000) at.setDate(at.getDate() - 1);
    // Dentro del mismo minuto de la entrada o de ahora, la hora sin segundos quedaría fuera del rango.
    const since = person.since ? new Date(person.since).getTime() : 0;
    if (at.getTime() < since && since - at.getTime() < 60_000) at.setTime(since);
    if (at.getTime() > Date.now()) at.setTime(Date.now());
    this.$checkingOut.set(true);
    this.$checkOutError.set(null);
    this.#api
      .checkOut(person.attendanceId, at.toISOString(), this.$checkOutNote().trim() || null)
      .pipe(finalize(() => this.$checkingOut.set(false)))
      .subscribe({
        next: () => {
          this.$checkOutFor.set(null);
          this.#toast.show(`Salida de ${person.name} marcada a las ${clock(at.toISOString())}. Sigue 0-9 fuera del cuartel.`, 'success');
          this.#reload();
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          if (code === 'ATTENDANCE_ALREADY_CLOSED' || code === 'ATTENDANCE_NOT_FOUND') {
            this.$checkOutFor.set(null);
            this.#toast.show(`Alguien ya marcó la salida de ${person.name}.`, 'warning');
            this.#reload();
          } else if (code === 'INVALID_OCCURRED_AT') {
            this.$checkOutError.set(`La hora no puede ser antes de la entrada (${clock(person.since)}) ni después de ahora.`);
          } else {
            this.$checkOutError.set(status === 403 ? 'No tienes permiso para corregir salidas.' : 'No se pudo marcar. Vuelve a intentarlo.');
          }
        },
      });
  }

  #reload() {
    this.#api.board().subscribe({ next: (board) => this.$board.set(board), error: () => undefined });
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
