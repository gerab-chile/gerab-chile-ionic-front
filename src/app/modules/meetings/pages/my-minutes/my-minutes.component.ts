import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Minutes, MinutesApi, MinutesDocumentComponent, minutesErrorText } from 'src/app/shared/minutes';
import { ButtonComponent, IconComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/** «Ver acta» del voluntario (contrato 46): el acta aprobada de una sesión a la que fue citado, de solo lectura. */
@Component({
  selector: 'app-my-minutes',
  imports: [ButtonComponent, IconComponent, ListSkeletonComponent, MinutesDocumentComponent, NoticeComponent, RouterLink],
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
    @if ($minutes(); as minutes) {
      <app-minutes-document [minutes]="minutes" />
      @if (minutes.signedFile) {
        <button app-button type="button" variant="tonal" class="self-start" (click)="openFile(minutes)">
          <app-icon name="paperclip" [size]="20" />
          Ver acta firmada
        </button>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="4" label="Cargando el acta…" />
    }
  `,
})
export class MyMinutesComponent {
  readonly #api = inject(MinutesApi);
  readonly #toast = inject(ToastService);

  readonly $id = input.required<string>({ alias: 'id' });
  protected readonly $minutes = signal<Minutes | null>(null);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) =>
          this.#api.mine(id).pipe(
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(status === 404 ? 'Esa acta todavía no se aprueba o no fuiste citado a esa sesión.' : minutesErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((minutes) => this.$minutes.set(minutes));
  }

  protected async openFile(minutes: Minutes) {
    const url = await this.#api.fileUrl(minutes).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el acta firmada.', 'error');
  }
}
