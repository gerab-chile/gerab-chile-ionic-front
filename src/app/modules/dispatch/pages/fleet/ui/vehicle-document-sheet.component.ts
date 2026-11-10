import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent } from 'src/ui';
import { DocumentType, VehicleDocument, VehicleDocumentInput } from '../../../data-access';

export type DocumentSheet = Readonly<{ vehicleCode: string; document: VehicleDocument | null }>;

const TYPES: readonly Readonly<{ value: DocumentType; label: string }>[] = [
  { value: 'TECHNICAL_INSPECTION', label: 'Revisión técnica' },
  { value: 'CIRCULATION_PERMIT', label: 'Permiso de circulación' },
  { value: 'INSURANCE', label: 'SOAP' },
  { value: 'OTHER', label: 'Otro' },
];

/** Agregar o editar un documento del carro con su vencimiento (contrato 12). El archivo llega con la integración. */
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
  readonly $saved = output<VehicleDocumentInput>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly types = TYPES;
  protected readonly $type = signal<DocumentType>('TECHNICAL_INSPECTION');
  protected readonly $label = signal('');
  protected readonly $expires = signal('');
  protected readonly $valid = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(this.$expires()) && (this.$type() !== 'OTHER' || !!this.$label().trim()));

  constructor() {
    effect(() => {
      const document = this.$sheet()?.document ?? null;
      this.$type.set(document?.type ?? 'TECHNICAL_INSPECTION');
      this.$label.set(document?.label ?? '');
      this.$expires.set(document?.expiresOn ?? '');
    });
  }

  protected save() {
    const label = this.$label().trim();
    this.$saved.emit({ type: this.$type(), expiresOn: this.$expires(), ...(this.$type() === 'OTHER' && label ? { label } : {}) });
  }
}
