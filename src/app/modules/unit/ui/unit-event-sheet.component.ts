import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { speechRecognitionClass, SpeechRecognitionLike } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FieldNoteDraft, FieldNoteFormComponent, FormSheetComponent, HYDRANT_STATUS_TEXT, HydrantMarkComponent, IconComponent, InputComponent, NearbyHydrant } from 'src/ui';
import { CrewMember, EventInput, TabletRadioAction } from '../data-access';

export type UnitSheetKind = 'note' | 'place-note' | 'water' | 'hydrant' | 'crew-zone' | 'supply' | 'support' | 'codes' | 'operator' | 'command';

const TITLES: Record<UnitSheetKind, string> = {
  note: 'Nota a la bitácora',
  'place-note': 'Nota del lugar',
  water: 'Agua del estanque',
  hydrant: 'Conectado a grifo',
  'crew-zone': 'Personal a la zona',
  supply: 'Pide abastecimiento',
  support: 'Pedir apoyo',
  codes: 'Otras claves',
  operator: '¿Quién opera la tablet?',
  command: '¿Quién toma el mando (7-0)?',
};

/**
 * Hoja de cada evento que necesita un dato (agua, grifo, personal, nota dictada) o una confirmación (abastecimiento,
 * apoyo, 6-11, 6-12), y la elección de quién opera la tablet (`reportedBy`). Dictar usa el reconocimiento de voz del
 * equipo si lo tiene; si no, se escribe.
 */
