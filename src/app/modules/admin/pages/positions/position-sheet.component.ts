import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { MinutesApi, MinutesSummary } from 'src/app/shared/minutes';
import { GuardPerson, NightGuardApi } from 'src/app/shared/night-guard';
import { Appointment, Occupant, periodText, PositionDetail, positionErrorText, PositionsApi } from 'src/app/shared/positions';
import { isoDay } from 'src/app/shared/service-record';
import { ButtonComponent, ConfirmService, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

export type PositionSheetMode = 'appoint' | 'replace' | 'acting' | 'end';
/** Qué se hace: nombrar (o cambiar) al titular, nombrar un subrogante o terminar antes una ocupación. */
export type PositionSheetTarget = Readonly<{
  mode: PositionSheetMode;
  code: string;
  positionName: string;
  companyId: string | null;
  companyNumber: number | null;
  /** Quien deja el cargo («Cambiar») o la ocupación que termina. */
  occupant: Occupant | null;
}>;

/**
 * «Nombrar», «Cambiar», «Subrogante» y «Terminar antes» de un cargo (contrato 47): el voluntario de la compañía (o de
 * todo el cuerpo si el cargo es de cuerpo), desde y hasta, el motivo de una subrogancia y el acta aprobada que lo
 * respalda (contrato 46). El buscador queda listo al abrir; Enter guarda.
 */
@Component({
  selector: 'app-position-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$title()" [description]="$description()" (dismiss)="dismiss.emit()">
      <form id="position-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if ($target()?.mode !== 'end') {
          <app-field label="Buscar voluntario" for="position-search">
            <input app-input id="position-search" autocomplete="off" enterkeyhint="next" placeholder="Nombre" [value]="$search()" (input)="$search.set($any($event.target).value)" />
          </app-field>
          <app-field label="Voluntario" for="position-person" [error]="$personError()">
            <select app-select id="position-person" [value]="$personId()" (change)="$personId.set($any($event.target).value)">
              <option value="">Elegir voluntario…</option>
              @for (person of $filtered(); track person.id) {
                <option [value]="person.id">{{ person.name }}</option>
              }
            </select>
          </app-field>
        }
        <div class="grid grid-cols-2 gap-3">
          @if ($target()?.mode !== 'end') {
            <app-field label="Desde" for="position-from">
              <input app-input id="position-from" type="date" [value]="$from()" (input)="$from.set($any($event.target).value)" />
            </app-field>
          }
          <app-field [label]="$target()?.mode === 'end' ? 'Último día' : $target()?.mode === 'acting' ? 'Hasta' : 'Hasta (opcional)'" for="position-to" [error]="$toError()">
            <input app-input id="position-to" type="date" [min]="$target()?.mode === 'end' ? '' : $from()" [value]="$to()" [invalid]="!!$toError()" (input)="$to.set($any($event.target).value)" />
          </app-field>
        </div>
        @if ($target()?.mode === 'acting') {
          <app-field label="Motivo (opcional)" for="position-reason" hint="Por ejemplo: licencia del titular.">
            <input app-input id="position-reason" autocomplete="off" maxlength="120" enterkeyhint="done" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
          </app-field>
        }
        @if ($target()?.mode === 'end') {
          <app-field label="Nota (opcional)" for="position-note">
            <input app-input id="position-note" autocomplete="off" maxlength="200" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
          </app-field>
        } @else if ($minutes().length) {
          <app-field label="Acta que lo respalda (opcional)" for="position-minutes">
            <select app-select id="position-minutes" [value]="$minutesId()" (change)="$minutesId.set($any($event.target).value)">
              <option value="">Sin acta</option>
              @for (minutes of $minutes(); track minutes.id) {
                <option [value]="minutes.id">Acta N° {{ minutes.number }} · {{ minutes.year }} · {{ minutes.book.label }}</option>
              }
            </select>
          </app-field>
        }
        @if ($warning(); as warning) {
          <app-notice variant="warning" icon="circle-alert">{{ warning }}</app-notice>
        }
        @if ($error(); as error) {
          <app-notice variant="warning" icon="circle-alert">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="position-form" [variant]="$target()?.mode === 'end' ? 'destructive' : 'primary'" [loading]="$saving()">{{ $confirm() }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class PositionSheetComponent {
  readonly #api = inject(PositionsApi);
  readonly #people = inject(NightGuardApi);
  readonly #minutesApi = inject(MinutesApi);
  readonly #toast = inject(ToastService);
  readonly #confirmService = inject(ConfirmService);

  readonly $target = input<PositionSheetTarget | null>(null, { alias: 'target' });
  readonly saved = output<PositionDetail>();
  readonly dismiss = output<void>();

  protected readonly $search = signal('');
  protected readonly $personId = signal('');
  protected readonly $from = signal(isoDay());
  protected readonly $to = signal('');
  protected readonly $reason = signal('');
  protected readonly $note = signal('');
  protected readonly $minutesId = signal('');
  protected readonly $personError = signal<string | null>(null);
  protected readonly $toError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $warning = signal<string | null>(null);
  protected readonly $saving = signal(false);
  readonly #everyone = signal<readonly GuardPerson[]>([]);
  protected readonly $minutes = signal<readonly MinutesSummary[]>([]);
  protected readonly $filtered = computed(() => {
    const query = this.$search().trim().toLowerCase();
    return query ? this.#everyone().filter((p) => p.name.toLowerCase().includes(query)) : this.#everyone();
  });
  #peopleFor: string | null = null;

  protected readonly $title = computed(() => {
    const target = this.$target();
    if (!target) return '';
    const place = target.companyNumber ? ` · ${target.companyNumber}ª Compañía` : '';
    const verb = { appoint: 'Nombrar', replace: 'Cambiar', acting: 'Subrogante de', end: 'Terminar' }[target.mode];
    return target.mode === 'end' ? `Terminar antes${place}` : `${verb} ${target.positionName.toLowerCase()}${place}`;
  });
  protected readonly $description = computed(() => {
    const target = this.$target();
    if (!target) return null;
    if (target.mode === 'replace' && target.occupant) return `Deja el cargo ${target.occupant.name ?? ''} (${periodText(target.occupant).toLowerCase()}). Su período termina el día antes.`;
    if (target.mode === 'acting') return 'Recibe los permisos, los acuerdos y los avisos del cargo solo durante el período. Vence solo.';
    if (target.mode === 'end' && target.occupant) return `${target.occupant.name ?? ''} · ${target.positionName}${target.occupant.acting ? ' (subrogante)' : ''}. Queda en el historial.`;
    return 'Le avisamos al nombrado. Queda en el historial del cargo.';
  });
  protected readonly $confirm = computed(() => ({ appoint: 'Nombrar', replace: 'Cambiar titular', acting: 'Nombrar subrogante', end: 'Terminar' })[this.$target()?.mode ?? 'appoint']);

  constructor() {
    effect(() => {
      const target = this.$target();
      if (target) untracked(() => this.#reset(target));
    });
  }

  protected save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    if (target.mode === 'end') {
      if (!this.$to()) return this.$toError.set('Elige el último día.');
      return this.#run(this.#api.end(target.occupant!.assignmentId, this.$to(), this.$note().trim() || null), 'Terminaste la ocupación. Queda en el historial.');
    }
    this.$personError.set(this.$personId() ? null : 'Elige el voluntario.');
    this.$toError.set(target.mode === 'acting' && !this.$to() ? 'La subrogancia necesita fecha de término.' : this.$to() && this.$to() < this.$from() ? 'El término va después del inicio.' : null);
    if (this.$personError() || this.$toError()) return;
    const common = {
      firefighterId: this.$personId(),
      companyId: target.companyId,
      from: this.$from(),
      ...(this.$minutesId() ? { minutesId: this.$minutesId() } : {}),
    };
    const name = this.#everyone().find((p) => p.id === this.$personId())?.name ?? 'la persona';
    if (target.mode === 'acting') {
      this.#run(this.#api.acting(target.code, { ...common, to: this.$to(), ...(this.$reason().trim() ? { reason: this.$reason().trim() } : {}) }), `Nombraste a ${name} subrogante. Le avisamos a los dos.`);
    } else {
      this.#run(this.#api.appoint(target.code, { ...common, to: this.$to() || null, replace: target.mode === 'replace' }), `Nombraste a ${name}. Le avisamos.`);
    }
  }

  #run(request: Observable<Appointment | PositionDetail>, success: string) {
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (result) => {
        const warnings = 'warnings' in result ? result.warnings : [];
        this.#toast.show(success + (warnings.includes('OTHER_UNIQUE_POSITION') ? ' Ojo: ya tenía otro cargo; recibe la suma de los permisos.' : ''), warnings.length ? 'warning' : 'success');
        this.saved.emit('position' in result ? result.position : result);
      },
      error: async (error) => {
        const { code, status, details } = readApiError(error);
        // Ya hay titular: ofrecer cambiarlo en vez de fallar.
        if (code === 'SEAT_TAKEN' && this.$target()?.mode === 'appoint') {
          const ok = await this.#confirmService.ask({ title: 'Ese cargo ya tiene titular', message: 'El titular actual termina el día antes de la fecha de inicio. ¿Cambiarlo?', confirmText: 'Cambiar titular' });
          if (ok) {
            const target = this.$target()!;
            this.#run(this.#api.appoint(target.code, { firefighterId: this.$personId(), companyId: target.companyId, from: this.$from(), to: this.$to() || null, replace: true, ...(this.$minutesId() ? { minutesId: this.$minutesId() } : {}) }), 'Cambiaste al titular. Le avisamos.');
          }
          return;
        }
        this.$error.set(positionErrorText(code, status, details));
      },
    });
  }

  #reset(target: PositionSheetTarget) {
    this.$search.set('');
    this.$personId.set('');
    this.$from.set(isoDay());
    this.$to.set(target.mode === 'end' ? isoDay() : '');
    this.$reason.set('');
    this.$note.set('');
    this.$minutesId.set('');
    this.$personError.set(null);
    this.$toError.set(null);
    this.$error.set(null);
    this.$warning.set(target.mode === 'acting' && !target.occupant ? 'El cargo está vacante: el subrogante lo ocupa mientras se nombra un titular.' : null);
    const key = target.companyId ?? 'ALL';
    if (this.#peopleFor !== key && target.mode !== 'end') {
      this.#peopleFor = key;
      this.#everyone.set([]);
      this.#people.people(target.companyId ? [target.companyId] : []).subscribe({ next: (people) => this.#everyone.set(people), error: () => undefined });
    }
    if (!this.$minutes().length && target.mode !== 'end') this.#minutesApi.list({ status: 'APPROVED' }).subscribe({ next: (list) => this.$minutes.set([...list].sort((a, b) => b.year - a.year || b.number - a.number)), error: () => undefined });
  }
}
