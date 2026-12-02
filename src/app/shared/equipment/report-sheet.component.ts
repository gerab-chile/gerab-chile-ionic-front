import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, ToastService } from 'src/ui';
import { EQUIPMENT_PHOTO_MAX, EQUIPMENT_PHOTO_TYPES, equipmentErrorText, REPORT_KINDS, ReportKind } from './equipment';
import { EquipmentInventoryApi } from './equipment.api';
import { ReportTarget } from './person-equipment.component';

/**
 * «Reportar un problema» (contrato 50): qué le pasa (dañada, contaminada, no me queda, perdida u otro), una nota y una
 * foto opcional. Le llega a quien administra el equipo de la compañía.
 */
@Component({
  selector: 'app-equipment-report-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" title="Reportar un problema" [description]="$target()?.name ?? null" [autofocus]="false" (dismiss)="dismiss.emit()">
      <form id="equipment-report-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Qué le pasa">
          @for (k of kinds; track k.value) {
            <label app-option-card [heading]="k.label" [description]="k.hint">
              <input app-radio type="radio" name="equipment-report-kind" [value]="k.value" [checked]="$kind() === k.value" (change)="$kind.set(k.value)" />
            </label>
          }
        </div>
        <app-field label="Nota (opcional)" for="equipment-report-note">
          <textarea app-input id="equipment-report-note" rows="3" maxlength="500" [value]="$note()" (input)="$note.set($any($event.target).value)"></textarea>
        </app-field>
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="fileInput.click()">
            <app-icon name="camera" [size]="20" />
            {{ $file() ? 'Cambiar foto' : 'Agregar foto' }}
          </button>
          <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
          @if ($file(); as file) {
            <app-chip><app-icon name="image" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="equipment-report-form" [loading]="$saving()">Reportar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class EquipmentReportSheetComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<ReportTarget | null>(null, { alias: 'target' });
  readonly saved = output<void>();
  readonly dismiss = output<void>();

  protected readonly kinds = REPORT_KINDS;
  protected readonly $kind = signal<ReportKind | null>(null);
  protected readonly $note = signal('');
  protected readonly $file = signal<File | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  constructor() {
    effect(() => {
      if (!this.$target()) return;
      untracked(() => {
        this.$kind.set(null);
        this.$note.set('');
        this.$file.set(null);
        this.$error.set(null);
      });
    });
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!EQUIPMENT_PHOTO_TYPES.includes(file.type)) return this.$error.set('Solo fotos JPEG, PNG o WEBP.');
    if (file.size > EQUIPMENT_PHOTO_MAX) return this.$error.set('La foto pesa más de 10 MB.');
    this.$error.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const target = this.$target();
    const kind = this.$kind();
    if (!target || this.$saving()) return;
    if (!kind) return this.$error.set('Elige qué le pasa.');
    if (kind === 'OTHER' && !this.$note().trim()) return this.$error.set('Cuenta el problema en la nota.');
    this.$saving.set(true);
    this.$error.set(null);
    try {
      const file = this.$file();
      const photoFileId = file ? await this.#api.upload(file) : null;
      await firstValueFrom(this.#api.report({ ...(target.unitId ? { unitId: target.unitId } : { itemId: target.itemId }), kind, note: this.$note().trim() || null, photoFileId }));
      this.#toast.show('Reportaste el problema. Le avisamos a tu compañía.', 'success');
      this.saved.emit();
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(equipmentErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }
}
