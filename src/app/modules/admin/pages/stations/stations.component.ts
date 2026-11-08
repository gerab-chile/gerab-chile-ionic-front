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
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { Company, Kiosk, Station, StationsService } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';

type DetailMode = 'view' | 'pair';
/** El backend anota el último uso como máximo una vez por minuto y la tablet consulta cada 5 s. */
const ONLINE_MS = 3 * 60_000;

/**
 * Cuarteles del cuerpo y sus marcadores (contrato 09). La tablet sin vincular muestra un código en `/kiosk/pair`;
 * aquí se escribe, se elige el cuartel y la tablet queda vinculada sola. Desvincular corta su token.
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
    SkeletonComponent,
    EmptyStateComponent,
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

  /** Marcadores por cuartel: los activos y los desvinculados. */
  readonly $kiosksByStation = computed(() => {
    const map = new Map<string, { active: Kiosk[]; revoked: Kiosk[] }>();
    for (const kiosk of this.$kiosks()) {
      const entry = map.get(kiosk.station.id) ?? { active: [], revoked: [] };
      (kiosk.revokedAt ? entry.revoked : entry.active).push(kiosk);
      map.set(kiosk.station.id, entry);
    }
    return map;
  });
  readonly $selectedKiosks = computed(() => this.$kiosksByStation().get(this.$selected()?.id ?? '') ?? { active: [], revoked: [] });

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
    forkJoin({ stations: this.#stations.stations(), companies: this.#stations.companies(), kiosks })
      .pipe(finalize(() => this.$loading.set(false)))
      .subscribe({
        next: ({ stations, companies, kiosks }) => {
          this.$list.set(stations);
          this.$companies.set(companies);
          this.$kiosks.set(kiosks);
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

  pair() {
    const station = this.$selected();
    if (!station) return;
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { code, name } = this.form.getRawValue();
    this.$saving.set(true);
    this.$formError.set(null);
    this.#stations
      .pairKiosk(station.id, code.trim().toUpperCase(), name.trim())
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (kiosk) => {
          this.#toast.show(`«${kiosk.name}» quedó vinculado a ${station.name}. La tablet se abre sola en unos segundos.`, 'success');
          this.$mode.set('view');
          this.load();
        },
        error: (error) => this.$formError.set(this.#pairError(error)),
      });
  }

  async revoke(kiosk: Kiosk) {
    const accepted = await this.#confirm.ask({
      title: 'Desvincular marcador',
      message: `«${kiosk.name}» deja de funcionar en ${kiosk.station.name} y vuelve a pedir un código. Las marcas que ya hizo se conservan.`,
      confirmText: 'Desvincular',
      destructive: true,
    });
    if (!accepted) return;
    this.#stations.revokeKiosk(kiosk.id).subscribe({
      next: () => {
        this.#toast.show(`«${kiosk.name}» quedó desvinculado.`, 'success');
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
