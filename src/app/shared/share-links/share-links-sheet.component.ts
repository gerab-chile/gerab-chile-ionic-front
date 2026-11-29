import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, merge, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  QrCodeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  ToastService,
} from 'src/ui';
import {
  SHARE_AUDIENCES,
  SHARE_EXPIRES_OPTIONS,
  SHARE_NOTE_MAX,
  SHARE_STATUS_LABELS,
  SHARE_STATUS_TONE,
  ShareLink,
  shareExpiryText,
  ShareLinkExpiresRule,
  shareLinkErrorText,
  shareViewsText,
} from './share-links';
import { ShareLinksApi } from './share-links.api';

/** Respaldo sin conexión en vivo: las vistas cambian solas. */
const REFRESH_MS = 60_000;

/**
 * «Compartir con una institución» (T-067 · contrato 43): un enlace de solo lectura, sin datos personales, que vence
 * solo. Al abrir, el campo «Para quién» queda listo y Enter crea el enlace; después se copia, se comparte o se muestra
 * como QR para que lo escanee quien está en el lugar. Abajo, los enlaces de la emergencia con sus vistas, la nota y
 * «Revocar». La usan la central, el oficial con el mando y la tablet de mando (con el `OperationsApi` de su ruta).
 */
@Component({
  selector: 'app-share-links-sheet',
  imports: [
    ButtonComponent,
    ChipComponent,
    ChoiceChipComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    QrCodeComponent,
    SectionLabelComponent,
    SegmentedComponent,
  ],
  providers: [ShareLinksApi],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$incidentId()" title="Compartir con una institución" description="Un enlace de solo lectura, sin datos personales, que vence solo." (dismiss)="close()">
      @if ($created(); as link) {
        <div class="flex flex-col gap-3" role="status">
          <p class="text-body"><b>Enlace para {{ link.audience }}</b> · {{ expiry(link) }}</p>
          <p class="text-caption bg-muted rounded-field font-mono break-all select-all px-3 py-2">{{ link.url }}</p>
          <div class="flex flex-wrap gap-2">
            <button app-button type="button" (click)="copy(link)"><app-icon name="copy" [size]="20" />Copiar</button>
            @if (canShare) {
              <button app-button type="button" variant="tonal" (click)="share(link)"><app-icon name="share-2" [size]="20" />Compartir</button>
            }
            <button app-button type="button" variant="tonal" [attr.aria-pressed]="$qrFor() === link.id" (click)="toggleQr(link)"><app-icon name="qr-code" [size]="20" />{{ $qrFor() === link.id ? 'Ocultar código QR' : 'Mostrar código QR' }}</button>
          </div>
          @if ($qrFor() === link.id && link.url) {
            <app-qr-code class="self-center" [value]="link.url" [label]="'Código QR del enlace para ' + link.audience" [size]="240" />
          }
        </div>
      } @else {
        <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); create()">
          <app-field label="Para quién" for="share-audience" hint="Por ejemplo: Carabineros · 3ª Comisaría">
            <input
              app-input
              id="share-audience"
              maxlength="120"
              autocomplete="off"
              enterkeyhint="send"
              placeholder="Institución"
              [value]="$audience()"
              (input)="$audience.set($any($event.target).value)" />
          </app-field>
          <div class="-mt-2 flex flex-wrap gap-2" role="group" aria-label="Instituciones frecuentes">
            @for (option of audiences; track option) {
              <button app-choice-chip type="button" [selected]="$audience() === option" [attr.aria-pressed]="$audience() === option" (click)="pickAudience(option)">{{ option }}</button>
            }
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="text-body font-bold" id="share-expires-label">Vence</span>
            <app-segmented label="Cuándo vence el enlace" [options]="expiresOptions" [(value)]="$expires" />
            <span class="text-caption text-muted-foreground">{{ $expires() === 'CLOSE_PLUS_2H' ? 'Hasta 2 h después del cierre operativo; como máximo, 24 h.' : 'Desde que se crea.' }}</span>
          </div>
          <app-field label="Nota para la institución (opcional)" for="share-note" hint="Es lo único escrito a mano que verán.">
            <input
              app-input
              id="share-note"
              [attr.maxlength]="noteMax"
              autocomplete="off"
              enterkeyhint="send"
              placeholder="Por ejemplo: cortar tránsito en Av. Matta"
              [value]="$note()"
              (input)="$note.set($any($event.target).value)" />
          </app-field>
          @if ($problem()) {
            <app-notice variant="critical">{{ $problem() }}</app-notice>
          }
        </form>
      }

      @if ($links().length) {
        <section class="border-border mt-5 flex flex-col gap-2 border-t pt-4" aria-labelledby="share-links-title">
          <app-section-label id="share-links-title">Enlaces compartidos</app-section-label>
          <ul class="flex flex-col gap-3">
            @for (link of $links(); track link.id) {
              <li class="flex flex-col gap-1.5" [class.text-muted-foreground]="link.status !== 'ACTIVE'">
                <div class="flex flex-wrap items-center gap-2">
                  <b class="text-body min-w-0 grow">{{ link.audience }}</b>
                  <app-chip [variant]="tone[link.status]">{{ statusLabels[link.status] }}</app-chip>
                </div>
                <span class="text-caption">{{ expiry(link) }} · {{ views(link) }} · {{ link.createdBy.name }}</span>
                @if ($editing() === link.id) {
                  <form class="flex flex-wrap items-end gap-2" novalidate (submit)="$event.preventDefault(); saveNote(link)">
                    <app-field class="min-w-0 grow" label="Nota para la institución" [for]="'share-note-' + link.id">
                      <input app-input [id]="'share-note-' + link.id" [attr.maxlength]="noteMax" autocomplete="off" enterkeyhint="done" [value]="$noteDraft()" (input)="$noteDraft.set($any($event.target).value)" />
                    </app-field>
                    <button app-button type="submit" [loading]="$busy() === link.id">Guardar</button>
                    <button app-button type="button" variant="text" (click)="$editing.set(null)">Cancelar</button>
                  </form>
                } @else if (link.note) {
                  <span class="text-caption">Nota: {{ link.note }}</span>
                }
                @if (link.status === 'ACTIVE') {
                  <div class="flex flex-wrap gap-1">
                    <button app-button type="button" variant="text" [attr.aria-label]="'Copiar el enlace para ' + link.audience" (click)="copy(link)"><app-icon name="copy" [size]="18" />Copiar</button>
                    <button app-button type="button" variant="text" [attr.aria-pressed]="$qrFor() === link.id" [attr.aria-label]="'Código QR del enlace para ' + link.audience" (click)="toggleQr(link)"><app-icon name="qr-code" [size]="18" />QR</button>
                    @if ($editing() !== link.id) {
                      <button app-button type="button" variant="text" [attr.aria-label]="'Editar la nota del enlace para ' + link.audience" (click)="editNote(link)">Nota</button>
                    }
                    @if ($confirmRevoke() === link.id) {
                      <button app-button type="button" variant="destructive" [loading]="$busy() === link.id" (click)="revoke(link)">Sí, revocar</button>
                      <button app-button type="button" variant="text" (click)="$confirmRevoke.set(null)">No</button>
                    } @else {
                      <button app-button type="button" variant="text" [attr.aria-label]="'Revocar el enlace para ' + link.audience" (click)="$confirmRevoke.set(link.id)"><app-icon name="link-2-off" [size]="18" />Revocar</button>
                    }
                  </div>
                  @if ($qrFor() === link.id && link.url && $created()?.id !== link.id) {
                    <app-qr-code class="self-center" [value]="link.url" [label]="'Código QR del enlace para ' + link.audience" [size]="240" />
                  }
                }
              </li>
            }
          </ul>
        </section>
      }

      <ng-container sheetActions>
        @if ($created()) {
          <button app-button type="button" variant="outline" (click)="another()">Crear otro</button>
          <button app-button type="button" (click)="close()">Listo</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="close()">Volver</button>
          <button app-button type="button" [loading]="$saving()" (click)="create()"><app-icon name="link" [size]="20" />Crear enlace</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class ShareLinksSheetComponent {
  readonly #api = inject(ShareLinksApi);
  readonly #toast = inject(ToastService);

  /** La emergencia a compartir; `null` cierra la hoja. */
  readonly $incidentId = input<string | null>(null, { alias: 'incidentId' });
  /** Quien la usa pone el id en `null`. */
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly audiences = SHARE_AUDIENCES;
  protected readonly expiresOptions = SHARE_EXPIRES_OPTIONS as SegmentedOption<ShareLinkExpiresRule>[];
  protected readonly noteMax = SHARE_NOTE_MAX;
  protected readonly statusLabels = SHARE_STATUS_LABELS;
  protected readonly tone = SHARE_STATUS_TONE;
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected readonly $audience = signal('');
  protected readonly $expires = signal<ShareLinkExpiresRule>('CLOSE_PLUS_2H');
  protected readonly $note = signal('');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** El que se acaba de crear: lo único que trae el enlace listo para mandar de inmediato. */
  protected readonly $created = signal<ShareLink | null>(null);
  protected readonly $links = signal<ShareLink[]>([]);
  protected readonly $qrFor = signal<string | null>(null);
  protected readonly $editing = signal<string | null>(null);
  protected readonly $noteDraft = signal('');
  protected readonly $confirmRevoke = signal<string | null>(null);
  /** El enlace que se está guardando o revocando. */
  protected readonly $busy = signal<string | null>(null);
  /** Un id por intento: si se reintenta el mismo, el backend responde el enlace ya creado. */
  #attemptId = crypto.randomUUID();

  readonly #rooms = computed(() => {
    const id = this.$incidentId();
    return id ? [`incident:${id}`] : [];
  });

  constructor() {
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        if (!id) return;
        this.#reset();
        this.$links.set([]);
      });
    });

    // Al abrir, con cada aviso de la emergencia (crear, revocar, nota, vistas) y de respaldo.
    merge(toObservable(this.$incidentId), inject(RealtimeService).watch({ rooms: () => this.#rooms(), types: ['incident-share-link.updated'], pollMs: REFRESH_MS }))
      .pipe(
        switchMap(() => {
          const id = this.$incidentId();
          return id ? this.#api.list(id).pipe(catchError(() => EMPTY)) : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((links) => this.#merge(links));
  }

  protected expiry(link: ShareLink): string {
    return shareExpiryText(link);
  }

  protected views(link: ShareLink): string {
    return shareViewsText(link);
  }

  protected pickAudience(option: string) {
    this.$audience.set(option);
    this.$problem.set(null);
    // Queda listo para completar «· 3ª Comisaría».
    setTimeout(() => document.getElementById('share-audience')?.focus());
  }

  protected create() {
    const id = this.$incidentId();
    const audience = this.$audience().trim();
    if (!id || this.$saving()) return;
    if (!audience) {
      this.$problem.set('Escribe o elige para quién es el enlace.');
      document.getElementById('share-audience')?.focus();
      return;
    }
    const note = this.$note().trim();
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api
      .create(id, { id: this.#attemptId, audience, expires: this.$expires(), ...(note ? { note } : {}) })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (link) => {
          this.$created.set(link);
          this.#merge([link, ...this.$links().filter((l) => l.id !== link.id)]);
          this.#attemptId = crypto.randomUUID();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.$problem.set(shareLinkErrorText(code, status, details));
        },
      });
  }

  protected another() {
    this.#reset();
    setTimeout(() => document.getElementById('share-audience')?.focus());
  }

  protected async copy(link: ShareLink) {
    if (!link.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      this.#toast.show(`Enlace para ${link.audience} copiado.`, 'success');
    } catch {
      this.#toast.show('No pudimos copiar. Mantén presionado el enlace para copiarlo.', 'warning');
    }
  }

  protected async share(link: ShareLink) {
    if (!link.url) return;
    try {
      await navigator.share({ title: `Emergencia en curso · ${link.audience}`, text: 'Información oficial de solo lectura. Se actualiza sola.', url: link.url });
    } catch {
      // Cerró el menú de compartir: no es un error.
    }
  }

  protected toggleQr(link: ShareLink) {
    this.$qrFor.set(this.$qrFor() === link.id ? null : link.id);
  }

  protected editNote(link: ShareLink) {
    this.$editing.set(link.id);
    this.$noteDraft.set(link.note ?? '');
    setTimeout(() => {
      const field = document.getElementById(`share-note-${link.id}`) as HTMLInputElement | null;
      field?.focus();
      field?.select();
    });
  }

  protected saveNote(link: ShareLink) {
    const id = this.$incidentId();
    if (!id || this.$busy()) return;
    const note = this.$noteDraft().trim() || null;
    this.$busy.set(link.id);
    this.#api
      .updateNote(id, link.id, note)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.$editing.set(null);
          this.#replace(saved);
          this.#toast.show(note ? 'Nota guardada. La verán en el próximo refresco.' : 'Nota borrada.', 'success');
        },
        error: (error) => this.#fail(error),
      });
  }

  protected revoke(link: ShareLink) {
    const id = this.$incidentId();
    if (!id || this.$busy()) return;
    this.$busy.set(link.id);
    this.#api
      .revoke(id, link.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.$confirmRevoke.set(null);
          if (this.$qrFor() === link.id) this.$qrFor.set(null);
          if (this.$created()?.id === link.id) this.$created.set(null);
          this.#replace(saved);
          this.#toast.show(`Enlace para ${link.audience} revocado. Ya no muestra información.`, 'success');
        },
        error: (error) => this.#fail(error),
      });
  }

  protected close() {
    this.$dismiss.emit();
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(shareLinkErrorText(code, status, details), 'warning');
  }

  #replace(link: ShareLink) {
    this.#merge(this.$links().map((l) => (l.id === link.id ? link : l)));
  }

  /** La lista trae el `url` armado mientras el enlace está activo; el recién creado se mantiene al día con ella. */
  #merge(links: ShareLink[]) {
    this.$links.set(links);
    const created = this.$created();
    if (!created) return;
    const fresh = links.find((l) => l.id === created.id);
    if (!fresh) return;
    if (fresh.status !== 'ACTIVE') this.$created.set(null);
    else this.$created.set({ ...fresh, url: fresh.url ?? created.url });
  }

  #reset() {
    this.$audience.set('');
    this.$expires.set('CLOSE_PLUS_2H');
    this.$note.set('');
    this.$problem.set(null);
    this.$created.set(null);
    this.$qrFor.set(null);
    this.$editing.set(null);
    this.$confirmRevoke.set(null);
    this.#attemptId = crypto.randomUUID();
  }
}
