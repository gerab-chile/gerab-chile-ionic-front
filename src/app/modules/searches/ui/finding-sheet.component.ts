import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { CONDITION_LABELS, MissingPersonFinding, SearchesApi, searchErrorText } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapPoint, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

type Outcome = 'FOUND_ALIVE' | 'FOUND_DECEASED';
type Condition = 'AMBULATORY' | 'INJURED' | 'CRITICAL';
export type FindingPerson = Readonly<{ id: string; name: string }>;

/**
 * Registrar o corregir el hallazgo de la persona buscada (contrato 26): con vida (y cómo está) o sin vida, el lugar y
 * una nota. En terreno el lugar es el GPS; en el tablero, el punto del mapa. `correcting` corrige un hallazgo confirmado
 * (revisión del puesto). Desde terreno el resultado no se difunde: la respuesta viene con `resultHidden`.
 */
@Component({
  selector: 'app-finding-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" [title]="$correcting() ? 'Corregir el hallazgo' : 'Hallazgo'" [description]="$description()" (dismiss)="$dismiss.emit()">
      @if ($persons().length > 1) {
        <app-field label="De quién" for="finding-person">
          <select app-select id="finding-person" (change)="$personId.set($any($event.target).value)">
            @for (person of $persons(); track person.id) {
              <option [value]="person.id" [selected]="$personId() === person.id">{{ person.name }}</option>
            }
          </select>
        </app-field>
      }
      <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cómo se encontró">
        <button app-button type="button" size="xl" [variant]="$outcome() === 'FOUND_ALIVE' ? 'success' : 'tonal'" role="radio" [attr.aria-checked]="$outcome() === 'FOUND_ALIVE'" (click)="$outcome.set('FOUND_ALIVE')">
          <app-icon name="heart" [size]="24" />
          Con vida
        </button>
        <button app-button type="button" size="xl" [variant]="$outcome() === 'FOUND_DECEASED' ? 'primary' : 'tonal'" role="radio" [attr.aria-checked]="$outcome() === 'FOUND_DECEASED'" (click)="$outcome.set('FOUND_DECEASED')">
          Sin vida
        </button>
      </div>
      @if ($outcome() === 'FOUND_ALIVE') {
        <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Cómo está">
          @for (condition of conditions; track condition) {
            <button app-button type="button" size="lg" [variant]="$condition() === condition ? 'primary' : 'tonal'" role="radio" [attr.aria-checked]="$condition() === condition" (click)="$condition.set(condition)">
              {{ conditionLabels[condition] }}
            </button>
          }
        </div>
      } @else if ($outcome() === 'FOUND_DECEASED') {
        <app-notice variant="info" icon="lock">El resultado lo ven solo el puesto, la central y los mandos con permiso. Los demás verán «Hallazgo registrado».</app-notice>
      }
      <app-field label="Nota (opcional)" for="finding-note" hint="Dónde exactamente, qué se hizo.">
        <input app-input id="finding-note" maxlength="300" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [disabled]="!$outcome()" [loading]="$saving()" (click)="save()">{{ $correcting() ? 'Corregir' : 'Registrar hallazgo' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class FindingSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $persons = input<readonly FindingPerson[]>([], { alias: 'persons' });
  /** El punto del mapa (tablero); sin él, el GPS del celular. */
  readonly $point = input<MapPoint | null>(null, { alias: 'point' });
  /** Corregir este hallazgo (revisión `CORRECT` del puesto) en vez de registrar uno. */
  readonly $correcting = input<MissingPersonFinding | null>(null, { alias: 'correcting' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<MissingPersonFinding>({ alias: 'saved' });

  protected readonly conditions: readonly Condition[] = ['AMBULATORY', 'INJURED', 'CRITICAL'];
  protected readonly conditionLabels = CONDITION_LABELS;
  protected readonly $personId = signal<string | null>(null);
  protected readonly $outcome = signal<Outcome | null>(null);
  protected readonly $condition = signal<Condition | null>(null);
  protected readonly $note = signal('');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $description = computed(() =>
    this.$correcting() ? 'Queda en el historial del hallazgo.' : this.$point() ? 'En el punto que marcaste en el mapa, a esta hora.' : 'En el lugar donde estás (GPS), a esta hora.',
  );
  #foundAt = new Date().toISOString();

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        const correcting = this.$correcting();
        this.#foundAt = new Date().toISOString();
        this.$personId.set(correcting?.missingPersonId ?? this.$persons()[0]?.id ?? null);
        this.$outcome.set(correcting?.outcome ?? null);
        this.$condition.set(correcting?.condition ?? null);
        this.$note.set('');
        this.$problem.set(null);
      });
    });
  }

  protected async save() {
    const outcome = this.$outcome();
    const personId = this.$personId();
    if (!outcome || !personId) return;
    const condition = outcome === 'FOUND_ALIVE' ? this.$condition() : null;
    if (outcome === 'FOUND_ALIVE' && !condition) return this.$problem.set('Marca cómo está la persona.');
    const note = this.$note().trim() || null;
    const fail = (error: unknown) => {
      const { code, details } = readApiError(error);
      this.$problem.set(searchErrorText(code, details));
    };
    this.$saving.set(true);
    if (this.$correcting()) {
      this.#api
        .reviewFinding(this.$incidentId(), personId, { id: crypto.randomUUID(), action: 'CORRECT', outcome, condition, note })
        .pipe(finalize(() => this.$saving.set(false)))
        .subscribe({ next: (finding) => this.#done(finding, 'Hallazgo corregido.'), error: fail });
      return;
    }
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
    this.#api
      .finding(this.$incidentId(), personId, { id: crypto.randomUUID(), outcome, condition, foundAt: this.#foundAt, location, accuracyM, note })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (finding) =>
          this.#done(finding, finding.duplicateOf ? 'Ese hallazgo ya estaba registrado.' : finding.resultHidden ? 'Hallazgo registrado: espera instrucciones del puesto.' : 'Hallazgo registrado.'),
        error: fail,
      });
  }

  #done(finding: MissingPersonFinding, message: string) {
    this.#toast.show(message, 'success');
    this.$saved.emit(finding);
  }
}
