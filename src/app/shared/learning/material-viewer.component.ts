import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, PdfViewerComponent, ToastService } from 'src/ui';
import { learningErrorText, materialMeta, StudyMaterial, updatedText } from './learning';
import { LearningApi } from './learning.api';

/**
 * El material abierto a pantalla completa (contrato 49): el PDF página por página con zoom (pdf.js), la imagen, el video
 * con su reproductor, el texto o el enlace (se abre afuera). Arriba el título y la versión («v2 · Actualizado el 3 dic» y
 * su nota); abajo «Descargar» (si se permite) y «Marcar como visto». Se marca visto solo al llegar a la última página
 * del PDF, al terminar el video o al abrir una imagen, un texto o un enlace. `preview`: el editor mirando como voluntario
 * (no marca nada).
 */
@Component({
  selector: 'app-material-viewer',
  imports: [ButtonComponent, ChipComponent, IconComponent, NoticeComponent, PdfViewerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <dialog #dialog class="bg-background text-foreground m-0 h-dvh max-h-none w-full max-w-none p-0" aria-labelledby="material-title" (cancel)="$event.preventDefault(); closed.emit()">
      @if ($material(); as material) {
        <div class="flex h-full flex-col">
          <header class="border-border bg-card pt-safe flex shrink-0 items-start gap-3 border-b px-4 pb-3">
            <div class="flex min-w-0 grow flex-col gap-0.5 pt-3">
              <h2 id="material-title" class="font-display text-card-title font-bold">{{ material.title }}</h2>
              <span class="text-caption text-muted-foreground">{{ meta(material) }}{{ material.contentVersion > 1 ? ' · v' + material.contentVersion + ' · ' + updated(material.contentUpdatedAt) : '' }}</span>
              @if (material.contentVersion > 1 && material.versionNote) {
                <span class="text-caption">Cambios: {{ material.versionNote }}</span>
              }
            </div>
            <button type="button" class="size-touch active:bg-muted mt-1 -mr-2 flex shrink-0 items-center justify-center rounded-full" aria-label="Cerrar" (click)="closed.emit()">
              <app-icon name="x" [size]="22" />
            </button>
          </header>

          <div class="flex min-h-0 grow flex-col p-3">
            @if (material.kind === 'TEXT') {
              <p class="text-body-lg mx-auto w-full max-w-3xl whitespace-pre-line">{{ material.text }}</p>
            } @else if (material.kind === 'LINK') {
              <div class="mx-auto flex w-full max-w-xl flex-col gap-3 pt-6">
                <app-notice variant="info" icon="external-link">Este material está en otra página. Se abre en el navegador.</app-notice>
                <span class="text-body text-muted-foreground break-all">{{ material.url }}</span>
                <a app-button class="self-start" target="_blank" rel="noopener" [href]="material.url" (click)="markSeen()">
                  <app-icon name="external-link" [size]="20" />
                  Abrir enlace
                </a>
              </div>
            } @else if ($url(); as url) {
              @if ($type() === 'application/pdf') {
                <app-pdf-viewer class="grow" [url]="url" (lastPage)="markSeen()" />
              } @else if ($type().startsWith('image/')) {
                <div class="bg-muted flex min-h-0 grow items-center justify-center overflow-auto rounded-lg">
                  <img class="max-h-full max-w-full object-contain" [src]="url" [alt]="material.title" />
                </div>
              } @else if ($type().startsWith('video/')) {
                <video class="bg-muted max-h-full w-full rounded-lg" controls playsinline preload="metadata" [src]="url" (ended)="markSeen()">Tu equipo no puede reproducir este video.</video>
              }
            } @else if ($urlError()) {
              <app-notice variant="warning">No pudimos abrir el material. Revisa tu conexión.</app-notice>
            } @else {
              <p class="text-body text-muted-foreground p-4" role="status">Cargando…</p>
            }
          </div>

          <footer class="border-border bg-card pb-safe flex shrink-0 flex-wrap items-center gap-2 border-t px-4 pt-3">
            @if ($seen()) {
              <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Visto</app-chip>
            } @else if (material.outdated) {
              <app-chip variant="warning"><app-icon name="circle-alert" [size]="14" />Cambió: revísalo de nuevo</app-chip>
            }
            <span class="grow"></span>
            @if (material.kind === 'FILE' && material.downloadable) {
              <button app-button type="button" variant="tonal" [loading]="$downloading()" (click)="download()">
                <app-icon name="download" [size]="20" />
                Descargar
              </button>
            }
            @if (!$seen() && !$preview()) {
              <button app-button type="button" [loading]="$marking()" (click)="markSeen()">
                <app-icon name="check" [size]="20" />
                Marcar como visto
              </button>
            }
          </footer>
        </div>
      }
    </dialog>
  `,
})
export class MaterialViewerComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);

  readonly $material = input<StudyMaterial | null>(null, { alias: 'material' });
  readonly $preview = input(false, { alias: 'preview' });
  /** Se marcó visto: el padre actualiza el avance. */
  readonly seen = output<StudyMaterial>();
  readonly closed = output<void>();

  protected readonly $url = signal<string | null>(null);
  protected readonly $urlError = signal(false);
  protected readonly $seen = signal(false);
  protected readonly $marking = signal(false);
  protected readonly $downloading = signal(false);
  protected readonly $type = computed(() => this.$material()?.file?.contentType ?? '');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const material = this.$material();
      untracked(() => void this.#open(material));
    });
  }

  async #open(material: StudyMaterial | null) {
    const dialog = this.dialog().nativeElement;
    if (!material) {
      if (dialog.open) dialog.close();
      return;
    }
    this.$seen.set(material.seen && !material.outdated);
    this.$url.set(null);
    this.$urlError.set(false);
    if (!dialog.open) dialog.showModal();
    // Imagen y texto se cuentan al abrirlos; el PDF al llegar al final y el video al terminar.
    if (material.kind === 'TEXT' || (material.kind === 'FILE' && (material.file?.contentType ?? '').startsWith('image/'))) this.markSeen();
    if (material.kind === 'FILE') {
      const url = await this.#api.previewUrl(material.file).catch(() => null);
      if (this.$material()?.id !== material.id) return;
      if (url) this.$url.set(url);
      else this.$urlError.set(true);
    }
  }

  protected markSeen() {
    const material = this.$material();
    if (!material || this.$seen() || this.$marking() || this.$preview()) return;
    this.$marking.set(true);
    this.#api.seen(material.id, material.contentVersion).subscribe({
      next: () => {
        this.$marking.set(false);
        this.$seen.set(true);
        this.seen.emit(material);
      },
      error: (error) => {
        this.$marking.set(false);
        const { code, status, details } = readApiError(error);
        this.#toast.show(learningErrorText(code, status, details), 'error');
      },
    });
  }

  protected download() {
    const material = this.$material();
    if (!material) return;
    this.$downloading.set(true);
    this.#api.download(material.id).subscribe({
      next: (url) => {
        this.$downloading.set(false);
        window.open(url, '_blank', 'noopener');
      },
      error: (error) => {
        this.$downloading.set(false);
        const { code, status, details } = readApiError(error);
        this.#toast.show(learningErrorText(code, status, details), 'error');
      },
    });
  }

  protected meta = materialMeta;
  protected updated = updatedText;
}
