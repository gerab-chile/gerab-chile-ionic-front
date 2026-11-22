import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ChoiceChipComponent, InputComponent } from '../../atoms';
import { FieldComponent } from '../field';
import { SegmentedComponent, SegmentedOption } from '../segmented';
import { PREMISES_ITEM_KIND_TEXT, PremisesItemKind, PremisesItemSeverity } from './attack-card';

export type FieldNoteDraft = Readonly<{ kind: PremisesItemKind; title: string; detail: string | null; severity: PremisesItemSeverity }>;

const KINDS: readonly PremisesItemKind[] = ['ACCESS', 'HAZARD', 'UTILITY', 'WATER', 'NOTE'];
const SEVERITIES: SegmentedOption<PremisesItemSeverity>[] = [
  { value: 'INFO', label: 'Información' },
  { value: 'WARNING', label: 'Atención' },
  { value: 'CRITICAL', label: 'Crítico' },
];

/**
 * Nota del lugar (contrato 30): un acceso, un riesgo, un corte o una fuente de agua que se descubrió en terreno. Se ve al
 * instante en la emergencia como «Sin revisar» y entra a la ficha del lugar cuando la administración la aprueba. Emite
 * el borrador en cada cambio (`changed`, `null` si falta el título); la hoja que la contiene tiene el botón «Guardar».
 * `reset` (cualquier valor nuevo) la deja en blanco.
 */
@Component({
  selector: 'app-field-note-form',
  imports: [ChoiceChipComponent, FieldComponent, InputComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <fieldset class="flex flex-col gap-2">
      <legend class="text-body mb-2 font-bold">Qué es</legend>
      <div class="flex flex-wrap gap-2">
        @for (kind of kinds; track kind) {
          <button app-choice-chip type="button" [selected]="$kind() === kind" [attr.aria-pressed]="$kind() === kind" (click)="$kind.set(kind); emit()">{{ kindText[kind] }}</button>
        }
      </div>
    </fieldset>
    <app-field label="Título" [for]="id + '-title'" hint="Corto, por ejemplo: «Portón con candado por el norte».">
      <input app-input [id]="id + '-title'" maxlength="60" [value]="$title()" (input)="$title.set($any($event.target).value); emit()" />
    </app-field>
    <app-field label="Detalle (opcional)" [for]="id + '-detail'">
      <textarea app-input [id]="id + '-detail'" rows="3" maxlength="200" [value]="$detail()" (input)="$detail.set($any($event.target).value); emit()"></textarea>
    </app-field>
    <div class="flex flex-col gap-2">
      <span class="text-body font-bold" [id]="id + '-severity'">Gravedad</span>
      <app-segmented label="Gravedad" [options]="severities" [value]="$severity()" (valueChange)="$severity.set($event); emit()" />
    </div>
  `,
})
export class FieldNoteFormComponent {
  /** Cambiarlo deja el formulario en blanco (por ejemplo, el id de la nota nueva al abrir la hoja). */
  readonly $reset = input<unknown>(null, { alias: 'reset' });
  readonly $changed = output<FieldNoteDraft | null>({ alias: 'changed' });

  protected readonly id = `field-note-${Math.random().toString(36).slice(2, 8)}`;
  protected readonly kinds = KINDS;
  protected readonly kindText = PREMISES_ITEM_KIND_TEXT;
  protected readonly severities = SEVERITIES;
  protected readonly $kind = signal<PremisesItemKind>('ACCESS');
  protected readonly $title = signal('');
  protected readonly $detail = signal('');
  protected readonly $severity = signal<PremisesItemSeverity>('INFO');
  readonly #draft = computed<FieldNoteDraft | null>(() => {
    const title = this.$title().trim();
    if (!title) return null;
    return { kind: this.$kind(), title, detail: this.$detail().trim() || null, severity: this.$severity() };
  });

  constructor() {
    effect(() => {
      this.$reset();
      this.$kind.set('ACCESS');
      this.$title.set('');
      this.$detail.set('');
      this.$severity.set('INFO');
    });
  }

  protected emit() {
    this.$changed.emit(this.#draft());
  }
}
