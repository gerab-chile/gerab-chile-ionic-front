import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import {
  CLUE_TYPE_LABELS,
  clock,
  pastFromClock,
  SearchClue,
  SearchesApi,
  SearchStartKind,
  SearchSuggestions,
  SearchTerrainType,
  START_KIND_LABELS,
  suggestionErrorText,
  TERRAIN_LABELS,
  TERRAIN_TYPES,
} from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapPoint, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent } from 'src/ui';

/** Lo que la hoja trae elegido al abrirse (desde «Cambiar partida», un indicio o el punto tocado en el mapa). */
export type SuggestionStartPreset = Readonly<{ missingPersonId: string; kind?: SearchStartKind; clueId?: string | null; point?: MapPoint | null; clock?: string; terrain?: SearchTerrainType | 'AUTO' }>;
type TerrainChoice = SearchTerrainType | 'AUTO';

const KINDS: readonly SearchStartKind[] = ['LAST_SEEN', 'LAST_KNOWN', 'CLUE'];

/**
 * «Punto de partida y terreno» de «Dónde buscar» (contrato 64): desde dónde se calculan los círculos de una persona
 * (el último punto visto de su ficha, un último punto conocido tocado en el mapa o un indicio verificado) y el tipo de
 * terreno (automático o el que elige el mando). Responde la sugerencia ya recalculada.
 */
