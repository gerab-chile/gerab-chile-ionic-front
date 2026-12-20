import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, CrestComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SelectComponent } from 'src/ui';
import { EnrollmentKind, EnrollmentLookup, EnrollmentResult, enrollmentErrorMessage, formatEnrollmentCode, digitsOf, KioskEnrollmentApi } from './kiosk-enrollment.api';

const KIND_OPTIONS: readonly { kind: EnrollmentKind; heading: string; description: string }[] = [
  { kind: 'STATION', heading: 'Marcador de un cuartel', description: 'Fijo junto a la entrada. Marca la entrada y la salida.' },
  { kind: 'VEHICLE', heading: 'Tablet de un carro', description: 'Va en la cabina. Recibe la alarma y lleva la bitácora.' },
  { kind: 'COMMAND', heading: 'Tablet de mando', description: 'Para el oficial a cargo. Entra con su nombre y su PIN.' },
];

/**
 * «Tengo el código del cuerpo» (contrato 67 § 3): escribe el código de 8 dígitos, elige qué es este equipo y a cuál, y
 * vincula. Emite la respuesta (`status: PAIRED` con el token, como `GET /kiosk-pairings/:id`): cada pantalla la guarda
 * por el mismo camino del código de la tablet.
 */
@Component({
  selector: 'app-kiosk-enrollment',
  imports: [ButtonComponent, CrestComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  template: `
    @if ($lookup(); as lookup) {
      <div class="flex items-center gap-3">
        <app-crest [src]="lookup.crestUrl" [name]="lookup.tenantName" [size]="56" />
        <div class="flex min-w-0 grow flex-col">
          <span class="text-caption text-muted-foreground">Vas a vincular este equipo a</span>
          <b class="text-body-lg">{{ lookup.tenantName }}</b>
        </div>
        <button app-button type="button" variant="text" (click)="changeCode()">Cambiar código</button>
      </div>

      <form class="flex flex-col gap-5" (submit)="$event.preventDefault(); enroll()">
        <fieldset class="flex flex-col gap-2.5">
          <legend class="text-body text-muted-foreground mb-1.5">¿Qué es este equipo?</legend>
          @for (option of $kindOptions(); track option.kind) {
            <label app-option-card [heading]="option.heading" [description]="option.description">
              <input app-radio type="radio" name="enrollment-kind" [value]="option.kind" [checked]="$kind() === option.kind" (change)="pickKind(option.kind)" />
            </label>
          }
        </fieldset>

        @if ($kind() === 'STATION') {
          <app-field label="Cuartel" for="enrollment-station" [hint]="lookup.stations.length ? null : 'El cuerpo no tiene cuarteles activos.'">
            <select app-select #target id="enrollment-station" (change)="pickStation($any($event.target).value)">
              <option value="" disabled [selected]="!$stationId()">Elige el cuartel</option>
              @for (station of lookup.stations; track station.id) {
                <option [value]="station.id" [selected]="station.id === $stationId()">{{ station.name }}</option>
              }
            </select>
          </app-field>
        } @else if ($kind() === 'VEHICLE') {
          <app-field label="Carro" for="enrollment-vehicle" [hint]="lookup.vehicles.length ? 'Si el carro ya tenía tablet, la anterior se desvincula.' : 'El cuerpo no tiene carros activos.'">
            <select app-select #target id="enrollment-vehicle" (change)="pickVehicle($any($event.target).value)">
              <option value="" disabled [selected]="!$vehicleId()">Elige el carro</option>
              @for (group of $vehicleGroups(); track group.label) {
                <optgroup [label]="group.label">
                  @for (vehicle of group.vehicles; track vehicle.id) {
                    <option [value]="vehicle.id" [selected]="vehicle.id === $vehicleId()">{{ vehicle.code }}</option>
                  }
                </optgroup>
              }
            </select>
          </app-field>
        }

        <app-field label="Nombre del equipo" for="enrollment-name" hint="Así aparece en la lista de equipos de la administración.">
          <input
            app-input
            id="enrollment-name"
            autocomplete="off"
            enterkeyhint="done"
            maxlength="60"
            [value]="$name()"
            (input)="editName($any($event.target).value)" />
        </app-field>

        @if ($error(); as error) {
          <app-notice variant="critical">{{ error }}</app-notice>
        }
        <button app-button type="submit" size="lg" full [loading]="$busy()" [disabled]="!$ready()">
          <app-icon name="link" [size]="20" />
          Vincular
        </button>
      </form>
    } @else {
      <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); lookup()">
        <app-field label="Código del cuerpo" for="enrollment-code" [error]="$error()" hint="Son 8 números. Lo muestra la administración en Puesta en marcha › Tablets y marcadores.">
          <input
            app-input
            mono
            #codeInput
            id="enrollment-code"
            inputmode="numeric"
            enterkeyhint="go"
            autocomplete="off"
            maxlength="9"
            placeholder="0000 0000"
            [invalid]="!!$error()"
            [value]="$code()"
            (input)="typeCode($event)" />
        </app-field>
        <button app-button type="submit" size="lg" full [loading]="$busy()" [disabled]="$digits().length !== 8">Continuar</button>
      </form>
    }
    <button app-button type="button" variant="text" (click)="$cancel.emit()">
      <app-icon name="arrow-left" [size]="20" />
      Usar el código de esta tablet
    </button>
  `,
})
export class KioskEnrollmentComponent {
  readonly #api = inject(KioskEnrollmentApi);
  readonly #injector = inject(Injector);

  /** Lo que se vincula en esta pantalla; queda marcado al elegir. */
  readonly $preferredKind = input<EnrollmentKind>('STATION', { alias: 'kind' });
  readonly $paired = output<EnrollmentResult>({ alias: 'paired' });
  readonly $cancel = output<void>({ alias: 'cancel' });

  private readonly codeInput = viewChild('codeInput', { read: ElementRef<HTMLInputElement> });
  private readonly target = viewChild('target', { read: ElementRef<HTMLSelectElement> });

  protected readonly $code = signal('');
  protected readonly $digits = computed(() => digitsOf(this.$code()));
  protected readonly $lookup = signal<EnrollmentLookup | null>(null);
  protected readonly $kind = signal<EnrollmentKind>('STATION');
  protected readonly $stationId = signal<string | null>(null);
  protected readonly $vehicleId = signal<string | null>(null);
  protected readonly $name = signal('');
  /** Si la persona escribió el nombre, ya no se cambia al elegir otro cuartel o carro. */
  readonly #nameEdited = signal(false);
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  protected readonly $kindOptions = computed(() => KIND_OPTIONS.filter((option) => option.kind !== 'COMMAND' || this.$lookup()?.commandTablet));
  protected readonly $vehicleGroups = computed(() => {
    const lookup = this.$lookup();
    if (!lookup) return [];
    const stationName = new Map(lookup.stations.map((station) => [station.id, station.name]));
    const groups = new Map<string, EnrollmentLookup['vehicles'][number][]>();
    for (const vehicle of lookup.vehicles) {
      const label = (vehicle.stationId && stationName.get(vehicle.stationId)) || 'Sin cuartel';
      groups.set(label, [...(groups.get(label) ?? []), vehicle]);
    }
    return [...groups].map(([label, vehicles]) => ({ label, vehicles }));
  });
  protected readonly $ready = computed(() => {
    const kind = this.$kind();
    const target = kind === 'STATION' ? this.$stationId() : kind === 'VEHICLE' ? this.$vehicleId() : true;
    return !!target && !!this.$name().trim();
  });

  constructor() {
    this.#focusCode();
  }

  protected typeCode(event: Event) {
    const field = event.target as HTMLInputElement;
    const formatted = formatEnrollmentCode(field.value);
    field.value = formatted;
    this.$code.set(formatted);
    this.$error.set(null);
  }

  protected lookup() {
    if (this.$digits().length !== 8 || this.$busy()) return;
    this.$busy.set(true);
    this.$error.set(null);
    this.#api.lookup(this.$digits()).subscribe({
      next: (lookup) => {
        this.$busy.set(false);
        this.$lookup.set(lookup);
        this.#nameEdited.set(false);
        this.$stationId.set(lookup.stations.length === 1 ? lookup.stations[0].id : null);
        this.$vehicleId.set(lookup.vehicles.length === 1 ? lookup.vehicles[0].id : null);
        const preferred = this.$preferredKind();
        this.pickKind(preferred === 'COMMAND' && !lookup.commandTablet ? 'STATION' : preferred);
        if (preferred === 'COMMAND' && !lookup.commandTablet) this.$error.set('El cuerpo no tiene activa la tablet de mando. Puedes vincularla como marcador o tablet de carro.');
      },
      error: (error) => {
        this.$busy.set(false);
        this.$error.set(enrollmentErrorMessage(error));
        this.#focusCode();
      },
    });
  }

  protected pickKind(kind: EnrollmentKind) {
    this.$kind.set(kind);
    this.$error.set(null);
    this.#suggestName();
    // El cuartel o el carro es lo siguiente por elegir.
    afterNextRender(() => setTimeout(() => this.target()?.nativeElement.focus()), { injector: this.#injector });
  }

  protected pickStation(id: string) {
    this.$stationId.set(id || null);
    this.#suggestName();
  }

  protected pickVehicle(id: string) {
    this.$vehicleId.set(id || null);
    this.#suggestName();
  }

  protected editName(name: string) {
    this.$name.set(name);
    this.#nameEdited.set(true);
  }

  protected changeCode() {
    this.$lookup.set(null);
    this.$error.set(null);
    this.#focusCode();
  }

  protected enroll() {
    if (!this.$ready() || this.$busy()) return;
    const kind = this.$kind();
    this.$busy.set(true);
    this.$error.set(null);
    this.#api
      .enroll(this.$digits(), {
        kind,
        name: this.$name().trim(),
        ...(kind === 'STATION' ? { stationId: this.$stationId()! } : {}),
        ...(kind === 'VEHICLE' ? { vehicleId: this.$vehicleId()! } : {}),
      })
      .subscribe({
        next: (result) => {
          this.$busy.set(false);
          this.$paired.emit(result);
        },
        error: (error) => {
          this.$busy.set(false);
          // El código se cerró o venció mientras se elegía: se vuelve a escribir.
          if (readApiError(error).code === 'ENROLLMENT_CODE_INVALID') {
            this.$lookup.set(null);
            this.#focusCode();
          }
          this.$error.set(enrollmentErrorMessage(error));
        },
      });
  }

  #suggestName() {
    if (this.#nameEdited()) return;
    const lookup = this.$lookup();
    const kind = this.$kind();
    if (kind === 'COMMAND') return this.$name.set('Tablet de mando');
    if (kind === 'STATION') {
      const station = lookup?.stations.find((item) => item.id === this.$stationId());
      return this.$name.set(station ? `Marcador ${station.name}` : '');
    }
    const vehicle = lookup?.vehicles.find((item) => item.id === this.$vehicleId());
    this.$name.set(vehicle ? `Tablet ${vehicle.code}` : '');
  }

  /** Como `app-form-sheet`: después de pintar, en la vuelta siguiente (el botón que abrió el paso suelta el foco). */
  #focusCode() {
    afterNextRender(
      () =>
        setTimeout(() => {
          const field = this.codeInput()?.nativeElement;
          field?.focus();
          field?.select();
        }),
      { injector: this.#injector },
    );
  }
}
