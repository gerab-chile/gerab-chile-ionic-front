import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { aerialErrorText, SearchesApi } from 'src/app/shared/searches';
import { ButtonComponent, CheckboxComponent, FormSheetComponent, NoticeComponent } from 'src/ui';

export type ReviewerOption = Readonly<{ firefighterId: string; name: string }>;

/**
 * «Elegir revisores» del material aéreo (contrato 65): voluntarios que revisan las fotos y videos sin ver el resto del
 * tablero (hasta 20). El puesto y la central revisan siempre. Se guarda la lista completa.
 */
@Component({
  selector: 'app-aerial-reviewers-sheet',
  imports: [ButtonComponent, CheckboxComponent, FormSheetComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Revisores del material aéreo" description="Revisan las fotos y los videos desde su búsqueda en el celular, sin ver el resto del tablero. Hasta 20." (dismiss)="$dismiss.emit()">
      @for (person of $options(); track person.firefighterId) {
        <app-checkbox [checked]="$chosen().includes(person.firefighterId)" (checkedChange)="toggle(person.firefighterId, $event)">{{ person.name }}</app-checkbox>
      } @empty {
        <p class="text-body text-muted-foreground">Nadie del cuerpo está registrado en la búsqueda.</p>
      }
      @if ($chosen().length > 20) {
        <app-notice variant="warning">Son {{ $chosen().length }}: el máximo es 20.</app-notice>
      }
      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="$chosen().length > 20" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AerialReviewersSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Los del cuerpo registrados en la búsqueda, más los ya nombrados aunque hayan salido. */
  readonly $people = input<readonly ReviewerOption[]>([], { alias: 'people' });
  readonly $current = input<readonly ReviewerOption[]>([], { alias: 'current' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly $chosen = signal<readonly string[]>([]);
  protected readonly $saving = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $options = computed(() => {
    const seen = new Set<string>();
    return [...this.$current(), ...this.$people()].filter((person) => !seen.has(person.firefighterId) && !!seen.add(person.firefighterId)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        this.$chosen.set(this.$current().map((person) => person.firefighterId));
        this.$problem.set(null);
      });
    });
  }

  protected toggle(id: string, checked: boolean) {
    this.$chosen.update((list) => (checked ? [...list.filter((item) => item !== id), id] : list.filter((item) => item !== id)));
  }

  protected save() {
    if (this.$saving() || this.$chosen().length > 20) return;
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api.saveReviewers(this.$incidentId(), this.$chosen()).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$saved.emit();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details, status } = readApiError(error);
        this.$problem.set(status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : aerialErrorText(code, details));
      },
    });
  }
}