@Component({
  selector: 'app-unit-event-sheet',
  imports: [ButtonComponent, FieldComponent, FieldNoteFormComponent, FormSheetComponent, HydrantMarkComponent, IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$kind()" [title]="$title()" (dismiss)="$dismiss.emit()">
      @switch ($kind()) {
        @case ('note') {
          <app-field label="Qué pasó" for="unit-note" [hint]="canDictate ? 'Toca «Dictar» y habla; revisa el texto antes de guardar.' : null">
            <textarea app-input id="unit-note" rows="4" maxlength="2000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
          </app-field>
          @if (canDictate) {
            <button app-button type="button" variant="tonal" [attr.aria-pressed]="$listening()" (click)="dictate()">
              <app-icon name="mic" [size]="20" />
              {{ $listening() ? 'Escuchando… toca para terminar' : 'Dictar' }}
            </button>
          }
          <label class="text-body flex min-h-touch items-center gap-3">
            <input type="checkbox" class="size-5" [checked]="$critical()" (change)="$critical.set($any($event.target).checked)" />
            Es crítico: la central lo ve resaltado
          </label>
        }
        @case ('place-note') {
          <p class="text-body text-muted-foreground">Se ve al instante en la central, el mando y los otros carros, como «Sin revisar». Pasa a la ficha del lugar cuando la administración la revisa.</p>
          <app-field-note-form [reset]="$kind()" (changed)="$placeNote.set($event)" />
        }
        @case ('water') {
          <p class="text-body text-muted-foreground">¿Cuánta agua queda en el estanque?</p>
          <div class="grid grid-cols-5 gap-2">
            @for (level of waterLevels; track level) {
              <button app-button type="button" size="lg" [variant]="$level() === level ? 'primary' : 'tonal'" [attr.aria-pressed]="$level() === level" (click)="$level.set(level)">
                {{ level }} %
              </button>
            }
          </div>
        }
        @case ('hydrant') {
          @if ($hydrants().length) {
            <fieldset class="flex flex-col gap-2">
              <legend class="text-body mb-2 font-bold">Los más cercanos</legend>
              @for (hydrant of $hydrants(); track hydrant.id) {
                <button app-button type="button" size="lg" class="justify-start!" [variant]="$hydrantId() === hydrant.id ? 'primary' : 'tonal'" [attr.aria-pressed]="$hydrantId() === hydrant.id" (click)="pickHydrant(hydrant)">
                  <app-hydrant-mark [status]="hydrant.status" [size]="22" />
                  <span class="font-mono">{{ hydrant.code }}</span>
                  <span class="font-normal">a {{ hydrant.distanceMeters }} m · {{ statusText[hydrant.status] }}</span>
                </button>
              }
            </fieldset>
          }
          <app-field [label]="$hydrants().length ? 'U otro grifo' : 'Grifo'" for="unit-hydrant" hint="Su número, por ejemplo: G-114.">
            <input app-input mono id="unit-hydrant" maxlength="40" autocapitalize="characters" [value]="$text()" (input)="$text.set($any($event.target).value); $hydrantId.set(null)" />
          </app-field>
        }
        @case ('crew-zone') {
          <app-field label="¿Cuántos ingresaron a la zona?" for="unit-crew-zone">
            <input app-input mono id="unit-crew-zone" inputmode="numeric" maxlength="2" class="w-28" [value]="$text()" (input)="$text.set($any($event.target).value)" />
          </app-field>
        }
        @case ('supply') {
          <p class="text-body-lg">La central verá «Pide abastecimiento de agua» como evento crítico.</p>
          <app-field label="Detalle (opcional)" for="unit-supply"><input app-input id="unit-supply" maxlength="200" [value]="$text()" (input)="$text.set($any($event.target).value)" /></app-field>
        }
        @case ('support') {
          <p class="text-body-lg">La central verá «Pide apoyo» como evento crítico.</p>
          <app-field label="Qué necesitan (opcional)" for="unit-support"><input app-input id="unit-support" maxlength="200" [value]="$text()" (input)="$text.set($any($event.target).value)" /></app-field>
        }
        @case ('codes') {
          <p class="text-body text-muted-foreground">El carro queda fuera de servicio y la central despacha otro si hace falta.</p>
          <button app-button type="button" variant="tonal" size="lg" (click)="radio('MARK_BREAKDOWN')">En panne · 6-11</button>
          <button app-button type="button" variant="tonal" size="lg" (click)="radio('MARK_COLLISION')">Colisión · 6-12</button>
        }
        @case ('operator') {
          <p class="text-body text-muted-foreground">Lo que se toque en la tablet queda a nombre de esta persona. Puede ser el oficial o el copiloto, para no distraer al maquinista.</p>
          @for (member of $crew(); track member.firefighterId) {
            <button app-button type="button" size="lg" [variant]="member.firefighterId === $operatorId() ? 'primary' : 'tonal'" (click)="$operatorChosen.emit(member.firefighterId)">
              {{ member.name }}
            </button>
          }
        }
        @case ('command') {
          <p class="text-body text-muted-foreground">Queda en la bitácora que tomó el mando desde la tablet de este carro. La central y el panel del oficial lo ven al instante.</p>
          @for (member of $crew(); track member.firefighterId) {
            <button app-button type="button" size="lg" variant="tonal" (click)="$submitted.emit({ type: 'TAKE_COMMAND', firefighterId: member.firefighterId })">
              {{ member.name }}
            </button>
          } @empty {
            <p class="text-body">Primero confirma quiénes van a bordo.</p>
          }
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        @if ($kind() !== 'codes' && $kind() !== 'operator' && $kind() !== 'command') {
          <button app-button type="button" [disabled]="!$valid()" (click)="submit()">{{ $kind() === 'supply' || $kind() === 'support' ? 'Pedir' : 'Guardar' }}</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitEventSheetComponent {
  readonly $kind = input<UnitSheetKind | null>(null, { alias: 'kind' });
  readonly $crew = input<readonly CrewMember[]>([], { alias: 'crew' });
  readonly $operatorId = input<string | null>(null, { alias: 'operatorId' });
  /** «Conectado a grifo»: los cercanos a la emergencia (contrato 20), para elegirlo en vez de escribirlo. */
  readonly $hydrants = input<readonly NearbyHydrant[]>([], { alias: 'hydrants' });
  readonly $submitted = output<EventInput>({ alias: 'submitted' });
  readonly $radio = output<TabletRadioAction>({ alias: 'radio' });
  readonly $operatorChosen = output<string>({ alias: 'operatorChosen' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly waterLevels = [100, 75, 50, 25, 0];
  protected readonly canDictate = !!speechRecognitionClass();
  protected readonly $title = computed(() => {
    const kind = this.$kind();
    return kind ? TITLES[kind] : '';
  });
  protected readonly statusText = HYDRANT_STATUS_TEXT;
  protected readonly $text = signal('');
  protected readonly $hydrantId = signal<string | null>(null);
  protected readonly $level = signal<number | null>(null);
  protected readonly $critical = signal(false);
  protected readonly $placeNote = signal<FieldNoteDraft | null>(null);
  protected readonly $listening = signal(false);
  #dictated = false;
  #recognition: SpeechRecognitionLike | null = null;

  protected readonly $valid = computed(() => {
    const text = this.$text().trim();
    switch (this.$kind()) {
      case 'note':
      case 'hydrant':
        return !!text;
      case 'water':
        return this.$level() !== null;
      case 'place-note':
        return !!this.$placeNote();
      case 'crew-zone':
        return /^([1-9]|[1-4]\d|50)$/.test(text);
      default:
        return true;
    }
  });

  constructor() {
    // Cada vez que se abre, parte en blanco.
    effect(() => {
      this.$kind();
      this.$text.set('');
      this.$hydrantId.set(null);
      this.$level.set(null);
      this.$critical.set(false);
      this.$placeNote.set(null);
      this.#dictated = false;
      this.#recognition?.stop();
    });
    inject(DestroyRef).onDestroy(() => this.#recognition?.stop());
  }

  protected submit() {
    const text = this.$text().trim();
    const note = text ? { note: text } : {};
    switch (this.$kind()) {
      case 'note':
        return this.$submitted.emit({ type: 'NOTE', text, ...(this.#dictated ? { dictated: true } : {}), ...(this.$critical() ? { critical: true } : {}) });
      case 'place-note': {
        const draft = this.$placeNote()!;
        return this.$submitted.emit({ type: 'FIELD_NOTE', fieldNote: { kind: draft.kind, title: draft.title, severity: draft.severity, ...(draft.detail ? { detail: draft.detail } : {}) } });
      }
      case 'water':
        return this.$submitted.emit({ type: 'WATER_LEVEL', percent: this.$level()! });
      case 'hydrant':
        return this.$submitted.emit({ type: 'HYDRANT_CONNECTED', hydrant: text.toUpperCase(), ...(this.$hydrantId() ? { hydrantId: this.$hydrantId()! } : {}) });
      case 'crew-zone':
        return this.$submitted.emit({ type: 'CREW_TO_ZONE', count: Number(text) });
      case 'supply':
        return this.$submitted.emit({ type: 'SUPPLY_REQUESTED', ...note });
      case 'support':
        return this.$submitted.emit({ type: 'SUPPORT_REQUESTED', ...note });
    }
  }

  protected pickHydrant(hydrant: NearbyHydrant) {
    this.$hydrantId.set(hydrant.id);
    this.$text.set(hydrant.code);
  }

  protected radio(action: TabletRadioAction) {
    this.$radio.emit(action);
  }

  protected dictate() {
    if (this.$listening()) return this.#recognition?.stop();
    const Recognition = speechRecognitionClass();
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = 'es-CL';
    recognition.interimResults = false;
    const before = this.$text();
    recognition.onresult = ({ results }) => {
      const said = Array.from(results, (result) => result[0]?.transcript ?? '').join(' ').trim();
      this.$text.set([before, said].filter(Boolean).join(' '));
      this.#dictated = true;
    };
    recognition.onend = () => this.$listening.set(false);
    this.#recognition = recognition;
    this.$listening.set(true);
    recognition.start();
  }
}
