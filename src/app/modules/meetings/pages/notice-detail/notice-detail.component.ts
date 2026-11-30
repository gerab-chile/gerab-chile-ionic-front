import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, switchMap, tap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { readApiError } from 'src/app/core/utils';
import { meetingErrorText, MeetingsApi, Notice } from 'src/app/shared/meetings';
import { ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * Un comunicado para el voluntario (contrato 45): al abrirlo se marca leído (una vez). El adjunto se abre con su URL
 * firmada vigente. Lo abren la lista, el push y el correo (`/notices/<id>`).
 */
@Component({
  selector: 'app-notice-detail',
  imports: [ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, RouterLink],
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
    @if ($notice(); as notice) {
      <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4">
        <h1 app-heading level="card-title">{{ notice.title }}</h1>
        <span class="text-caption text-muted-foreground">{{ day(notice.sentAt) }}{{ notice.sentBy.name ? ' · ' + notice.sentBy.name : '' }}</span>
        <p class="text-body whitespace-pre-line">{{ notice.body }}</p>
        @if (notice.attachment; as attachment) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$opening()" (click)="openAttachment(notice)">
            <app-icon name="paperclip" [size]="20" />
            {{ attachment.name || 'Abrir el adjunto' }}
          </button>
        }
      </article>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando el comunicado…" />
    }
  `,
})
export class NoticeDetailComponent {
  readonly #api = inject(MeetingsApi);
  readonly #router = inject(Router);
  readonly #access = inject(AccessService);
  readonly #toast = inject(ToastService);

  readonly $id = input.required<string>({ alias: 'id' });
  protected readonly $notice = signal<Notice | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $opening = signal(false);

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) =>
          this.#api.myNotices().pipe(
            tap((notices) => {
              const notice = notices.find((n) => n.id === id) ?? null;
              if (!notice && this.#access.can(PERMISSIONS.MEETINGS.MANAGE)) {
                void this.#router.navigate(['/meetings/manage'], { queryParams: { tab: 'notices', notice: id }, replaceUrl: true });
                return;
              }
              this.$notice.set(notice);
              this.$error.set(notice ? null : 'No encontramos ese comunicado entre los tuyos.');
              if (notice && !notice.readAt) this.#api.read(notice.id).subscribe({ next: () => this.#api.refreshPending(), error: () => undefined });
            }),
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(meetingErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected async openAttachment(notice: Notice) {
    this.$opening.set(true);
    const url = await this.#api.attachmentUrl(notice).catch(() => null);
    this.$opening.set(false);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el adjunto. Vuelve a intentarlo.', 'error');
  }

  protected day(iso: string) {
    return new Date(iso).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
  }
}
