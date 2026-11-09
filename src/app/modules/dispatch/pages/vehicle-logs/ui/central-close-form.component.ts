import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent } from 'src/ui';
import { EquipmentUnavailableReason, FuelLevel } from 'src/app/modules/unit/data-access/vehicle-tablet.models';
import { FUEL_LABELS, FUEL_LEVELS, thousands, UNAVAILABLE_REASON_LABELS, UNAVAILABLE_REASONS } from 'src/app/modules/unit/data-access/vehicle-tablet.labels';
import { CentralCloseInput, VehicleLogCloseDraft } from '../../../data-access';

interface EquipmentForm { used: boolean; usedQuantity: string; unavailableQuantity: string; reason: EquipmentUnavailableReason }
const BLANK: EquipmentForm = { used: false, usedQuantity: '', unavailableQuantity: '', reason: 'RECHARGE' };

/**
 * Cerrar la bitácora desde la central (contrato 10, decisión 4): con el carro en el cuartel (R-0) se revisa y se cuadra
 * lo que no quedó cerrado en la tablet. Los mismos datos del cierre de la tablet, sin firma ni PIN, más quién los dio
 * por radio o en el cuartel (`reportedBy`). Las advertencias las calcula el backend y no bloquean.
 */
@Component({
  selector: 'app-central-close-form',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let draft = $draft();
    <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
      <div class="grid grid-cols-2 gap-3">
        <app-field label="Kilometraje de llegada" for="central-km" [hint]="$kmHint()" [error]="$kmError()">
          <input app-input mono id="central-km" inputmode="numeric" maxlength="9" autocomplete="off" [value]="$km()" (input)="$km.set($any($event.target).value)" [invalid]="!!$kmError()" />
        </app-field>
        <app-field label="Horómetro de la bomba" for="central-hours" [hint]="draft.pumpHoursStart ? 'Al salir: ' + thousands(draft.pumpHoursStart, 1) + ' h' : 'Sin lectura al salir'" [error]="$hoursError()">
          <input app-input mono id="central-hours" inputmode="decimal" maxlength="9" autocomplete="off" placeholder="Opcional" [value]="$hours()" (input)="$hours.set($any($event.target).value)" [invalid]="!!$hoursError()" />
        </app-field>
      </div>

      <app-field label="Combustible al llegar" for="central-fuel" [error]="$submitted() && !$fuel() ? 'Elige el nivel de combustible.' : null">
        <select app-select id="central-fuel" [value]="$fuel() ?? ''" (change)="$fuel.set($any($event.target).value || null)" [invalid]="$submitted() && !$fuel()">
          <option value="" disabled>Elige el nivel</option>
          @for (level of fuelLevels; track level) {
            <option [value]="level">{{ fuelLabels[level] }}</option>
          }
        </select>
      </app-field>

      @if (draft.equipment.length) {
        <section class="flex flex-col gap-1" aria-labelledby="central-equipment">
          <h3 id="central-equipment"><app-section-label>Material usado</app-section-label></h3>
          @for (item of draft.equipment; track item.itemId) {
            @let form = $equipment()[item.itemId] ?? blank;
            <app-checkbox [checked]="form.used" (checkedChange)="patch(item.itemId, { used: $event })">{{ item.name }} × {{ item.quantity }}</app-checkbox>
            @if (form.used) {
              <div class="grid grid-cols-3 gap-2 pb-2 pl-9">
                <app-field label="Usados" [for]="'c-used-' + item.itemId">
                  <input app-input mono [id]="'c-used-' + item.itemId" inputmode="numeric" maxlength="3" [value]="form.usedQuantity" (input)="patch(item.itemId, { usedQuantity: $any($event.target).value })" />
                </app-field>
                <app-field label="No disponibles" [for]="'c-unavailable-' + item.itemId">
                  <input app-input mono [id]="'c-unavailable-' + item.itemId" inputmode="numeric" maxlength="3" [value]="form.unavailableQuantity" (input)="patch(item.itemId, { unavailableQuantity: $any($event.target).value })" />
                </app-field>
                <app-field label="Motivo" [for]="'c-reason-' + item.itemId">
                  <select app-select [id]="'c-reason-' + item.itemId" [value]="form.reason" (change)="patch(item.itemId, { reason: $any($event.target).value })">
                    @for (reason of reasons; track reason) {
                      <option [value]="reason">{{ reasonLabels[reason] }}</option>
                    }
                  </select>
                </app-field>
              </div>
            }
          }
        </section>
      }

      <app-field label="Novedades del carro" for="central-notes">
        <textarea app-input id="central-notes" rows="2" class="py-3" maxlength="2000" [value]="$notes()" (input)="$notes.set($any($event.target).value)"></textarea>
      </app-field>
      <app-checkbox [checked]="$maintenance()" (checkedChange)="$maintenance.set($event)">Crear orden de mantención</app-checkbox>

      <app-field label="Datos entregados por" for="central-reporter" hint="Quién informó por radio o en el cuartel. Opcional.">
        <select app-select id="central-reporter" [value]="$reportedBy()" (change)="$reportedBy.set($any($event.target).value)">
          <option value="">Nadie en particular</option>
          @for (signer of draft.signers; track signer.firefighterId) {
            <option [value]="signer.firefighterId">{{ signer.name }}</option>
          }
        </select>
      </app-field>

      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <button app-button type="submit" size="lg" full [loading]="$saving()">Cerrar y enviar a validación</button>
    </form>
  `,
})
export class CentralCloseFormComponent {
  readonly $draft = input.required<VehicleLogCloseDraft>({ alias: 'draft' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $submitClose = output<Omit<CentralCloseInput, 'id' | 'closedAt'>>({ alias: 'submitClose' });

  protected readonly thousands = thousands;
  protected readonly fuelLevels = FUEL_LEVELS;
  protected readonly fuelLabels = FUEL_LABELS;
  protected readonly reasons = UNAVAILABLE_REASONS;
  protected readonly reasonLabels = UNAVAILABLE_REASON_LABELS;
  protected readonly blank = BLANK;

  protected readonly $km = signal('');
  protected readonly $hours = signal('');
  protected readonly $fuel = signal<FuelLevel | null>(null);
  protected readonly $equipment = signal<Record<string, EquipmentForm>>({});
  protected readonly $notes = signal('');
  protected readonly $maintenance = signal(false);
  protected readonly $reportedBy = signal('');
  protected readonly $submitted = signal(false);

  readonly #kmValue = computed(() => {
    const raw = this.$km().replace(/\./g, '');
    return /^\d{1,7}$/.test(raw) ? Number(raw) : null;
  });
  readonly #hoursValue = computed(() => {
    const raw = this.$hours().replace(/\./g, '').replace(',', '.');
    return /^\d{1,6}(\.\d)?$/.test(raw) ? Number(raw) : null;
  });
  protected readonly $kmError = computed(() => {
    if (this.$km() && this.#kmValue() === null) return 'Escribe solo números, sin decimales.';
    return this.$submitted() && !this.$km() ? 'Escribe el kilometraje de llegada.' : null;
  });
  protected readonly $hoursError = computed(() => (this.$hours() && this.#hoursValue() === null ? 'Por ejemplo: 1.285,1' : null));
  protected readonly $kmHint = computed(() => {
    // 0: el carro no tenía lectura (se carga en el paso 3 del asistente o con el primer cierre).
    const start = this.$draft().odometerStartKm;
    const end = this.#kmValue();
    if (!start) return 'Sin lectura al salir';
    return end === null ? `Al salir: ${thousands(start)}` : `${thousands(end - start)} km recorridos`;
  });

  protected patch(itemId: string, change: Partial<EquipmentForm>) {
    this.$equipment.update((forms) => ({ ...forms, [itemId]: { ...(forms[itemId] ?? BLANK), ...change } }));
  }

  protected submit() {
    this.$submitted.set(true);
    const km = this.#kmValue();
    const fuel = this.$fuel();
    if (km === null || !fuel || this.$hoursError()) return;
    const hours = this.#hoursValue();
    const notes = this.$notes().trim();
    this.$submitClose.emit({
      odometerKm: km,
      ...(hours === null ? {} : { pumpHours: hours }),
      fuelLevel: fuel,
      equipment: this.$draft().equipment.map((item) => {
        const form = this.$equipment()[item.itemId] ?? BLANK;
        const used = Number(form.usedQuantity);
        const unavailable = Number(form.unavailableQuantity);
        return {
          itemId: item.itemId,
          used: form.used,
          ...(form.used && form.usedQuantity && Number.isInteger(used) ? { usedQuantity: used } : {}),
          ...(form.used && form.unavailableQuantity && Number.isInteger(unavailable) ? { unavailableQuantity: unavailable, unavailableReason: form.reason } : {}),
        };
      }),
      ...(notes ? { notes } : {}),
      maintenanceRequested: this.$maintenance(),
      ...(this.$reportedBy() ? { reportedBy: this.$reportedBy() } : {}),
    });
  }
}
