import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, forkJoin, of } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ChipVariant,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { DEVICE_CHECKS } from '../../../unit/data-access/vehicle-tablet.labels';
import { Company, Kiosk, Station, StationsService, StationVehicle } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';
import { GuardCompany, NightGuardSettingsSheetComponent } from 'src/app/shared/night-guard';

type DetailMode = 'view' | 'pair' | 'pair-vehicle' | 'pair-command';
/** El backend anota el último uso como máximo una vez por minuto y la tablet consulta cada 5 s. */
const ONLINE_MS = 3 * 60_000;

/**
 * Cuarteles del cuerpo, sus marcadores (contrato 09) y las tablets de sus carros (contrato 10). La tablet sin vincular
 * muestra un código en `/kiosk/pair` o `/unit/pair`; aquí se escribe, se elige el cuartel (y el carro) y la tablet queda
 * vinculada sola. Desvincular corta su token.
 */
@Component({
  selector: 'app-stations',
  templateUrl: './stations.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    HeadingComponent,
    ChipComponent,
    ButtonComponent,
    IconComponent,
    InputComponent,
    FieldComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    SkeletonComponent,
    EmptyStateComponent,
    NightGuardSettingsSheetComponent,
  ],
})
export class StationsComponent {
  readonly #stations = inject(StationsService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $list = signal<Station[]>([]);
  readonly $companies = signal<Company[]>([]);
  readonly $kiosks = signal<Kiosk[]>([]);
  readonly $vehicles = signal<StationVehicle[]>([]);
  readonly $loading = signal(true);
  readonly $listError = signal<string | null>(null);

