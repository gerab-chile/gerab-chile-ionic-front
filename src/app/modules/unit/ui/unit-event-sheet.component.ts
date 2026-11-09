import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent } from 'src/ui';
import { CrewMember, EventInput, TabletRadioAction } from '../data-access';

export type UnitSheetKind = 'note' | 'water' | 'hydrant' | 'crew-zone' | 'supply' | 'support' | 'codes' | 'operator';

const TITLES: Record<UnitSheetKind, string> = {
  note: 'Nota a la bitácora',
  water: 'Agua del estanque',
  hydrant: 'Conectado a grifo',
  'crew-zone': 'Personal a la zona',
  supply: 'Pide abastecimiento',
  support: 'Pedir apoyo',
  codes: 'Otras claves',
  operator: '¿Quién opera la tablet?',
};

interface Recognition { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null }

/**
 * Hoja de cada evento que necesita un dato (agua, grifo, personal, nota dictada) o una confirmación (abastecimiento,
 * apoyo, 6-11, 6-12), y la elección de quién opera la tablet (`reportedBy`). Dictar usa el reconocimiento de voz del
 * equipo si lo tiene; si no, se escribe.
 */
@Component({
  selector: 'app-unit-event-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent],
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
          <app-field label="Grifo" for="unit-hydrant" hint="Su número, por ejemplo: G-114.">
            <input app-input mono id="unit-hydrant" maxlength="40" autocapitalize="characters" [value]="$text()" (input)="$text.set($any($event.target).value)" />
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
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        @if ($kind() !== 'codes' && $kind() !== 'operator') {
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
  readonly $submitted = output<EventInput>({ alias: 'submitted' });
  readonly $radio = output<TabletRadioAction>({ alias: 'radio' });
  readonly $operatorChosen = output<string>({ alias: 'operatorChosen' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly waterLevels = [100, 75, 50, 25, 0];
  protected readonly canDictate = !!recognitionClass();
  protected readonly $title = computed(() => {
    const kind = this.$kind();
    return kind ? TITLES[kind] : '';
  });
  protected readonly $text = signal('');
  protected readonly $level = signal<number | null>(null);
  protected readonly $critical = signal(false);
  protected readonly $listening = signal(false);
  #dictated = false;
  #recognition: Recognition | null = null;

  protected readonly $valid = computed(() => {
    const text = this.$text().trim();
    switch (this.$kind()) {
      case 'note':
      case 'hydrant':
        return !!text;
      case 'water':
        return this.$level() !== null;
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
      this.$level.set(null);
      this.$critical.set(false);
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
      case 'water':
        return this.$submitted.emit({ type: 'WATER_LEVEL', percent: this.$level()! });
      case 'hydrant':
        return this.$submitted.emit({ type: 'HYDRANT_CONNECTED', hydrant: text.toUpperCase() });
      case 'crew-zone':
        return this.$submitted.emit({ type: 'CREW_TO_ZONE', count: Number(text) });
      case 'supply':
        return this.$submitted.emit({ type: 'SUPPLY_REQUESTED', ...note });
      case 'support':
        return this.$submitted.emit({ type: 'SUPPORT_REQUESTED', ...note });
    }
  }

  protected radio(action: TabletRadioAction) {
    this.$radio.emit(action);
  }

  protected dictate() {
    if (this.$listening()) return this.#recognition?.stop();
    const Recognition = recognitionClass();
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

function recognitionClass(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
