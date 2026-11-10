import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent } from 'src/ui';
import { DocumentType, VehicleDocument, VehicleDocumentInput } from '../../../data-access';

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'];

export type DocumentSheet = Readonly<{ vehicleCode: string; document: VehicleDocument | null }>;

const TYPES: readonly Readonly<{ value: DocumentType; label: string }>[] = [
  { value: 'TECHNICAL_INSPECTION', label: 'Revisión técnica' },
  { value: 'CIRCULATION_PERMIT', label: 'Permiso de circulación' },
  { value: 'INSURANCE', label: 'SOAP' },
  { value: 'OTHER', label: 'Otro' },
];

/** Agregar o editar un documento del carro con su vencimiento y, si se quiere, su archivo (foto o PDF) · contrato 12. */
@Component({
  selector: 'app-vehicle-document-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let sheet = $sheet();
    <app-form-sheet [open]="!!sheet" [title]="sheet?.document ? 'Editar documento' : 'Agregar documento'" [description]="sheet ? 'Para ' + sheet.vehicleCode + '.' : null" (dismiss)="$dismiss.emit()">
      <app-field label="Documento" for="document-type">
        <select app-select id="document-type" (change)="$type.set($any($event.target).value)">
          @for (type of types; track type.value) {
            <option [value]="type.value" [selected]="type.value === $type()">{{ type.label }}</option>
          }
        </select>
      </app-field>
      @if ($type() === 'OTHER') {
        <app-field label="Nombre" for="document-label">
          <input app-input id="document-label" maxlength="80" [value]="$label()" (input)="$label.set($any($event.target).value)" />
        </app-field>
      }
      <app-field label="Vence el" for="document-expires" hint="Se avisa desde 30 días antes.">
        <input app-input id="document-expires" type="date" [value]="$expires()" (input)="$expires.set($any($event.target).value)" />
      </app-field>
      <div class="flex flex-col gap-2">
        <span class="text-body text-muted-foreground font-medium">Archivo (opcional)</span>
        <div class="flex flex-wrap items-center gap-3">
          <button app-button variant="tonal" type="button" (click)="fileInput.click()">{{ $file() ? 'Cambiar archivo' : $sheet()?.document?.fileUrl ? 'Reemplazar archivo' : 'Adjuntar foto o PDF' }}</button>
          <span class="text-caption text-muted-foreground truncate">{{ $file()?.name ?? ($sheet()?.document?.fileUrl ? 'Ya tiene un archivo.' : 'PDF o imagen, hasta 10 MB.') }}</span>
        </div>
        <input #fileInput type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" hidden (change)="pickFile($event)" />
        @if ($fileError()) {
          <span class="text-caption text-destructive">{{ $fileError() }}</span>
        }
      </div>
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$valid()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class VehicleDocumentSheetComponent {
  readonly $sheet = input<DocumentSheet | null>(null, { alias: 'sheet' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $saved = output<{ input: VehicleDocumentInput; file: File | null }>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly types = TYPES;
  protected readonly $type = signal<DocumentType>('TECHNICAL_INSPECTION');
  protected readonly $label = signal('');
  protected readonly $expires = signal('');
  protected readonly $file = signal<File | null>(null);
  protected readonly $fileError = signal<string | null>(null);
  protected readonly $valid = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(this.$expires()) && (this.$type() !== 'OTHER' || !!this.$label().trim()));

  constructor() {
    effect(() => {
      const document = this.$sheet()?.document ?? null;
      this.$type.set(document?.type ?? 'TECHNICAL_INSPECTION');
      this.$label.set(document?.label ?? '');
      this.$expires.set(document?.expiresOn ?? '');
      this.$file.set(null);
      this.$fileError.set(null);
    });
  }

  protected save() {
    const label = this.$label().trim();
    this.$saved.emit({ input: { type: this.$type(), expiresOn: this.$expires(), ...(this.$type() === 'OTHER' && label ? { label } : {}) }, file: this.$file() });
  }

  protected pickFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) return this.$fileError.set('El archivo pesa más de 10 MB.');
    if (file.type && !ACCEPTED.includes(file.type)) return this.$fileError.set('Solo PDF o imagen (JPEG, PNG, WebP o HEIC).');
    this.$fileError.set(null);
    this.$file.set(file);
  }
}
