import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldNoteDraft, FieldNoteFormComponent, FormSheetComponent, NoticeComponent } from 'src/ui';
import { FieldNote, PremisesApi } from './premises.api';

/** Mensaje humano para cada error al guardar una nota del lugar. */
export function fieldNoteErrorText(error: unknown): string {
  const { status, code } = readApiError(error);
  if (status === 0) return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
  switch (code) {
    case 'FIELD_NOTE_LOCATION_REQUIRED':
      return 'La emergencia no tiene ubicación: márcala en el mapa antes de dejar una nota del lugar.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada.';
  }
  return 'No pudimos guardar la nota. Inténtalo de nuevo.';
}

/**
 * Nota del lugar desde la central o el panel del oficial (contrato 30). Se guarda sola: el id se crea al abrir la hoja,
 * así que reintentar no la repite. Se ve al instante en la emergencia como «Sin revisar».
 */
@Component({
  selector: 'app-field-note-sheet',
  imports: [ButtonComponent, FieldNoteFormComponent, FormSheetComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$incidentId()" title="Nota del lugar" (dismiss)="$dismiss.emit()">
      <p class="text-body text-muted-foreground">Un acceso, un riesgo, un corte o una fuente de agua. La ven al instante la central, el mando y los carros, como «Sin revisar», y pasa a la ficha del lugar cuando la administración la revisa.</p>
      <app-field-note-form [reset]="$noteId()" (changed)="$draft.set($event)" />
      @if ($error(); as error) {
        <app-notice variant="critical">{{ error }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [disabled]="!$draft()" [loading]="$saving()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class FieldNoteSheetComponent {
  readonly #api = inject(PremisesApi);
  /** La emergencia; `null` cierra la hoja. */
  readonly $incidentId = input<string | null>(null, { alias: 'incidentId' });
  readonly $saved = output<FieldNote>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly $noteId = signal(crypto.randomUUID());
  protected readonly $draft = signal<FieldNoteDraft | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.$incidentId()) return;
      this.$noteId.set(crypto.randomUUID());
      this.$draft.set(null);
      this.$error.set(null);
    });
  }

  protected save() {
    const incidentId = this.$incidentId();
    const draft = this.$draft();
    if (!incidentId || !draft || this.$saving()) return;
    this.$saving.set(true);
    this.$error.set(null);
    this.#api.createNote(incidentId, this.$noteId(), draft).subscribe({
      next: (note) => {
        this.$saving.set(false);
        this.$saved.emit(note);
      },
      error: (error: unknown) => {
        this.$saving.set(false);
        this.$error.set(fieldNoteErrorText(error));
      },
    });
  }
}
