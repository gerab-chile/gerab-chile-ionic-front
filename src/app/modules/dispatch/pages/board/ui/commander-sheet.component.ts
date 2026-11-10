import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, timer } from 'rxjs';
import {
  ButtonComponent,
  FieldComponent,
  FormSheetComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
} from 'src/ui';
import { DispatchBoardApi, IncidentDetail } from '../../../data-access';

type Candidate = Readonly<{ firefighterId: string; name: string; detail: string }>;

/**
 * Asignar el mando desde la central (contrato 11, `PUT /incidents/{id}/commander`), cuando el oficial lo informa por
 * radio. Primero quienes respondieron «voy» a la emergencia; con `personnel:see`, además, buscar a cualquier voluntario.
 */
@Component({
  selector: 'app-commander-sheet',
  imports: [
    ButtonComponent,
    FieldComponent,
    FormSheetComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet
      [open]="$open()"
      title="Asignar el mando · 7-0"
      description="Quién quedó a cargo según la radio. Queda en la bitácora."
      (dismiss)="$dismiss.emit()">
      @if ($responders().length) {
      <app-section-label>Respondieron «voy»</app-section-label>
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="Voluntarios que van">
        @for (person of $responders(); track person.firefighterId) {
        <button
          app-button
          type="button"
          role="radio"
          class="justify-between!"
          [variant]="$picked() === person.firefighterId ? 'primary' : 'tonal'"
          [attr.aria-checked]="$picked() === person.firefighterId"
          (click)="$picked.set(person.firefighterId)">
          <span>{{ person.name }}</span>
          <span class="font-normal">{{ person.detail }}</span>
        </button>
        }
      </div>
      } @else {
      <p class="text-body text-muted-foreground">Todavía nadie respondió «voy» desde el celular.</p>
      } @if ($canSearch()) {
      <app-field label="Buscar a otro voluntario" for="commander-search" hint="Por nombre.">
        <input
          app-input
          id="commander-search"
          autocomplete="off"
          [value]="$query()"
          (input)="$query.set($any($event.target).value)" />
      </app-field>
      @if (searchResource.value(); as found) {
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="Resultados de la búsqueda">
        @for (person of found; track person.firefighterId) {
        <button
          app-button
          type="button"
          role="radio"
          class="justify-between!"
          [variant]="$picked() === person.firefighterId ? 'primary' : 'tonal'"
          [attr.aria-checked]="$picked() === person.firefighterId"
          (click)="$picked.set(person.firefighterId)">
          <span>{{ person.name }}</span>
          <span class="font-normal">{{ person.detail }}</span>
        </button>
        } @empty { @if ($query().trim().length >= 2) {
        <p class="text-body text-muted-foreground">Nadie con ese nombre.</p>
        } }
      </div>
      } } @if ($error()) {
      <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button
          app-button
          type="button"
          [loading]="$saving()"
          [disabled]="!$picked()"
          (click)="$assigned.emit($picked()!)">
          Asignar el mando
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CommanderSheetComponent {
  readonly #api = inject(DispatchBoardApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incident = input.required<IncidentDetail>({ alias: 'incident' });
  /** Con `personnel:see` se puede buscar a cualquier voluntario. */
  readonly $canSearch = input(false, { alias: 'canSearch' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $assigned = output<string>({ alias: 'assigned' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly $picked = signal<string | null>(null);
  protected readonly $query = signal('');

  /** Los que van (al cuartel o directo), sin repetir y sin el que ya está a cargo. */
  protected readonly $responders = computed<Candidate[]>(() => {
    const incident = this.$incident();
    const current = incident.commander?.firefighterId;
    const seen = new Set<string>();
    const going: Candidate[] = [];
    for (const company of incident.responders) {
      for (const person of company.people) {
        if (person.response !== 'GOING_TO_STATION' && person.response !== 'GOING_TO_SCENE') continue;
        if (seen.has(person.firefighterId) || person.firefighterId === current) continue;
        seen.add(person.firefighterId);
        going.push({
          firefighterId: person.firefighterId,
          name: person.name,
          detail: `${company.companyNumber}ª Cía · ${person.response === 'GOING_TO_SCENE' ? 'directo' : 'al cuartel'}`,
        });
      }
    }
    return going;
  });

  protected readonly searchResource = rxResource({
    params: () => (this.$canSearch() && this.$query().trim().length >= 2 ? this.$query().trim() : undefined),
    stream: ({ params }) =>
      // Espera a que deje de escribir; solo nombre y calidad (nada sensible).
      timer(300).pipe(
        switchMap(() => this.#api.searchFirefighters(params)),
        catchError(() => of([])),
        map((list) =>
          list.map(
            (person): Candidate => ({
              firefighterId: person.id,
              name: `${person.name} ${person.fatherLastName}`,
              detail: person.membershipType === 'ACTIVE' ? 'activo' : 'honorario',
            }),
          ),
        ),
      ),
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$picked.set(null);
      this.$query.set('');
    });
  }
}
