import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { CLUE_TYPE_LABELS, CLUE_TYPES, SearchClueType, SearchFieldOutbox } from 'src/app/shared/searches';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapPoint, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

/**
 * Registrar un indicio (contrato 25): el tipo, qué es, si se movió del lugar y una foto. En terreno el lugar es el GPS
 * del celular; en el tablero, el punto tocado en el mapa (`point`). El lugar y la hora quedan fijos (son la prueba). Va
 * por la cola sin señal: se ve en el tablero al recuperar la conexión.
 */
@Component({
  selector: 'app-clue-new-sheet',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Registrar indicio" [description]="$point() ? 'En el punto que marcaste en el mapa.' : 'En el lugar donde estás (GPS), a esta hora.'" (dismiss)="$dismiss.emit()">
      <app-field label="Qué es" for="clue-type">
        <select app-select id="clue-type" (change)="$type.set($any($event.target).value)">
          @for (type of types; track type) {
            <option [value]="type" [selected]="$type() === type">{{ typeLabels[type] }}</option>
          }
        </select>
      </app-field>
      <app-field label="Descripción" for="clue-description" hint="Por ejemplo: pantufla café, pie izquierdo, junto al cerco.">
        <textarea app-input id="clue-description" rows="3" class="py-3" maxlength="1000" [value]="$description()" (input)="$description.set($any($event.target).value)"></textarea>
      </app-field>
      <app-checkbox [checked]="$moved()" (checkedChange)="$moved.set($event)">Lo saqué del lugar</app-checkbox>
      @if ($moved()) {
        <app-field label="Por qué se movió" for="clue-moved">
          <input app-input id="clue-moved" maxlength="300" [value]="$movedNote()" (input)="$movedNote.set($any($event.target).value)" />
        </app-field>
      }
      <input #photoInput type="file" class="sr-only" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" (change)="pickPhoto(photoInput)" />
      <button app-button type="button" variant="tonal" (click)="photoInput.click()">
        <app-icon name="camera" [size]="20" />
        {{ $photo() ? 'Cambiar foto · ' + $photo()!.name : 'Agregar foto' }}
      </button>
      <p class="text-caption text-muted-foreground">La foto no se puede borrar ni cambiar después: queda con su huella digital para la cadena de custodia.</p>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Registrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class ClueNewSheetComponent {
  readonly #outbox = inject(SearchFieldOutbox);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** El punto del mapa (tablero); sin él, el GPS del celular. */
  readonly $point = input<MapPoint | null>(null, { alias: 'point' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly types = CLUE_TYPES;
  protected readonly typeLabels = CLUE_TYPE_LABELS;
  protected readonly $type = signal<SearchClueType>('CLOTHING');
  protected readonly $description = signal('');
  protected readonly $moved = signal(false);
  protected readonly $movedNote = signal('');
  protected readonly $photo = signal<File | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** La hora del hallazgo es la de abrir la hoja, no la de guardar. */
  #foundAt = new Date().toISOString();

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        this.#foundAt = new Date().toISOString();
        this.$type.set('CLOTHING');
        this.$description.set('');
        this.$moved.set(false);
        this.$movedNote.set('');
        this.$photo.set(null);
        this.$problem.set(null);
      });
    });
  }

  protected pickPhoto(input: HTMLInputElement) {
    this.$photo.set(input.files?.[0] ?? null);
    input.value = '';
  }

  protected async save() {
    const description = this.$description().trim();
    if (!description) return this.$problem.set('Describe el indicio: qué es y cómo está.');
    this.$saving.set(true);
    let location = this.$point();
    let accuracyM: number | null = null;
    if (!location) {
      try {
        const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 });
        location = { lat: coords.latitude, lng: coords.longitude };
        accuracyM = coords.accuracy ? Math.round(coords.accuracy) : null;
      } catch {
        this.$saving.set(false);
        return this.$problem.set('No pudimos leer el GPS. Activa la ubicación y vuelve a intentar.');
      }
    }
    const problem = await this.#outbox.clue(
      this.$incidentId(),
      crypto.randomUUID(),
      { type: this.$type(), description, location, accuracyM, foundAt: this.#foundAt, moved: this.$moved(), movedNote: this.$moved() ? this.$movedNote().trim() || null : null },
      this.$photo(),
    );
    this.$saving.set(false);
    if (problem) return this.$problem.set(problem);
    this.#toast.show(navigator.onLine ? 'Indicio registrado. El puesto ya lo ve.' : 'Sin señal: el indicio quedó guardado y se enviará al recuperarla.', navigator.onLine ? 'success' : 'warning');
    this.$saved.emit();
  }
}
