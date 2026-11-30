import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, EMPTY, finalize, firstValueFrom, forkJoin, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { Meeting, MeetingAnswer, MeetingAnswers, MeetingCardComponent, meetingErrorText, MeetingsApi, Notice } from 'src/app/shared/meetings';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent } from "src/ui";

/**
 * Pestaña «Citaciones» del celular (T-072 · contrato 45, mockup `app.html`): las próximas citaciones con «Voy» y «No
 * puedo» en un toque, las de los últimos 30 días y los comunicados con leído y no leído. Sin sala en vivo: se pide al
 * abrir, al deslizar y después de cada acción.
 */
@Component({
  selector: 'app-my-meetings',
  imports: [ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, ListSkeletonComponent, MeetingCardComponent, NoteSheetComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2' },
  template: `
    <h1 app-heading class="col-span-full">Citaciones</h1>

    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }

    @if ($upcoming(); as upcoming) {
      <app-section-label class="col-span-full">Próximas</app-section-label>
      @for (meeting of upcoming; track meeting.id) {
        <app-meeting-card openable [meeting]="meeting" [busy]="$busy() === meeting.id ? 'GOING' : null" (answer)="answer(meeting, $event)" (open)="open(meeting)" />
      } @empty {
        <app-empty-state class="col-span-full" icon="calendar-days" title="Sin citaciones próximas" description="Cuando te citen, te llega un aviso y aparece aquí." />
      }

      @if ($past().length) {
        <app-section-label class="col-span-full mt-2">Últimos 30 días</app-section-label>
        @for (meeting of $past(); track meeting.id) {
          <app-meeting-card openable [meeting]="meeting" (open)="open(meeting)" />
        }
      }
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="3" label="Cargando tus citaciones…" />
    }

    @if ($notices(); as notices) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col border px-4 py-2" aria-labelledby="my-notices">
        <app-section-label id="my-notices" class="py-2">Comunicados</app-section-label>
        @for (notice of notices; track notice.id) {
          <button type="button" class="border-border min-h-touch flex items-center gap-3 border-t py-2.5 text-left" (click)="openNotice(notice)">
            <app-icon [name]="notice.readAt ? 'mail' : 'megaphone'" [size]="20" [class]="notice.readAt ? 'text-muted-foreground' : 'text-accent'" />
            <span class="flex min-w-0 grow flex-col">
              <span class="text-body" [class.font-bold]="!notice.readAt">{{ notice.title }}</span>
              <span class="text-caption text-muted-foreground">{{ day(notice.sentAt) }}{{ notice.sentBy.name ? ' · ' + notice.sentBy.name : '' }}{{ notice.attachment ? ' · con adjunto' : '' }}</span>
            </span>
            @if (!notice.readAt) {
              <app-chip variant="info">Nuevo</app-chip>
            }
            <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
          </button>
        } @empty {
          <span class="text-body text-muted-foreground border-border border-t py-3">Sin comunicados.</span>
        }
      </section>
    }

    <app-note-sheet [request]="$reasonRequest()" [busy]="!!$busy()" (send)="notGoing($event)" (dismiss)="$notGoing.set(null)" />
  `,
})
export class MyMeetingsComponent {
  readonly #api = inject(MeetingsApi);
  readonly #answers = inject(MeetingAnswers);
  readonly #router = inject(Router);

  protected readonly $meetings = signal<readonly Meeting[] | null>(null);
  protected readonly $notices = signal<readonly Notice[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $notGoing = signal<Meeting | null>(null);
  protected readonly $upcoming = computed(() => {
    const meetings = this.$meetings();
    if (!meetings) return null;
    const now = Date.now();
    return meetings.filter((m) => new Date(m.endsAt ?? m.startsAt).getTime() >= now - 3 * 3600_000 && m.status !== 'HELD').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  });
  protected readonly $past = computed(() => {
    const upcoming = new Set(this.$upcoming()?.map((m) => m.id));
    return (this.$meetings() ?? []).filter((m) => !upcoming.has(m.id)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  });
  protected readonly $reasonRequest = computed<NoteSheetRequest | null>(() => {
    const meeting = this.$notGoing();
    return meeting ? { title: 'No puedo ir', description: meeting.title, label: 'Motivo (opcional)', hint: 'Por ejemplo: turno en el trabajo.', confirm: 'Avisar que no puedo' } : null;
  });

  constructor() {
    this.#load().subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(), { defaultValue: null }));
  }

  protected answer(meeting: Meeting, response: MeetingAnswer) {
    if (response === 'NOT_GOING') return this.$notGoing.set(meeting);
    this.#send(meeting, 'GOING', null);
  }

  protected notGoing(reason: string | null) {
    const meeting = this.$notGoing();
    if (meeting) this.#send(meeting, 'NOT_GOING', reason, () => this.$notGoing.set(null));
  }

  protected open(meeting: Meeting) {
    void this.#router.navigate(['/meetings', meeting.id]);
  }

  protected openNotice(notice: Notice) {
    void this.#router.navigate(['/notices', notice.id]);
  }

  protected day(iso: string) {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  }

  #send(meeting: Meeting, response: MeetingAnswer, reason: string | null, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(meeting.id);
    this.#answers
      .answer(meeting, response, reason)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe((ok) => {
        if (ok) done?.();
        this.#load().subscribe();
      });
  }

  #load() {
    return forkJoin([this.#api.mine(), this.#api.myNotices()]).pipe(
      tap(([mine, notices]) => {
        this.$error.set(null);
        this.$meetings.set(mine.items);
        this.$notices.set([...notices].sort((a, b) => b.sentAt.localeCompare(a.sentAt)));
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(meetingErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }
}
