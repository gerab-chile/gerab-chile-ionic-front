import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { debounceTime, distinctUntilChanged, finalize, of, Subject, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { readApiError } from 'src/app/core/utils';
import { AttendanceApi } from 'src/app/modules/attendance/data-access';
import { CHECK_IN_WARNING_LABELS, SearchesApi, searchErrorText } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SegmentedComponent, ToastService } from 'src/ui';

type Kind = 'FIREFIGHTER' | 'GUEST';
type Found = Readonly<{ id: string; name: string; detail: string }>;

/**
 * Registrar a mano una entrada en la búsqueda (contrato 24): un voluntario del cuerpo sin celular o sin GERAB, o un
 * invitado (bombero de otro cuerpo, brigadista, civil) con nombre e institución. Los invitados no entran a GERAB.
 */
@Component({
  selector: 'app-check-in-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, OptionCardComponent, RadioComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Registrar una entrada" description="Para quien no puede escanear el QR." (dismiss)="$dismiss.emit()">
      <app-segmented label="Quién entra" [options]="kinds" [(value)]="$kind" />
      @if ($kind() === 'FIREFIGHTER') {
        <app-field label="Buscar voluntario" for="check-in-search" hint="Nombre o RUT.">
          <input app-input id="check-in-search" type="search" autocomplete="off" [value]="$query()" (input)="search($any($event.target).value)" />
        </app-field>
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Voluntarios">
          @for (person of $found(); track person.id) {
            <label app-option-card [heading]="person.name" [description]="person.detail">
              <input app-radio type="radio" name="check-in-firefighter" [checked]="$firefighterId() === person.id" (change)="$firefighterId.set(person.id)" />
            </label>
          }
        </div>
      } @else {
        <app-field label="Nombre" for="guest-name">
          <input app-input id="guest-name" maxlength="160" autocomplete="off" [value]="$guestName()" (input)="$guestName.set($any($event.target).value)" />
        </app-field>
        <app-field label="Institución" for="guest-org" hint="Por ejemplo: Cuerpo de Bomberos de Lanco, Cruz Roja, vecino.">
          <input app-input id="guest-org" maxlength="120" [value]="$guestOrg()" (input)="$guestOrg.set($any($event.target).value)" />
        </app-field>
        <app-field label="Teléfono (opcional)" for="guest-phone" hint="Solo lo ve quien tiene permiso para datos sensibles.">
          <input app-input mono id="guest-phone" type="tel" inputmode="tel" maxlength="25" placeholder="+56 9 1234 5678" [value]="$guestPhone()" (input)="$guestPhone.set($any($event.target).value)" />
        </app-field>
      }
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Registrar entrada</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CheckInSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #attendance = inject(AttendanceApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly kinds = [
    { value: 'FIREFIGHTER' as Kind, label: 'Voluntario del cuerpo' },
    { value: 'GUEST' as Kind, label: 'Invitado' },
  ];
  protected readonly $kind = signal<Kind>('FIREFIGHTER');
  protected readonly $query = signal('');
  protected readonly $found = signal<readonly Found[]>([]);
  protected readonly $firefighterId = signal<string | null>(null);
  protected readonly $guestName = signal('');
  protected readonly $guestOrg = signal('');
  protected readonly $guestPhone = signal('');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  readonly #search = new Subject<string>();

  constructor() {
    this.#search
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((query) => (query.trim().length < 2 ? of([]) : this.#attendance.searchFirefighters(query.trim()))),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (firefighters) =>
          this.$found.set(
            firefighters.map((f) => ({
              id: f.id,
              name: [f.name, f.fatherLastName].filter(Boolean).join(' '),
              detail: f.rut ? `RUT ${f.rut}` : 'Voluntario del cuerpo',
            })),
          ),
        error: () => this.$found.set([]),
      });
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        this.$query.set('');
        this.$found.set([]);
        this.$firefighterId.set(null);
        this.$guestName.set('');
        this.$guestOrg.set('');
        this.$guestPhone.set('');
        this.$problem.set(null);
      });
    });
  }

  protected search(query: string) {
    this.$query.set(query);
    this.#search.next(query);
  }

  protected save() {
    const guest = this.$kind() === 'GUEST';
    if (!guest && !this.$firefighterId()) return this.$problem.set('Busca y elige al voluntario.');
    if (guest && !this.$guestName().trim()) return this.$problem.set('Escribe el nombre del invitado.');
    this.$saving.set(true);
    this.#api
      .checkIn(this.$incidentId(), {
        id: crypto.randomUUID(),
        direction: 'IN',
        occurredAt: new Date().toISOString(),
        ...(guest
          ? { guest: { name: this.$guestName().trim(), organization: this.$guestOrg().trim() || null, phone: this.$guestPhone().trim() || null } }
          : { firefighterId: this.$firefighterId()! }),
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (result) => {
          const warning = result.warnings[0];
          this.#toast.show(warning ? CHECK_IN_WARNING_LABELS[warning] : 'Entrada registrada.', warning ? 'warning' : 'success');
          this.$saved.emit();
        },
        error: (error) => {
          const { code, details, status } = readApiError(error);
          this.$problem.set(status === 400 ? 'Revisa los datos: el teléfono va como +56 9 1234 5678.' : searchErrorText(code, details));
        },
      });
  }
}