  readonly $selected = signal<Station | null>(null);
  readonly $mode = signal<DetailMode | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);

  readonly $canManage = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE);
  });

  /** Equipos por cuartel: marcadores activos, tablets de carro activas y los desvinculados de ambos. */
  /** Guardia nocturna (contrato 42): la administración o quien tiene `night-guard:manage`. */
  readonly $canManageGuard = computed(() => {
    this.#whoami.$whoami();
    return this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE) || this.#access.can(PERMISSIONS.NIGHT_GUARD.MANAGE);
  });
  readonly $guardOpen = signal(false);
  readonly $guardCompanies = computed<GuardCompany[]>(() => {
    const station = this.$selected();
    return station ? this.$companies().filter((c) => station.companyIds.includes(c.id)).map((c) => ({ id: c.id, number: c.number })) : [];
  });

  readonly $kiosksByStation = computed(() => {
    const map = new Map<string, { active: Kiosk[]; tablets: Kiosk[]; revoked: Kiosk[] }>();
    for (const kiosk of this.$kiosks()) {
      if (kiosk.kind === 'COMMAND' || !kiosk.station) continue;
      const entry = map.get(kiosk.station.id) ?? { active: [], tablets: [], revoked: [] };
      (kiosk.revokedAt ? entry.revoked : kiosk.kind === 'VEHICLE' ? entry.tablets : entry.active).push(kiosk);
      map.set(kiosk.station.id, entry);
    }
    return map;
  });
  /** Tablets de mando (contrato 37): del cuerpo, sin cuartel. */
  readonly $commandTablets = computed(() => this.$kiosks().filter((kiosk) => kiosk.kind === 'COMMAND' && !kiosk.revokedAt));
  readonly $selectedKiosks = computed(() => this.$kiosksByStation().get(this.$selected()?.id ?? '') ?? { active: [], tablets: [], revoked: [] });
  readonly $selectedVehicles = computed(() => this.$vehicles().filter((vehicle) => vehicle.stationId === this.$selected()?.id));
  /** El carro elegido ya tiene tablet: vincular otra la desvincula. */
  readonly $replacedTablet = computed(() => this.$selectedKiosks().tablets.find((kiosk) => kiosk.vehicle?.id === this.$vehicleId()) ?? null);
  readonly $vehicleId = signal('');
  readonly $vehicleMissing = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*[A-Za-z0-9]{3}-?[A-Za-z0-9]{3}\s*$/)]],
    name: ['', [Validators.required, Validators.maxLength(60)]],
  });

  constructor() {
    this.load();
  }

  load() {
    this.$loading.set(true);
    this.$listError.set(null);
    // Los marcadores solo con tenant-settings:manage (con «see», GET /kiosks responde 403).
    const kiosks = this.$canManage() ? this.#stations.kiosks() : of([]);
    const vehicles = this.$canManage() ? this.#stations.vehicles() : of([]);
    forkJoin({ stations: this.#stations.stations(), companies: this.#stations.companies(), kiosks, vehicles })
      .pipe(finalize(() => this.$loading.set(false)))
      .subscribe({
        next: ({ stations, companies, kiosks, vehicles }) => {
          this.$list.set(stations);
          this.$companies.set(companies);
          this.$kiosks.set(kiosks);
          this.$vehicles.set([...vehicles].sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })));
          // El detalle abierto se queda con los datos nuevos.
          const selected = this.$selected();
          if (selected) this.$selected.set(stations.find((station) => station.id === selected.id) ?? null);
        },
        error: (error) => this.$listError.set(adminErrorMessage(error, 'No pudimos cargar los cuarteles. Inténtalo de nuevo.')),
      });
  }

  /** «1ª y 2ª Compañía». */
  companiesOf(station: Station): string {
    const numbers = this.$companies()
      .filter((company) => station.companyIds.includes(company.id))
      .map((company) => company.number)
      .sort((a, b) => a - b)
      .map((n) => `${n}ª`);
    return numbers.length ? `${new Intl.ListFormat('es', { type: 'conjunction' }).format(numbers)} Compañía` : 'Sin compañías';
  }

  open(station: Station) {
    this.$selected.set(station);
    this.$mode.set('view');
    this.$formError.set(null);
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
  }

  startPair() {
    const station = this.$selected();
    if (!station) return;
    const taken = this.$selectedKiosks().active.length;
    this.form.reset({ code: '', name: taken ? `Marcador ${taken + 1}` : 'Marcador de la entrada' });
    this.$formError.set(null);
    this.$mode.set('pair');
  }

  startPairVehicle() {
    // Sin carro elegido de entrada: equivocarse de carro deja a otro sin su tablet.
    this.$vehicleId.set('');
    this.$vehicleMissing.set(false);
    this.form.reset({ code: '', name: '' });
    this.$formError.set(null);
    this.$mode.set('pair-vehicle');
  }

  startPairCommand() {
    this.$selected.set(null);
    const taken = this.$commandTablets().length;
    this.form.reset({ code: '', name: `Tablet de mando ${taken + 1}` });
    this.$formError.set(null);
    this.$mode.set('pair-command');
  }

  pickVehicle(vehicleId: string) {
    const previous = this.$vehicles().find((vehicle) => vehicle.id === this.$vehicleId());
    const next = this.$vehicles().find((vehicle) => vehicle.id === vehicleId);
    this.$vehicleId.set(vehicleId);
    this.$vehicleMissing.set(false);
    // El nombre sugerido sigue al carro mientras nadie lo haya cambiado.
    if (next && (!this.form.controls.name.value || this.form.controls.name.value === `Tablet ${previous?.code}`)) this.form.controls.name.setValue(`Tablet ${next.code}`);
  }

  pair() {
    if (this.$mode() === 'pair-command') return this.#pairCommand();
    const station = this.$selected();
    if (!station) return;
    const vehicle = this.$mode() === 'pair-vehicle' ? this.$vehicles().find((item) => item.id === this.$vehicleId()) : null;
    this.$vehicleMissing.set(this.$mode() === 'pair-vehicle' && !vehicle);
    if (this.form.invalid || this.$vehicleMissing()) return this.form.markAllAsTouched();
    const { code, name } = this.form.getRawValue();
    this.$saving.set(true);
    this.$formError.set(null);
    const request = vehicle
      ? this.#stations.pairVehicleTablet(vehicle.id, code.trim().toUpperCase(), name.trim())
      : this.#stations.pairKiosk(station.id, code.trim().toUpperCase(), name.trim());
    request
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (kiosk) => {
          const target = vehicle ? `vinculada a ${vehicle.code}` : `vinculado a ${station.name}`;
          this.#toast.show(`«${kiosk.name}» quedó ${target}. La tablet se abre sola en unos segundos.`, 'success');
          this.$mode.set('view');
          this.load();
        },
        error: (error) => this.$formError.set(this.#pairError(error)),
      });
  }

  #pairCommand() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { code, name } = this.form.getRawValue();
    this.$saving.set(true);
    this.$formError.set(null);
    this.#stations
      .pairCommandTablet(code.trim().toUpperCase(), name.trim())
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (kiosk) => {
          this.#toast.show(`«${kiosk.name}» quedó vinculada como tablet de mando. Se abre sola en unos segundos.`, 'success');
          this.close();
          this.load();
        },
        error: (error) => this.$formError.set(this.#pairError(error)),
      });
  }

  async revoke(kiosk: Kiosk) {
    const tablet = kiosk.kind !== 'STATION';
    const accepted = await this.#confirm.ask({
      title: tablet ? 'Desvincular tablet' : 'Desvincular marcador',
      message:
        kiosk.kind === 'COMMAND'
          ? `«${kiosk.name}» deja de funcionar al instante${kiosk.session ? ` y se cierra la sesión de ${kiosk.session.officerName}` : ''}. Vuelve a pedir un código. Lo que ya registró se conserva.`
          : tablet
            ? `«${kiosk.name}» deja de funcionar en ${kiosk.vehicle?.code ?? 'el carro'} y vuelve a pedir un código. Lo que ya registró se conserva.`
            : `«${kiosk.name}» deja de funcionar en ${kiosk.station?.name ?? 'su cuartel'} y vuelve a pedir un código. Las marcas que ya hizo se conservan.`,
      confirmText: 'Desvincular',
      destructive: true,
    });
    if (!accepted) return;
    this.#stations.revokeKiosk(kiosk.id).subscribe({
      next: () => {
        this.#toast.show(`«${kiosk.name}» quedó ${tablet ? 'desvinculada' : 'desvinculado'}.`, 'success');
        this.load();
      },
      error: (error) => {
        const { code } = readApiError(error);
        this.#toast.show(code === 'KIOSK_NOT_FOUND' ? 'Ese marcador ya no existe. Actualizamos la lista.' : adminErrorMessage(error), 'error');
        this.load();
      },
    });
  }

  /** «En línea», «Último uso 08/11 14:38», «Sin uso todavía». */
  kioskStatus(kiosk: Kiosk): { label: string; variant: ChipVariant } {
    if (!kiosk.lastSeenAt) return { label: 'Sin uso todavía', variant: 'neutral' };
    if (Date.now() - new Date(kiosk.lastSeenAt).getTime() < ONLINE_MS) return { label: 'En línea', variant: 'success' };
    return { label: `Último uso ${dateTime(kiosk.lastSeenAt)}`, variant: 'warning' };
  }

  /** «Cap. J. Soto en la emergencia N° 97 desde las 23:10», o null sin sesión abierta. */
  sessionLine(kiosk: Kiosk): string | null {
    const session = kiosk.session;
    if (!session) return null;
    const incident = session.isDrill ? `el simulacro S-${session.incidentNumber}` : `la emergencia N° ${session.incidentNumber}`;
    return `${session.officerName} en ${incident} desde las ${dateTime(session.since).split(' ')[1]}`;
  }

  /** La tablet activa del carro, si tiene. */
  tabletOf(vehicleId: string): Kiosk | null {
    return this.$selectedKiosks().tablets.find((kiosk) => kiosk.vehicle?.id === vehicleId) ?? null;
  }

  /** «Pendiente: cargador del carro y modo kiosko», de la última revisión de la tablet. */
  pendingCheck(kiosk: Kiosk): string | null {
    const check = kiosk.lastDeviceCheck;
    if (!check) return 'Sin revisión del equipo todavía.';
    if (!check.pendingKeys.length) return null;
    const titles = check.pendingKeys.map((key) => DEVICE_CHECKS.find((item) => item.key === key)?.title.toLowerCase() ?? key);
    return `Pendiente: ${new Intl.ListFormat('es', { type: 'conjunction' }).format(titles)}.`;
  }

  readonly dateTime = dateTime;

  error(name: 'code' | 'name'): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Son 6 letras o números, como aparecen en la tablet.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  #pairError(error: unknown): string {
    const { code, details } = readApiError(error);
    switch (code) {
      case 'KIOSK_PAIRING_INVALID':
        return 'Ese código no sirve: venció, ya se usó o está mal escrito. Revisa la tablet; si muestra otro, escribe el nuevo.';
      case 'TOO_MANY_ATTEMPTS': {
        const at = typeof details['retryAfter'] === 'string' ? dateTime(details['retryAfter']).split(' ')[1] : null;
        return `Demasiados códigos equivocados. Vuelve a intentarlo${at ? ` a las ${at}` : ' en unos minutos'}.`;
      }
      case 'STATION_NOT_FOUND':
        return 'Ese cuartel ya no existe. Actualiza la lista.';
      case 'VEHICLE_NOT_FOUND':
        return 'Ese carro ya no existe. Actualiza la lista.';
      case 'COMMAND_TABLET_DISABLED':
        return 'El cuerpo no tiene activa la tablet de mando. Márcala en Configuración › Mando en la emergencia, en «Tablet de mando (suelta)».';
    }
    return adminErrorMessage(error);
  }
}

/** «08/11 14:38». */
function dateTime(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} ${time}`;
}
