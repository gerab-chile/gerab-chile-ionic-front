import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { Meeting, MeetingAnswer, MeetingAnswers, MeetingCardComponent, MeetingsApi } from 'src/app/shared/meetings';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';

/**
 * La próxima citación en el inicio (contrato 45, mockup `app.html`: «JUE 23 · Reunión ordinaria de compañía · 20:00 ·
 * Sala de sesiones · citación del director»), con «Voy» y «No puedo» en un toque. Sin citaciones, no aparece.
 */
@Component({
  selector: 'app-home-meeting',
  imports: [MeetingCardComponent, NoteSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($next(); as meeting) {
      <app-meeting-card compact openable [meeting]="meeting" [busy]="$busy() ? 'GOING' : null" (answer)="answer(meeting, $event)" (open)="open(meeting)" />
    }
    <app-note-sheet [request]="$reasonRequest()" [busy]="$busy()" (send)="notGoing($event)" (dismiss)="$asking.set(null)" />
  `,
})
export class HomeMeetingComponent {
  readonly #api = inject(MeetingsApi);
  readonly #answers = inject(MeetingAnswers);
  readonly #router = inject(Router);

  readonly #meetings = signal<readonly Meeting[]>([]);
  /** La próxima que no se ha anulado ni terminado. */
  protected readonly $next = computed(() => {
    const now = Date.now();
    return [...this.#meetings()].filter((m) => m.status === 'SENT' && new Date(m.endsAt ?? m.startsAt).getTime() > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null;
  });
  protected readonly $busy = signal(false);
  protected readonly $asking = signal<Meeting | null>(null);
  protected readonly $reasonRequest = computed<NoteSheetRequest | null>(() => {
    const meeting = this.$asking();
    return meeting ? { title: 'No puedo ir', description: meeting.title, label: 'Motivo (opcional)', hint: 'Por ejemplo: turno en el trabajo.', confirm: 'Avisar que no puedo' } : null;
  });

  constructor() {
    this.reload();
  }

  /** Al abrir y al deslizar hacia abajo. */
  reload() {
    this.#api.mine().subscribe({ next: (mine) => this.#meetings.set(mine.items), error: () => this.#meetings.set([]) });
  }

  protected answer(meeting: Meeting, response: MeetingAnswer) {
    if (response === 'NOT_GOING') return this.$asking.set(meeting);
    this.#send(meeting, 'GOING', null);
  }

  protected notGoing(reason: string | null) {
    const meeting = this.$asking();
    if (meeting) this.#send(meeting, 'NOT_GOING', reason);
  }

  protected open(meeting: Meeting) {
    void this.#router.navigate(['/meetings', meeting.id]);
  }

  #send(meeting: Meeting, response: MeetingAnswer, reason: string | null) {
    if (this.$busy()) return;
    this.$busy.set(true);
    this.#answers
      .answer(meeting, response, reason)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe((ok) => {
        if (ok) this.$asking.set(null);
        this.reload();
      });
  }
}
