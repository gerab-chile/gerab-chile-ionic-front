import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { MinutesApi, minutesErrorText } from 'src/app/shared/minutes';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  answerTag,
  clockOf,
  DRESS_LABEL,
  Invitee,
  KIND_LABEL,
  longDay,
  Meeting,
  MEETING_STATUS,
  meetingErrorText,
  MeetingsApi,
  meetingWhen,
  quorumText,
  SESSION_KINDS,
} from 'src/app/shared/meetings';
import { GuardPerson, NightGuardApi } from 'src/app/shared/night-guard';
import { NoteSheetComponent, NoteSheetRequest, printSheet, ROLL_STATUS } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintSectionComponent,
  PrintSignaturesComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintTrComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  StatComponent,
  ToastService,
  TplPrintDocumentComponent,
} from 'src/ui';

type Filter = 'all' | 'going' | 'notGoing' | 'pending';

/**
 * El seguimiento de una citación enviada (contrato 45): cuántos van, no pueden y no han respondido, el quórum de las
 * sesiones, la lista por persona, «Recordar ahora», «Editar», «Anular», «Pasar lista», «Agregar a alguien» e «Imprimir
 * citación» con la identidad del cuerpo.
 */
@Component({
  selector: 'app-meeting-tracking',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, NoteSheetComponent, NoticeComponent, PrintFieldComponent, PrintSectionComponent, PrintSignaturesComponent, PrintTableComponent, PrintTdComponent, PrintTrComponent, RouterLink, SegmentedComponent, SelectComponent, StatComponent, TplPrintDocumentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    @let meeting = $meeting();
    <div class="flex flex-wrap items-start gap-2">
      <div class="flex min-w-0 grow flex-col gap-0.5">
        <span class="font-display text-card-title font-bold">{{ meeting.title }}</span>
        <span class="text-body text-muted-foreground"><span class="font-mono">{{ when(meeting) }}</span>{{ meeting.place ? ' · ' + meeting.place : '' }} · {{ kind(meeting) }}{{ meeting.mandatory ? ' · obligatoria' : '' }}</span>
      </div>
      <app-chip [variant]="status(meeting).tone"><app-icon [name]="status(meeting).icon" [size]="14" />{{ status(meeting).label }}</app-chip>
    </div>

    @if (meeting.status === 'CANCELLED') {
      <app-notice variant="info">Anulada{{ meeting.cancelReason ? ': ' + meeting.cancelReason : '' }}. Ya no cuenta para la asistencia.</app-notice>
    }

    <div class="grid grid-cols-2 gap-2 @xl:grid-cols-4">
      <app-stat [value]="meeting.counts.invited">Citados</app-stat>
      @if (meeting.asksConfirmation) {
        <app-stat [value]="meeting.counts.going" tone="success">Van</app-stat>
        <app-stat [value]="meeting.counts.notGoing">No pueden</app-stat>
        <app-stat [value]="meeting.counts.pending" tone="warning">Sin responder</app-stat>
      } @else {
        <app-stat [value]="meeting.counts.present" tone="success">Presentes</app-stat>
      }
    </div>
    @if (quorum(meeting); as quorum) {
      <span class="text-body inline-flex items-center gap-2" [class]="meeting.quorum!.reached ? 'text-success' : 'text-warning'" role="status">
        <app-icon [name]="meeting.quorum!.reached ? 'circle-check' : 'flag'" [size]="18" />
        {{ quorum }}
      </span>
    }
    @if (meeting.counts.excludedOnLeave) {
      <span class="text-caption text-muted-foreground">{{ meeting.counts.excludedOnLeave }} quedaron fuera por licencia.</span>
    }

    @if (meeting.status !== 'CANCELLED') {
      <div class="flex flex-wrap gap-2">
        <a app-button [variant]="meeting.status === 'HELD' ? 'tonal' : 'primary'" [routerLink]="['/meetings/manage', meeting.id, 'roll']">
          <app-icon name="list-checks" [size]="20" />
          {{ meeting.status === 'HELD' ? 'Ver la lista' : 'Pasar lista' }}
        </a>
        @if (meeting.status === 'SENT') {
          @if (meeting.asksConfirmation && meeting.counts.pending) {
            <button app-button type="button" variant="tonal" [loading]="$busy() === 'remind'" (click)="remind()">
              <app-icon name="bell" [size]="20" />
              Recordar ahora
            </button>
          }
          <button app-button type="button" variant="tonal" (click)="edit.emit()">
            <app-icon name="pencil" [size]="20" />
            Editar
          </button>
          <button app-button type="button" variant="tonal" (click)="openAdd()">
            <app-icon name="user-plus" [size]="20" />
            Agregar a alguien
          </button>
        }
        @if (isSession(meeting)) {
          @if (meeting.minutesId) {
            <a app-button variant="tonal" [routerLink]="['/meetings/manage/minutes', meeting.minutesId]">
              <app-icon name="file-text" [size]="20" />
              Ver acta
            </a>
          } @else {
            <button app-button type="button" variant="tonal" [loading]="$busy() === 'minutes'" (click)="draftMinutes()">
              <app-icon name="file-text" [size]="20" />
              Redactar acta
            </button>
          }
        }
        <button app-button type="button" variant="tonal" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir citación
        </button>
        @if (meeting.status === 'SENT') {
          <button app-button type="button" variant="text" (click)="$cancelling.set(true)">Anular</button>
        }
      </div>
    }

    <app-segmented class="w-full @2xl:w-xl" label="Filtrar citados" [options]="filters" [(value)]="$filter" />
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border px-4 py-1" aria-label="Citados">
      @for (invitee of $shown(); track invitee.firefighterId) {
        <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2.5 last:border-b-0">
          <div class="flex min-w-0 grow basis-48 flex-col">
            <b class="text-body">{{ invitee.name }}</b>
            <span class="text-caption text-muted-foreground">
              {{ invitee.position }} · {{ invitee.companyNumber }}ª
              @if (invitee.registryNumber) {
                · <span class="font-mono">{{ invitee.registryNumber }}</span>
              }
              {{ invitee.addedManually ? ' · agregado a mano' : '' }}{{ invitee.reason ? ' · «' + invitee.reason + '»' : '' }}
            </span>
          </div>
          @if (invitee.attendance) {
            <app-chip [variant]="roll(invitee).tone"><app-icon [name]="roll(invitee).icon" [size]="14" />{{ roll(invitee).label }}</app-chip>
          } @else if (meeting.asksConfirmation) {
            <app-chip [variant]="answer(invitee).tone"><app-icon [name]="answer(invitee).icon" [size]="14" />{{ answer(invitee).label }}</app-chip>
          }
        </div>
      } @empty {
        <span class="text-body text-muted-foreground py-3">{{ $invitees() ? 'Nadie en este filtro.' : 'Cargando los citados…' }}</span>
      }
    </section>

    <app-note-sheet [request]="$cancelRequest()" [busy]="$busy() === 'cancel'" (send)="cancel($event)" (dismiss)="$cancelling.set(false)" />

    <app-form-sheet [open]="$adding()" title="Agregar a alguien" description="Le llega la invitación como al resto." (dismiss)="$adding.set(false)">
      <form id="meeting-add-form" class="flex flex-col gap-4" (submit)="$event.preventDefault(); add()">
        <app-field label="Voluntario" for="meeting-add-person">
          <select app-select id="meeting-add-person" [value]="$personId()" (change)="$personId.set($any($event.target).value)">
            <option value="">Elegir voluntario…</option>
            @for (person of $candidates(); track person.id) {
              <option [value]="person.id">{{ person.name }}</option>
            }
          </select>
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$adding.set(false)">Volver</button>
        <button app-button type="submit" form="meeting-add-form" [disabled]="!$personId()" [loading]="$busy() === 'add'">Agregar</button>
      </ng-container>
    </app-form-sheet>

    <!-- Hoja para imprimir: no se ve en pantalla; print() la copia a un iframe. -->
    <div #sheet class="hidden">
      <app-tpl-print-document
        [tenantName]="$tenantName()"
        [crestUrl]="$crestUrl()"
        [unit]="$unit()"
        docType="Citación"
        [codeMono]="false"
        [code]="kind(meeting)"
        [title]="meeting.title"
        [subtitle]="meeting.mandatory ? 'Asistencia obligatoria · cuenta para la hoja de servicios' : null">
        <div printMeta class="grid grid-cols-2 gap-2">
          <app-print-field label="Fecha">{{ longDate(meeting) }}</app-print-field>
          <app-print-field label="Hora" mono>{{ hours(meeting) }}</app-print-field>
          <app-print-field label="Lugar">{{ meeting.place || '—' }}</app-print-field>
          <app-print-field label="Tenida">{{ dress(meeting) || '—' }}</app-print-field>
        </div>
        @if (meeting.agenda.length) {
          <app-print-section label="Tabla">
            <table app-print-table>
              <tbody>
                @for (point of meeting.agenda; track $index) {
                  <tr app-print-tr>
                    <td app-print-td class="text-qr-accent w-8 font-mono font-bold">{{ $index + 1 }}</td>
                    <td app-print-td>{{ point }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </app-print-section>
        }
        @if (meeting.asksConfirmation) {
          <p class="text-print-muted">Confirma tu asistencia en la app, en «Citaciones», con «Voy» o «No puedo».</p>
        }
        <app-print-signatures [signers]="[{ name: meeting.convokedBy.name ?? '', role: 'Cita' }]" />
      </app-tpl-print-document>
    </div>
  `,
})
export class MeetingTrackingComponent {
  readonly #api = inject(MeetingsApi);
  readonly #people = inject(NightGuardApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #minutes = inject(MinutesApi);
  readonly #router = inject(Router);

  readonly $meeting = input.required<Meeting>({ alias: 'meeting' });
  /** Sube con cada aviso en vivo: vuelve a pedir los citados. */
  readonly $refresh = input(0, { alias: 'refresh' });
  readonly edit = output<void>();
  readonly changed = output<void>();

  protected readonly filters: SegmentedOption<Filter>[] = [
    { value: 'all', label: 'Todos' },
    { value: 'going', label: 'Van' },
    { value: 'notGoing', label: 'No pueden' },
    { value: 'pending', label: 'Sin responder' },
  ];
  protected readonly $filter = signal<Filter>('all');
  protected readonly $invitees = signal<readonly Invitee[] | null>(null);
  protected readonly $shown = computed(() => {
    const filter = this.$filter();
    const list = this.$invitees() ?? [];
    if (filter === 'going') return list.filter((i) => i.response === 'GOING');
    if (filter === 'notGoing') return list.filter((i) => i.response === 'NOT_GOING');
    if (filter === 'pending') return list.filter((i) => !i.response);
    return list;
  });
  protected readonly $busy = signal<string | null>(null);
  protected readonly $cancelling = signal(false);
  protected readonly $cancelRequest = computed<NoteSheetRequest | null>(() =>
    this.$cancelling() ? { title: 'Anular la citación', description: `${this.$meeting().title}. Les avisamos a todos con el motivo.`, label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' } : null,
  );
  protected readonly $adding = signal(false);
  protected readonly $personId = signal('');
  readonly #everyone = signal<readonly GuardPerson[]>([]);
  protected readonly $candidates = computed(() => {
    const invited = new Set(this.$invitees()?.map((i) => i.firefighterId));
    return this.#everyone().filter((p) => !invited.has(p.id));
  });
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  constructor() {
    combineLatest([toObservable(this.$meeting), toObservable(this.$refresh)])
      .pipe(
        switchMap(([meeting]) => this.#api.invitees(meeting.id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((invitees) => this.$invitees.set([...invitees].sort((a, b) => a.companyNumber - b.companyNumber || a.name.localeCompare(b.name))));
  }

  protected remind() {
    this.#run('remind', this.#api.remind(this.$meeting().id), `Recordamos a ${this.$meeting().counts.pending} que no han respondido.`);
  }

  protected cancel(reason: string | null) {
    if (reason) this.#run('cancel', this.#api.cancel(this.$meeting().id, reason), 'Anulaste la citación. Les avisamos a todos.', () => this.$cancelling.set(false));
  }

  protected openAdd() {
    this.$personId.set('');
    this.$adding.set(true);
    if (!this.#everyone().length) this.#people.people([]).subscribe({ next: (people) => this.#everyone.set(people), error: () => undefined });
  }

  protected add() {
    const person = this.#everyone().find((p) => p.id === this.$personId());
    if (person) this.#run('add', this.#api.addInvitees(this.$meeting().id, [person.id]), `Agregaste a ${person.name}. Le llega la invitación.`, () => this.$adding.set(false));
  }

  protected draftMinutes() {
    if (this.$busy()) return;
    this.$busy.set('minutes');
    this.#minutes
      .create(this.$meeting().id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (minutes) => void this.#router.navigate(['/meetings/manage/minutes', minutes.id]),
        error: (error) => {
          const { code, status, details } = readApiError(error);
          if (code === 'MINUTES_EXISTS' && details['minutesId']) return void this.#router.navigate(['/meetings/manage/minutes', details['minutesId']]);
          this.#toast.show(minutesErrorText(code, status, details), 'error');
        },
      });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Citación · ${this.$meeting().title}`, { footer: true });
  }

  #run(key: string, request: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.changed.emit();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.#toast.show(meetingErrorText(code, status, details), 'error');
      },
    });
  }

  protected when = meetingWhen;
  protected longDate = (meeting: Meeting) => longDay(meeting.startsAt).replace(/^./, (c) => c.toUpperCase());
  protected hours = (meeting: Meeting) => `${clockOf(meeting.startsAt)}${meeting.endsAt ? ' a ' + clockOf(meeting.endsAt) : ''}`;
  /** «1ª Compañía», el directorio o todo el cuerpo, bajo el nombre del cuerpo. */
  protected $unit = computed(() => {
    const audience = this.$meeting().audience;
    if (audience.scope === 'DIRECTORY') return 'Directorio';
    if (audience.scope === 'ALL') return 'Todo el cuerpo';
    return this.#companyLabel();
  });
  readonly #companyLabel = computed(() => {
    const numbers = (this.$invitees() ?? []).map((i) => i.companyNumber);
    const unique = [...new Set(numbers)].sort((a, b) => a - b);
    return unique.length ? unique.map((n) => `${n}ª`).join(', ') + ' Compañía' : null;
  });
  protected kind = (meeting: Meeting) => KIND_LABEL[meeting.kind];
  protected dress = (meeting: Meeting) => (meeting.dress ? DRESS_LABEL[meeting.dress] : '');
  protected status = (meeting: Meeting) => MEETING_STATUS[meeting.status];
  protected quorum = quorumText;
  protected isSession = (meeting: Meeting) => SESSION_KINDS.has(meeting.kind);
  protected answer = (invitee: Invitee) => answerTag(invitee.response);
  protected roll = (invitee: Invitee) => ROLL_STATUS[invitee.attendance!];
}
