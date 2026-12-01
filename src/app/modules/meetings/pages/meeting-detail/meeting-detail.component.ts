import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, finalize, firstValueFrom, switchMap, tap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { DRESS_LABEL, KIND_LABEL, longDay, clockOf, Meeting, MeetingAnswer, MeetingAnswers, MeetingCardComponent, meetingErrorText, MeetingsApi } from 'src/app/shared/meetings';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';

/**
 * Una citación para el voluntario (contrato 45): la tabla, la tenida, el lugar con «Cómo llegar» y «Voy» / «No puedo».
 * La abren la lista, el push y el correo (`/meetings/<id>`). Quien cita y no está citado va al seguimiento.
 */
@Component({
  selector: 'app-meeting-detail',
  imports: [ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, MeetingCardComponent, NoteSheetComponent, NoticeComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/meetings">
      <app-icon name="arrow-left" [size]="20" />
      Citaciones
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($meeting(); as meeting) {
      <h1 app-heading>{{ meeting.title }}</h1>
      <app-meeting-card [meeting]="meeting" [busy]="$busy() ? 'GOING' : null" (answer)="answer(meeting, $event)" />

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="meeting-info">
        <app-section-label id="meeting-info">Detalle</app-section-label>
        <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt class="text-muted-foreground">Tipo</dt>
          <dd>{{ kind(meeting) }}{{ meeting.mandatory ? ' · cuenta para tu asistencia' : '' }}</dd>
          <dt class="text-muted-foreground">Cuándo</dt>
          <dd>{{ when(meeting) }}</dd>
          @if (meeting.place) {
            <dt class="text-muted-foreground">Lugar</dt>
            <dd>{{ meeting.place }}</dd>
          }
          @if (meeting.dress) {
            <dt class="text-muted-foreground">Tenida</dt>
            <dd>{{ dress(meeting) }}</dd>
          }
          @if (meeting.convokedBy.name) {
            <dt class="text-muted-foreground">Cita</dt>
            <dd>{{ meeting.convokedBy.name }}</dd>
          }
        </dl>
        @if (meeting.place) {
          <a app-button variant="tonal" class="self-start" target="_blank" rel="noopener" [href]="directions(meeting)">
            <app-icon name="navigation" [size]="20" />
            Cómo llegar
          </a>
        }
      </section>

      @if (meeting.minutesId) {
        <a app-button variant="tonal" class="self-start" [routerLink]="['/meetings/minutes', meeting.minutesId]">
          <app-icon name="file-text" [size]="20" />
          Ver acta
        </a>
      }
      @if (meeting.agenda.length) {
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="meeting-agenda">
          <app-section-label id="meeting-agenda">Tabla</app-section-label>
          <ol class="text-body flex list-decimal flex-col gap-1 pl-5">
            @for (point of meeting.agenda; track $index) {
              <li>{{ point }}</li>
            }
          </ol>
        </section>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando la citación…" />
    }

    <app-note-sheet [request]="$reasonRequest()" [busy]="$busy()" (send)="notGoing($event)" (dismiss)="$asking.set(false)" />
  `,
})
export class MeetingDetailComponent {
  readonly #api = inject(MeetingsApi);
  readonly #answers = inject(MeetingAnswers);
  readonly #router = inject(Router);
  readonly #access = inject(AccessService);

  readonly $id = input.required<string>({ alias: 'id' });
  protected readonly $meeting = signal<Meeting | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $asking = signal(false);
  protected readonly $reasonRequest = computed<NoteSheetRequest | null>(() =>
    this.$asking() && this.$meeting() ? { title: 'No puedo ir', description: this.$meeting()!.title, label: 'Motivo (opcional)', hint: 'Por ejemplo: turno en el trabajo.', confirm: 'Avisar que no puedo' } : null,
  );

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$id()), { defaultValue: null }));
  }

  protected answer(meeting: Meeting, response: MeetingAnswer) {
    if (response === 'NOT_GOING') return this.$asking.set(true);
    this.#send(meeting, 'GOING', null);
  }

  protected notGoing(reason: string | null) {
    const meeting = this.$meeting();
    if (meeting) this.#send(meeting, 'NOT_GOING', reason);
  }

  #send(meeting: Meeting, response: MeetingAnswer, reason: string | null) {
    if (this.$busy()) return;
    this.$busy.set(true);
    this.#answers
      .answer(meeting, response, reason)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe((ok) => {
        if (ok) this.$asking.set(false);
        this.#load(meeting.id).subscribe();
      });
  }

  #load(id: string) {
    return this.#api.mine().pipe(
      tap((mine) => {
        const meeting = mine.items.find((m) => m.id === id) ?? null;
        if (!meeting && this.#access.can(PERMISSIONS.MEETINGS.MANAGE)) {
          void this.#router.navigate(['/meetings/manage'], { queryParams: { id }, replaceUrl: true });
          return;
        }
        this.$meeting.set(meeting);
        this.$error.set(meeting ? null : 'No encontramos esa citación entre las tuyas.');
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(meetingErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected kind = (meeting: Meeting) => KIND_LABEL[meeting.kind];
  protected dress = (meeting: Meeting) => (meeting.dress ? DRESS_LABEL[meeting.dress] : '');
  protected when = (meeting: Meeting) => `${longDay(meeting.startsAt)} · ${clockOf(meeting.startsAt)}${meeting.endsAt ? ' a ' + clockOf(meeting.endsAt) : ''}`;
  protected directions = (meeting: Meeting) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meeting.place ?? '')}`;
}
