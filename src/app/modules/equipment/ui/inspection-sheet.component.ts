import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { EquipmentInventoryApi, equipmentErrorText, EquipmentUnit, InspectionResult, RETIRE_REASONS, RetireReason, todayIso, unitDetailText } from 'src/app/shared/equipment';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SelectComponent, ToastService } from 'src/ui';

const RESULTS: readonly { value: InspectionResult; label: string; hint: string }[] = [
  { value: 'PASS', label: 'Apta', hint: 'Sigue en uso. Se calcula la próxima inspección.' },
  { value: 'REPAIR', label: 'A reparación', hint: 'Sale de uso hasta que vuelva de reparación.' },
  { value: 'RETIRE', label: 'Dar de baja', hint: 'Ya no protege. Queda en el historial.' },
];

/**
 * Registrar la inspección de una pieza (contrato 50): apta, a reparación o de baja (con motivo), la fecha (hoy por
 * defecto) y una nota. «Apta» queda elegida: lo normal se registra con un toque.
 */
@Component({
  selector: 'app-inspection-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$unit()" title="Registrar inspección" [description]="$unit() ? $unit()!.item.name + ' · ' + detail($unit()!) : null" [autofocus]="false" (dismiss)="dismiss.emit()">
      <form id="inspection-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Resultado">
          @for (r of results; track r.value) {
            <label app-option-card [heading]="r.label" [description]="r.hint">
              <input app-radio type="radio" name="inspection-result" [value]="r.value" [checked]="$result() === r.value" (change)="$result.set(r.value)" />
            </label>
          }
        </div>
        @if ($result() === 'RETIRE') {
          <app-field label="Motivo de la baja" for="inspection-reason">
            <select app-select id="inspection-reason" [value]="$reason()" (change)="$reason.set($any($event.target).value)">
              @for (r of reasons; track r.value) {
                <option [value]="r.value">{{ r.label }}</option>
              }
            </select>
          </app-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Fecha" for="inspection-date">
            <input app-input id="inspection-date" type="date" [max]="today" [value]="$date()" (input)="$date.set($any($event.target).value)" />
          </app-field>
          <app-field label="Nota (opcional)" for="inspection-note">
            <input app-input id="inspection-note" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
          </app-field>
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="inspection-form" [variant]="$result() === 'RETIRE' ? 'destructive' : 'primary'" [loading]="$saving()">Registrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class InspectionSheetComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  readonly $unit = input<EquipmentUnit | null>(null, { alias: 'unit' });
  readonly saved = output<EquipmentUnit>();
  readonly dismiss = output<void>();

  protected readonly results = RESULTS;
  protected readonly reasons = RETIRE_REASONS;
  protected readonly today = todayIso();
  protected readonly $result = signal<InspectionResult>('PASS');
  protected readonly $reason = signal<RetireReason>('DAMAGED');
  protected readonly $date = signal(todayIso());
  protected readonly $note = signal('');
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  constructor() {
    effect(() => {
      if (!this.$unit()) return;
      untracked(() => {
        this.$result.set('PASS');
        this.$reason.set('DAMAGED');
        this.$date.set(todayIso());
        this.$note.set('');
        this.$error.set(null);
      });
    });
  }

  protected async save() {
    const unit = this.$unit();
    if (!unit || this.$saving()) return;
    this.$saving.set(true);
    this.$error.set(null);
    try {
      const result = this.$result();
      const saved = await firstValueFrom(
        this.#api.inspect(unit.unitId, { result, inspectedOn: this.$date() || null, note: this.$note().trim() || null, ...(result === 'RETIRE' ? { retireReason: this.$reason() } : {}) }),
      );
      this.#toast.show(result === 'PASS' ? `Inspección registrada: apta.` : result === 'REPAIR' ? 'Inspección registrada: va a reparación.' : 'Inspección registrada: quedó de baja.', 'success');
      this.saved.emit(saved);
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(equipmentErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  protected detail = unitDetailText;
}