@Component({
  selector: 'app-suggestion-start-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Punto de partida y terreno" description="Desde aquí se calculan los círculos y el orden de los sectores. Queda en la bitácora." (dismiss)="$dismiss.emit()">
      @if ($persons().length > 1) {
        <app-field label="Persona" for="start-person">
          <select app-select id="start-person" (change)="$personId.set($any($event.target).value)">
            @for (person of $persons(); track person.id) {
              <option [value]="person.id" [selected]="$personId() === person.id">{{ person.name }}</option>
            }
          </select>
        </app-field>
      }
      <div class="grid gap-2" role="radiogroup" aria-label="Desde dónde">
        @for (kind of kinds; track kind) {
          <button
            app-button
            type="button"
            size="lg"
            role="radio"
            [attr.aria-checked]="$kind() === kind"
            [variant]="$kind() === kind ? 'primary' : 'tonal'"
            [disabled]="kind === 'CLUE' && !$clues().length"
            (click)="$kind.set(kind)">
            {{ kindLabels[kind] }}
          </button>
        }
      </div>
      @if (!$clues().length) {
        <p class="text-caption text-muted-foreground">Sin indicios verificados todavía: verifica uno en su hoja para partir desde él.</p>
      }
      @switch ($kind()) {
        @case ('LAST_SEEN') {
          <p class="text-caption text-muted-foreground">El que está en la ficha de la persona. Para cambiarlo, edita la ficha.</p>
        }
        @case ('LAST_KNOWN') {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-body grow">{{ $point() ? 'Punto marcado en el mapa' : 'Falta marcar el punto' }}</span>
            <button app-button type="button" variant="tonal" (click)="pickPoint.emit(snapshot())">
              <app-icon name="map-pin" [size]="18" />
              {{ $point() ? 'Marcar otro' : 'Marcar en el mapa' }}
            </button>
          </div>
          <app-field label="Hora en que estuvo ahí (opcional)" for="start-clock" hint="Por ejemplo, cuando su celular dio señal. Si es más tarde que ahora, se toma la de ayer.">
            <input app-input mono id="start-clock" type="time" [value]="$clock()" (input)="$clock.set($any($event.target).value)" />
          </app-field>
        }
        @case ('CLUE') {
          <app-field label="Indicio verificado" for="start-clue">
            <select app-select id="start-clue" (change)="$clueId.set($any($event.target).value)">
              @for (clue of $clues(); track clue.id) {
                <option [value]="clue.id" [selected]="$clueId() === clue.id">{{ clueLabel(clue) }}</option>
              }
            </select>
          </app-field>
        }
      }
      <div class="flex flex-col gap-1.5">
        <span class="text-body font-bold" id="start-terrain">Tipo de terreno</span>
        <app-segmented label="Tipo de terreno" [options]="terrains" [value]="$terrain()" (valueChange)="$terrain.set($event)" />
        <span class="text-caption text-muted-foreground">Automático lo calcula con los edificios, la costa y el desnivel. Elige otro si lo conoces mejor.</span>
      </div>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$ready()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class SuggestionStartSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Las personas buscadas (MISSING). */
  readonly $persons = input<readonly Readonly<{ id: string; name: string }>[]>([], { alias: 'persons' });
  /** Los indicios de la búsqueda: aquí se ofrecen solo los verificados. */
  readonly $allClues = input<readonly SearchClue[]>([], { alias: 'clues' });
  readonly $preset = input<SuggestionStartPreset | null>(null, { alias: 'preset' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<SearchSuggestions>({ alias: 'saved' });
  /** Cerrar la hoja para tocar el punto en el mapa; vuelve a abrirse con esto más el punto. */
  readonly pickPoint = output<SuggestionStartPreset>();

  protected readonly kinds = KINDS;
  protected readonly kindLabels = START_KIND_LABELS;
  protected readonly terrains: SegmentedOption<TerrainChoice>[] = [{ value: 'AUTO', label: 'Automático' }, ...TERRAIN_TYPES.map((value) => ({ value, label: TERRAIN_LABELS[value] }))];
  protected readonly $clues = computed(() => this.$allClues().filter((clue) => clue.status === 'VERIFIED'));
  protected readonly $personId = signal('');
  protected readonly $kind = signal<SearchStartKind>('LAST_SEEN');
  protected readonly $point = signal<MapPoint | null>(null);
  protected readonly $clock = signal('');
  protected readonly $clueId = signal('');
  protected readonly $terrain = signal<TerrainChoice>('AUTO');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $ready = computed(() => !!this.$personId() && (this.$kind() !== 'LAST_KNOWN' || !!this.$point()) && (this.$kind() !== 'CLUE' || !!this.$clueId()));

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const preset = this.$preset();
      untracked(() => {
        this.$personId.set(preset?.missingPersonId ?? this.$persons()[0]?.id ?? '');
        this.$kind.set(preset?.kind ?? 'LAST_SEEN');
        this.$point.set(preset?.point ?? null);
        this.$clock.set(preset?.clock ?? '');
        this.$clueId.set(preset?.clueId ?? this.$clues()[0]?.id ?? '');
        this.$terrain.set(preset?.terrain ?? 'AUTO');
        this.$problem.set(null);
      });
    });
  }

  protected snapshot(): SuggestionStartPreset {
    return { missingPersonId: this.$personId(), kind: 'LAST_KNOWN', point: this.$point(), clock: this.$clock(), clueId: this.$clueId() || null, terrain: this.$terrain() };
  }

  protected clueLabel(clue: SearchClue): string {
    return `${CLUE_TYPE_LABELS[clue.type]} · ${clock(clue.foundAt)}${clue.description ? ' · ' + clue.description.slice(0, 40) : ''}`;
  }

  protected save() {
    if (!this.$ready() || this.$saving()) return;
    const kind = this.$kind();
    const terrain = this.$terrain();
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api
      .setSuggestionStart(this.$incidentId(), {
        missingPersonId: this.$personId(),
        kind,
        point: kind === 'LAST_KNOWN' ? this.$point() : null,
        at: kind === 'LAST_KNOWN' ? pastFromClock(this.$clock()) : null,
        clueId: kind === 'CLUE' ? this.$clueId() : null,
        terrain: terrain === 'AUTO' ? null : terrain,
      })
      .subscribe({
        next: (suggestions) => {
          this.$saving.set(false);
          this.$saved.emit(suggestions);
        },
        error: (error) => {
          this.$saving.set(false);
          const { code, details, status } = readApiError(error);
          this.$problem.set(status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : suggestionErrorText(code, details));
        },
      });
  }
}
