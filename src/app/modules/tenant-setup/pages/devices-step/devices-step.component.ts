import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of, skip } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { StationsService } from 'src/app/modules/admin/data-access/stations.service';
import { adminErrorMessage } from 'src/app/modules/admin/shared/admin-error-message';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SkeletonComponent,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import { nextSetupStep, OnboardingService, previousSetupStep, SetupAccess, SetupProgressService, setupStepLink } from '../../data-access';
import { StepAssigneeComponent } from '../../ui/step-assignee/step-assignee.component';

/** Un equipo que el cuerpo debería tener: el marcador de cada cuartel y la tablet de cada carro. */
interface ExpectedDevice {
  key: string;
  kind: 'STATION' | 'VEHICLE';
  targetId: string;
  label: string;
  /** Nombre del equipo vinculado, o `null` si falta. */
  pairedName: string | null;
}

/**
 * Paso 5 · Tablets y marcadores (T-157): el código del cuerpo de 8 dígitos (contrato 67) que cada equipo escribe para
 * vincularse solo, qué equipos están vinculados y cuáles faltan (en vivo con `kiosk.paired`), y vincular uno con el
 * código que muestra el equipo (contratos 09 y 10), como antes.
 */
@Component({
  selector: 'app-devices-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,
    ReactiveFormsModule,
    RouterLink,
    TplSetupWizardComponent,
    HeadingComponent,
    IconComponent,
    NoticeComponent,
    SectionLabelComponent,
    ButtonComponent,
    ChipComponent,
    SkeletonComponent,
    FormSheetComponent,
    FieldComponent,
    InputComponent,
  ],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()" [substeps]="$substeps()">
      <app-step-assignee tplStepMeta step="DEVICES" label="Tablets y marcadores" />
      <div class="flex flex-col gap-1.5">
        <h2 app-heading level="alarm-title">Tablets y marcadores</h2>
        <p class="text-body-lg text-muted-foreground max-w-3xl">
          En cada equipo, abre GERAB, toca «Tengo el código del cuerpo» y escribe este código. Se vincula solo al cuartel o al carro.
        </p>
      </div>

      @if (canManage) {
        <section class="flex flex-col gap-3 md:flex-row md:items-center md:gap-5" aria-label="Código del cuerpo para equipos">
          @if (enrollment.value(); as code) {
            <div class="bg-night text-paper rounded-card flex flex-col items-center gap-1.5 px-8 py-6">
              <span class="text-caption text-night-muted">Código para tablets y marcadores</span>
              <span class="text-alarm-title font-mono tracking-widest whitespace-nowrap" [attr.aria-label]="'Código ' + code.code.split('').join(' ')">{{ formatCode(code.code) }}</span>
              <span class="text-caption text-night-muted">Vence {{ expiresLabel(code.expiresAt) }}</span>
            </div>
            <div class="flex flex-col gap-2">
              <p class="text-body">
                {{ code.pairedCount === 1 ? '1 equipo se vinculó con este código.' : code.pairedCount + ' equipos se vincularon con este código.' }}
                Ciérralo cuando estén todos.
              </p>
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="outline" [loading]="$codeBusy()" (click)="closeCode()">Cerrar el código</button>
                <button app-button type="button" variant="text" [disabled]="$codeBusy()" (click)="createCode()">Cambiar el código</button>
              </div>
            </div>
          } @else if (enrollment.isLoading()) {
            <app-skeleton class="h-32 w-80" />
          } @else {
            <div class="flex flex-col gap-2">
              <p class="text-body text-muted-foreground">Crea un código del cuerpo para vincular todos los equipos. Dura 24 horas o hasta que lo cierres.</p>
              <div>
                <button app-button type="button" size="lg" [loading]="$codeBusy()" (click)="createCode()">
                  <app-icon name="key-round" [size]="20" />
                  Crear el código del cuerpo
                </button>
              </div>
            </div>
          }
        </section>
      }

      @if (data.error()) {
        <app-notice variant="critical">No pudimos cargar los equipos. Inténtalo de nuevo.</app-notice>
      } @else if (data.isLoading() && !data.hasValue()) {
        <app-skeleton class="h-40 max-w-3xl" />
      } @else {
        @for (group of $groups(); track group.title) {
          <section class="flex max-w-3xl flex-col gap-2" [attr.aria-labelledby]="'devices-' + group.kind">
            <app-section-label [id]="'devices-' + group.kind">{{ group.title }}</app-section-label>
            @if (!group.items.length) {
              <p class="text-body text-muted-foreground">{{ group.empty }}</p>
            } @else {
              <ul class="bg-card border-border rounded-card flex flex-col border">
                @for (device of group.items; track device.key) {
                  <li class="border-border flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 last:border-b-0">
                    <app-icon class="text-muted-foreground shrink-0" [name]="device.kind === 'STATION' ? 'tablet' : 'truck'" [size]="20" />
                    <span class="flex min-w-0 grow basis-40 flex-col">
                      <span class="text-body-lg truncate font-bold">{{ device.label }}</span>
                      @if (device.pairedName) {
                        <span class="text-caption text-muted-foreground truncate">{{ device.pairedName }}</span>
                      }
                    </span>
                    @if (device.pairedName) {
                      <app-chip variant="success">
                        <app-icon name="check" [size]="14" [strokeWidth]="3" />
                        {{ device.kind === 'STATION' ? 'Vinculado' : 'Vinculada' }}
                      </app-chip>
                    } @else {
                      <app-chip variant="warning">Falta</app-chip>
                      @if (canManage) {
                        <button app-button type="button" variant="text" (click)="open(device)">Con el código del equipo</button>
                      }
                    }
                  </li>
                }
              </ul>
            }
          </section>
        }
      }

      <app-form-sheet [open]="!!$pairing()" [title]="$pairing()?.kind === 'VEHICLE' ? 'Vincular la tablet del ' + $pairing()?.label : 'Vincular el marcador de ' + $pairing()?.label" (dismiss)="close()">
        <ol class="text-body text-muted-foreground flex list-decimal flex-col gap-1 pl-5">
          @if ($pairing()?.kind === 'VEHICLE') {
            <li>En la tablet del carro, abre GERAB en <b class="text-foreground">/unit</b>.</li>
            <li>Escribe aquí el código que muestra. La tablet queda en modo carro.</li>
          } @else {
            <li>En la tablet del cuartel, abre GERAB en <b class="text-foreground">/kiosk</b>.</li>
            <li>Escribe aquí el código que muestra. La tablet queda como marcador.</li>
          }
        </ol>
        <form id="pair-form" class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="pair()" novalidate>
          <app-field label="Código del equipo" for="device-code" [error]="error('code')" hint="Vence a los 10 minutos. Si venció, el equipo muestra otro.">
            <input
              app-input
              mono
              id="device-code"
              class="uppercase"
              formControlName="code"
              placeholder="K7M2QX"
              autocapitalize="characters"
              autocomplete="off"
              spellcheck="false"
              enterkeyhint="done"
              [invalid]="!!error('code')" />
          </app-field>
          <app-field label="Nombre del equipo" for="device-name" [error]="error('name')" hint="Para reconocerlo en la lista.">
            <input app-input id="device-name" formControlName="name" maxlength="60" enterkeyhint="done" [invalid]="!!error('name')" />
          </app-field>
          @if ($formError()) {
            <app-notice variant="critical">{{ $formError() }}</app-notice>
          }
        </form>
        <ng-container sheetActions>
          <button app-button type="button" variant="tonal" (click)="close()">Cancelar</button>
          <button app-button type="submit" form="pair-form" [loading]="$saving()">Vincular</button>
        </ng-container>
      </app-form-sheet>

      <ng-container tplFooter>
        <a app-button variant="outline" [routerLink]="backLink">Atrás</a>
        <p class="text-body text-muted-foreground grow">{{ $summary() }}</p>
        <button app-button type="button" size="lg" (click)="continue()">
          {{ $last() ? 'Terminar' : 'Guardar y seguir' }}
          <app-icon name="chevron-right" [size]="20" [strokeWidth]="2.4" />
        </button>
      </ng-container>

      <ng-container tplAside>
        <app-section-label>Así se usa</app-section-label>
        <p class="text-body">El marcador del cuartel registra quién está disponible. La tablet del carro muestra la emergencia, la ruta y la revisión del material.</p>
        <div class="rounded-tile border-border bg-background flex flex-col gap-2 border p-3.5">
          <p class="text-body font-bold">¿Un equipo que no es del cuerpo?</p>
          <p class="text-body text-muted-foreground">Cada equipo que se vincula aparece aquí al instante. Si alguno no corresponde, desvincúlalo en Administración › Cuarteles y cambia el código.</p>
        </div>
        <div class="rounded-tile border-border bg-background flex flex-col gap-2 border p-3.5">
          <p class="text-body font-bold">¿Te falta un equipo?</p>
          <p class="text-body text-muted-foreground">Puedes seguir sin él y vincularlo después, aquí o en Administración › Cuarteles.</p>
        </div>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class DevicesStepComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #stations = inject(StationsService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly backLink = setupStepLink(previousSetupStep('devices')!);
  readonly $steps = computed(() => this.#progress.steps('devices'));
  readonly $substeps = computed(() => this.#progress.substeps('devices'));
  readonly $subtitle = this.#progress.$subtitle;
  readonly $last = computed(() => !nextSetupStep('devices'));

  readonly data = rxResource({
    stream: () => forkJoin({ stations: this.#stations.stations(), vehicles: this.#stations.vehicles(), kiosks: this.#stations.kiosks() }),
  });

  // ---------- Código del cuerpo (contrato 67) ----------
  readonly #onboarding = inject(OnboardingService);
  readonly enrollment = rxResource({ stream: () => (this.canManage ? this.#onboarding.enrollmentCode() : of(null)) });
  readonly $codeBusy = signal(false);

  constructor() {
    // Cada equipo que se vincula aparece al instante (`kiosk.paired`).
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['kiosk.paired'], pollMs: 30_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.data.reload();
        this.enrollment.reload();
      });
  }

  /** «4829 1307». */
  formatCode(code: string): string {
    return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
  }

  expiresLabel(iso: string): string {
    const date = new Date(iso);
    const time = date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
    const today = new Date().toDateString() === date.toDateString();
    return today ? `hoy a las ${time}` : `el ${date.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric' })} a las ${time}`;
  }

  createCode() {
    this.$codeBusy.set(true);
    this.#onboarding.createEnrollmentCode().subscribe({
      next: (code) => {
        this.$codeBusy.set(false);
        this.enrollment.set(code);
      },
      error: (error) => {
        this.$codeBusy.set(false);
        this.#toast.show(adminErrorMessage(error, 'No pudimos crear el código. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  closeCode() {
    this.$codeBusy.set(true);
    this.#onboarding.closeEnrollmentCode().subscribe({
      next: () => {
        this.$codeBusy.set(false);
        this.enrollment.set(null);
        this.#toast.show('Código cerrado. Los equipos ya vinculados siguen funcionando.');
      },
      error: (error) => {
        this.$codeBusy.set(false);
        this.#toast.show(adminErrorMessage(error, 'No pudimos cerrar el código. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  readonly $groups = computed(() => {
    const { stations = [], vehicles = [], kiosks = [] } = this.data.value() ?? {};
    const active = kiosks.filter((kiosk) => !kiosk.revokedAt);
    const markers: ExpectedDevice[] = stations.map((station) => ({
      key: `s-${station.id}`,
      kind: 'STATION',
      targetId: station.id,
      label: station.name,
      pairedName: active.find((kiosk) => kiosk.kind === 'STATION' && kiosk.station?.id === station.id)?.name ?? null,
    }));
    const tablets: ExpectedDevice[] = vehicles
      .filter((vehicle) => vehicle.status !== 'OUT_OF_SERVICE')
      .map((vehicle) => ({
        key: `v-${vehicle.id}`,
        kind: 'VEHICLE',
        targetId: vehicle.id,
        label: vehicle.code,
        pairedName: active.find((kiosk) => kiosk.kind === 'VEHICLE' && kiosk.vehicle?.id === vehicle.id)?.name ?? null,
      }));
    return [
      { kind: 'STATION', title: 'Marcadores de los cuarteles', empty: 'Todavía no hay cuarteles. Agrégalos en el paso 1.', items: markers },
      { kind: 'VEHICLE', title: 'Tablets de los carros', empty: 'Todavía no hay carros. Agrégalos en el paso 2.', items: tablets },
    ];
  });

  readonly $summary = computed(() => {
    const items = this.$groups().flatMap((group) => group.items);
    const paired = items.filter((item) => item.pairedName).length;
    return items.length ? `${paired} de ${items.length} equipos vinculados · puedes vincular el resto después` : '';
  });

  readonly $pairing = signal<ExpectedDevice | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*[A-Za-z0-9]{3}-?[A-Za-z0-9]{3}\s*$/)]],
    name: ['', [Validators.required, Validators.maxLength(60)]],
  });

  open(device: ExpectedDevice) {
    this.form.reset({ code: '', name: device.kind === 'VEHICLE' ? `Tablet ${device.label}` : `Marcador ${device.label}` });
    this.$formError.set(null);
    this.$pairing.set(device);
  }

  close() {
    this.$pairing.set(null);
  }

  pair() {
    const device = this.$pairing();
    if (!device || this.$saving()) return;
    if (this.form.invalid) return this.form.markAllAsTouched();
    const code = this.form.controls.code.value.trim().replace('-', '').toUpperCase();
    const name = this.form.controls.name.value.trim();
    this.$saving.set(true);
    const request = device.kind === 'VEHICLE' ? this.#stations.pairVehicleTablet(device.targetId, code, name) : this.#stations.pairKiosk(device.targetId, code, name);
    request.subscribe({
      next: () => {
        this.$saving.set(false);
        this.$pairing.set(null);
        this.#toast.show(`${name} quedó vinculado.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$formError.set(pairError(error));
      },
    });
  }

  error(name: 'code' | 'name'): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Son 6 letras o números, como aparecen en el equipo.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  continue() {
    this.#progress.markDone('devices');
    const next = nextSetupStep('devices');
    if (next) {
      this.#router.navigateByUrl(setupStepLink(next));
      return;
    }
    this.#toast.show('Avance guardado. Puedes volver a la puesta en marcha desde el menú de tu cuenta.');
    this.#router.navigate(['/home'], { replaceUrl: true });
  }
}

function pairError(error: unknown): string {
  const { code } = readApiError(error);
  switch (code) {
    case 'KIOSK_PAIRING_INVALID':
      return 'Ese código no sirve: venció, ya se usó o está mal escrito. Revisa el equipo; si muestra otro, escribe el nuevo.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Demasiados códigos equivocados. Vuelve a intentarlo en unos minutos.';
    case 'STATION_NOT_FOUND':
      return 'Ese cuartel ya no existe. Actualiza la lista.';
    case 'VEHICLE_NOT_FOUND':
      return 'Ese carro ya no existe. Actualiza la lista.';
  }
  return adminErrorMessage(error);
}
