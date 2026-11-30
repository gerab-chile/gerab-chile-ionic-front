import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, Injectable, input, output } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, IconComponent, ToastService } from 'src/ui';
import { answerTag, clockOf, dateBlock, DRESS_LABEL, KIND_LABEL, Meeting, MeetingAnswer, meetingErrorText } from './meetings';
import { MeetingsApi } from './meetings.api';

/** Responder una citación con su aviso: `true` si salió. La usan el inicio, la pestaña «Citaciones» y el push. */
@Injectable({ providedIn: 'root' })
export class MeetingAnswers {
  readonly #api = inject(MeetingsApi);
  readonly #toast = inject(ToastService);

  answer(meeting: Pick<Meeting, 'id' | 'title'>, response: MeetingAnswer, reason?: string | null, occurredAt?: string): Observable<boolean> {
    return this.#api.respond(meeting.id, response, reason, occurredAt).pipe(
      map(() => {
        this.#toast.show(response === 'GOING' ? `Confirmaste: vas a «${meeting.title}».` : `Avisaste que no puedes ir a «${meeting.title}».`, 'success');
        this.#api.refreshPending();
        return true;
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.#toast.show(meetingErrorText(code, status, details), 'error');
        return of(false);
      }),
    );
  }
}

/**
 * Una citación para el voluntario (mockup `app.html`): la fecha en bloque, el título, la hora, el lugar y quién cita,
 * mi respuesta con texto e ícono, y «Voy» / «No puedo» si pide confirmación y no ha empezado.
 */
@Component({
  selector: 'app-meeting-card',
  imports: [ButtonComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4' },
  template: `
    @let meeting = $meeting();
    <div class="flex items-center gap-3">
      <span class="bg-background border-border flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-lg border" aria-hidden="true">
        <span class="text-micro text-accent font-bold">{{ $block().weekday }}</span>
        <span class="font-display text-card-title leading-none font-bold">{{ $block().day }}</span>
      </span>
      <div class="flex min-w-0 grow flex-col gap-0.5">
        <b class="text-body">{{ meeting.title }}</b>
        <span class="text-caption text-muted-foreground">{{ $line() }}</span>
      </div>
      @if ($openable()) {
        <button type="button" class="size-touch text-muted-foreground active:bg-muted -mr-2 flex shrink-0 items-center justify-center rounded-full" [attr.aria-label]="'Ver ' + meeting.title" (click)="open.emit()">
          <app-icon name="chevron-right" [size]="20" />
        </button>
      }
    </div>
    @if (meeting.status === 'CANCELLED') {
      <app-chip class="self-start"><app-icon name="ban" [size]="14" />Anulada{{ meeting.cancelReason ? ': ' + meeting.cancelReason : '' }}</app-chip>
    } @else if (meeting.asksConfirmation) {
      <div class="flex flex-wrap items-center gap-2">
        @if (meeting.me?.response || $canAnswer()) {
          <app-chip [variant]="$answer().tone"><app-icon [name]="$answer().icon" [size]="14" />{{ $answer().label }}</app-chip>
        }
        @if (meeting.me?.reason) {
          <span class="text-caption text-muted-foreground">{{ meeting.me!.reason }}</span>
        }
        @if ($canAnswer()) {
          <span class="grow"></span>
          @if (meeting.me?.response !== 'GOING') {
            <button app-button type="button" variant="success" [loading]="$busy() === 'GOING'" (click)="answer.emit('GOING')">
              <app-icon name="check" [size]="20" />
              Voy
            </button>
          }
          @if (meeting.me?.response !== 'NOT_GOING') {
            <button app-button type="button" variant="outline" (click)="answer.emit('NOT_GOING')">No puedo</button>
          }
        }
      </div>
    }
  `,
})
export class MeetingCardComponent {
  readonly $meeting = input.required<Meeting>({ alias: 'meeting' });
  readonly $busy = input<MeetingAnswer | null>(null, { alias: 'busy' });
  /** Sin quién cita ni tenida (el inicio). */
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  /** Con la flecha para abrir el detalle. */
  readonly $openable = input(false, { alias: 'openable', transform: booleanAttribute });
  readonly answer = output<MeetingAnswer>();
  readonly open = output<void>();

  protected readonly $block = computed(() => dateBlock(this.$meeting().startsAt));
  protected readonly $answer = computed(() => answerTag(this.$meeting().me?.response));
  protected readonly $canAnswer = computed(() => {
    const meeting = this.$meeting();
    return meeting.status === 'SENT' && new Date(meeting.startsAt).getTime() > Date.now();
  });
  protected readonly $line = computed(() => {
    const meeting = this.$meeting();
    const parts = [clockOf(meeting.startsAt) + (meeting.endsAt ? ' a ' + clockOf(meeting.endsAt) : ''), meeting.place];
    if (!this.$compact()) parts.push(meeting.dress ? DRESS_LABEL[meeting.dress] : null, KIND_LABEL[meeting.kind]);
    if (meeting.convokedBy.name) parts.push(`citación de ${meeting.convokedBy.name}`);
    return parts.filter(Boolean).join(' · ');
  });
}
