import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { afterFireErrorText, AfterFireApi, errorCode, VEHICLE_TYPE_LABELS, VehicleType, WildfireCostSettings } from 'src/app/shared/after-fire';
import { ButtonComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';

const TYPES = Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[];

/**
 * «Costos» en Administración › «Modo forestal» (contrato 56, `tenant-settings:manage`): las tarifas con que el informe
 * del incendio valoriza las horas de cada tipo de carro, la hora-persona (por defecto $0: los voluntarios no cobran), el
 * m³ de agua de las cisternas y el kilómetro. Pesos enteros; se guarda todo junto con `version`.
 */
@Component({
  selector: 'app-wildfire-costs-settings',
  imports: [ButtonComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="wildfire-costs">
        <app-section-label id="wildfire-costs">Costos del informe del incendio</app-section-label>
        <p class="text-body text-muted-foreground">La valorización: lo que costaría cada hora si se cobrara. Va separada de los gastos reales de tesorería.</p>
        <p class="text-body font-bold">Hora de carro por tipo ($)</p>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          @for (type of types; track type) {
            <app-field [label]="labels[type]" [for]="'cost-' + type">
              <input app-input mono [id]="'cost-' + type" type="number" inputmode="numeric" min="0" [value]="$form()[type] ?? ''" (input)="set(type, $any($event.target).value)" />
            </app-field>
          }
        </div>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Hora-persona ($)" for="cost-person"><input app-input mono id="cost-person" type="number" inputmode="numeric" min="0" [value]="$form()['personHour'] ?? ''" (input)="set('personHour', $any($event.target).value)" /></app-field>
          <app-field label="m³ de agua ($)" for="cost-water"><input app-input mono id="cost-water" type="number" inputmode="numeric" min="0" [value]="$form()['waterM3'] ?? ''" (input)="set('waterM3', $any($event.target).value)" /></app-field>
          <app-field label="Kilómetro ($)" for="cost-km"><input app-input mono id="cost-km" type="number" inputmode="numeric" min="0" enterkeyhint="done" [value]="$form()['km'] ?? ''" (input)="set('km', $any($event.target).value)" /></app-field>
        </div>
        @if (settings.updatedBy) {
          <p class="text-caption text-muted-foreground">Última vez: {{ settings.updatedBy }}</p>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save(settings)"><app-icon name="save" [size]="20" />Guardar costos</button>
      </section>
    }
  `,
})
export class WildfireCostsSettingsComponent {
  readonly #api = inject(AfterFireApi);
  readonly #toast = inject(ToastService);

  protected readonly types = TYPES;
  protected readonly labels = VEHICLE_TYPE_LABELS;
  protected readonly $settings = signal<WildfireCostSettings | null>(null);
  protected readonly $form = signal<Readonly<Record<string, string>>>({});
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    this.#load();
  }

  protected set(key: string, value: string) {
    this.$form.update((form) => ({ ...form, [key]: value }));
    this.$error.set(null);
  }

  protected save(settings: WildfireCostSettings) {
    const form = this.$form();
    const value = (key: string) => Number(form[key] ?? '0');
    const keys = [...TYPES, 'personHour', 'waterM3', 'km'];
    if (keys.some((key) => (form[key] ?? '').trim() === '' || !Number.isInteger(value(key)) || value(key) < 0)) return this.$error.set('Cada tarifa es un monto en pesos, sin decimales (0 si no se cobra).');
    this.$busy.set(true);
    this.#api
      .saveCostSettings({ vehicleTypes: TYPES.map((type) => ({ type, hourly: value(type) })), personHour: value('personHour'), waterM3: value('waterM3'), km: value('km'), version: settings.version })
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show('Costos guardados. Los informes en borrador se recalculan.', 'success');
        },
        error: (error: unknown) => {
          this.#toast.show(afterFireErrorText(error), 'error');
          if (errorCode(error) === 'STALE_UPDATE') this.#load();
        },
      });
  }

  #load() {
    this.#api.costSettings().subscribe({ next: (settings) => this.#apply(settings), error: () => this.$settings.set(null) });
  }

  #apply(settings: WildfireCostSettings) {
    this.$settings.set(settings);
    this.$form.set({
      ...Object.fromEntries(TYPES.map((type) => [type, String(settings.vehicleTypes.find((v) => v.type === type)?.hourly ?? 0)])),
      personHour: String(settings.personHour),
      waterM3: String(settings.waterM3),
      km: String(settings.km),
    });
  }
}
