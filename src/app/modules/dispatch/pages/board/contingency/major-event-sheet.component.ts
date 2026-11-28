import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, of } from 'rxjs';
import { IncidentSummaryResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { CONTINGENCY_REASONS, ContingencyApi, contingencyErrorText, ContingencyReason, MajorEvent, numberOf } from 'src/app/shared/contingency';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

/**
 * Crear o editar un evento mayor (contrato 40): nombre (listo para escribir), motivo, las emergencias que junta (de la
 * misma serie: reales o simulacros) y, si se quiere, quién lo coordina. Cada emergencia sigue con su mando y su parte.
 */
@Component({
  selector: 'app-major-event-sheet',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" [title]="$event() ? 'Evento mayor · ' + $event()!.name : 'Nuevo evento mayor'" description="Junta varias emergencias bajo un mismo resumen y, si quieres, un coordinador." (dismiss)="$dismiss.emit()">
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Nombre" for="event-name" [error]="$tried() && !$name().trim() ? 'Ponle un nombre al evento.' : null">
          <input app-input id="event-name" maxlength="120" enterkeyhint="done" autocomplete="off" placeholder="Por ejemplo: Incendio forestal sector Malalhue" [value]="$name()" (input)="$name.set($any($event.target).value)" />
        </app-field>
        @if (!$event()) {
          <app-field label="Motivo" for="event-reason">
            <select app-select id="event-reason" [value]="$reason()" (change)="$reason.set($any($event.target).value)">
              @for (reason of reasons; track reason.value) {
                <option [value]="reason.value">{{ reason.label }}</option>
              }
            </select>
          </app-field>
        }
        <fieldset class="flex flex-col gap-1">
          <legend class="text-body mb-1 font-bold">Emergencias del evento</legend>
          @for (incident of $choices(); track incident.id) {
            <app-checkbox [checked]="$picked().includes(incident.id)" (checkedChange)="toggle(incident.id, $event)">
              <span class="font-mono font-bold">{{ number(incident) }}</span> · {{ incident.type ? incident.type.code + ' ' + incident.type.name : 'Sin clave' }}{{ incident.address?.label ? ' · ' + incident.address!.label : '' }}
            </app-checkbox>
          } @empty {
            <p class="text-body text-muted-foreground">No hay emergencias activas{{ $drill() ? ' de simulacro' : '' }}.</p>
          }
          @if ($tried() && !$picked().length) {
            <p class="text-caption text-destructive" role="alert">Elige al menos una emergencia.</p>
          }
        </fieldset>
        <app-field label="Coordinador (opcional)" for="event-commander" [hint]="$commanderId() ? 'Coordina el evento; cada emergencia sigue con su mando.' : 'Busca por nombre. Sin coordinador, la central lleva el resumen.'">
          <input app-input id="event-commander" autocomplete="off" [value]="$commanderText()" (input)="typeCommander($any($event.target).value)" />
        </app-field>
        @if ($matches().length) {
          <ul class="-mt-2 flex flex-col gap-1" aria-label="Personas del cuerpo">
            @for (person of $matches(); track person.id) {
              <li><button type="button" class="hover:bg-muted min-h-touch w-full rounded-lg px-3 text-left" (click)="pickCommander(person)">{{ person.name }}</button></li>
            }
          </ul>
        }
        @if ($problem()) {
          <app-notice variant="critical">{{ $problem() }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Volver</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">{{ $event() ? 'Guardar' : 'Crear evento' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MajorEventSheetComponent {
  readonly #api = inject(ContingencyApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $event = input<MajorEvent | null>(null, { alias: 'event' });
  readonly $incidents = input<readonly IncidentSummaryResponseDto[]>([], { alias: 'incidents' });
  readonly $drill = input(false, { alias: 'drill' });
  /** Al crear desde la emergencia abierta, ya marcada. */
  readonly $preselect = input<string | null>(null, { alias: 'preselect' });
  readonly $saved = output<MajorEvent>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly reasons = CONTINGENCY_REASONS;
  protected readonly number = numberOf;
  protected readonly $name = signal('');
  protected readonly $reason = signal<ContingencyReason>('WILDFIRE');
  protected readonly $picked = signal<readonly string[]>([]);
  protected readonly $commanderText = signal('');
  protected readonly $commanderId = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $tried = signal(false);
  protected readonly $problem = signal<string | null>(null);

  /** Las de la misma serie; al editar, también las que ya están en el evento. */
  protected readonly $choices = computed(() => this.$incidents().filter((incident) => incident.isDrill === this.$drill()));

  readonly #query = toSignal(toObservable(computed(() => (this.$commanderId() ? '' : this.$commanderText().trim()))).pipe(debounceTime(250), distinctUntilChanged()), { initialValue: '' });
  readonly #people = rxResource({ params: () => this.#query(), stream: ({ params }) => (params.length >= 2 ? this.#api.people(params).pipe(catchError(() => of([]))) : of([])) });
  protected readonly $matches = computed(() => (this.$commanderId() ? [] : (this.#people.value() ?? [])));

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const event = this.$event();
      const preselect = this.$preselect();
      untracked(() => {
        this.$tried.set(false);
        this.$problem.set(null);
        this.$name.set(event?.name ?? '');
        this.$reason.set(event?.reason ?? 'WILDFIRE');
        this.$picked.set(event ? event.incidents.map((incident) => incident.incidentId) : preselect ? [preselect] : []);
        this.$commanderId.set(event?.commander?.firefighterId ?? null);
        this.$commanderText.set(event?.commander?.name ?? '');
      });
    });
  }

  protected toggle(id: string, checked: boolean) {
    this.$picked.update((ids) => (checked ? [...ids, id] : ids.filter((item) => item !== id)));
  }

  protected typeCommander(value: string) {
    this.$commanderId.set(null);
    this.$commanderText.set(value);
  }

  protected pickCommander(person: Readonly<{ id: string; name: string }>) {
    this.$commanderId.set(person.id);
    this.$commanderText.set(person.name);
  }

  protected save() {
    this.$tried.set(true);
    const name = this.$name().trim();
    if (!name || !this.$picked().length || this.$saving()) return;
    const event = this.$event();
    this.$saving.set(true);
    this.$problem.set(null);
    const request = event
      ? this.#api.updateEvent(event.id, { name, incidentIds: [...this.$picked()], commanderFirefighterId: this.$commanderId(), version: event.version })
      : this.#api.createEvent({ name, reason: this.$reason(), incidentIds: [...this.$picked()], commanderFirefighterId: this.$commanderId(), isDrill: this.$drill() });
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show(event ? 'Evento guardado.' : `Evento «${saved.name}» creado con ${saved.incidents.length} emergencias.`, 'success');
        this.$saved.emit(saved);
      },
      error: (error) => {
        const { code, status } = readApiError(error);
        this.$problem.set(contingencyErrorText(code, status));
      },
    });
  }
}
