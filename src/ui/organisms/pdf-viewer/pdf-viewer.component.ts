import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { ButtonComponent, IconButtonComponent, IconComponent } from '../../atoms';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

/**
 * Vista previa de un PDF dentro de la app (pdf.js, aprobado para el contrato 49): una página a la vez en un canvas, con
 * «Anterior / Siguiente», «Página 3 de 12» y zoom. Se ve igual en la web, el iPhone y Android (cuyo WebView no muestra
 * PDF). pdf.js y su worker (`assets/pdfjs`) se cargan recién al abrir el primer PDF. Emite `lastPage` al llegar a la
 * última página.
 */
@Component({
  selector: 'app-pdf-viewer',
  imports: [ButtonComponent, IconButtonComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col gap-2' },
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <button app-icon-button type="button" icon="chevron-left" label="Página anterior" aria-label="Página anterior" [disabled]="$page() <= 1" (click)="go($page() - 1)"></button>
      <span class="text-body font-mono" aria-live="polite">{{ $pages() ? 'Página ' + $page() + ' de ' + $pages() : 'Cargando…' }}</span>
      <button app-icon-button type="button" icon="chevron-right" label="Página siguiente" aria-label="Página siguiente" [disabled]="!$pages() || $page() >= $pages()" (click)="go($page() + 1)"></button>
      <span class="grow"></span>
      <button app-icon-button type="button" icon="zoom-out" label="Alejar" aria-label="Alejar" [disabled]="$zoom() <= minZoom" (click)="setZoom($zoom() - 0.25)"></button>
      <span class="text-caption text-muted-foreground w-12 text-center font-mono">{{ zoomText() }}</span>
      <button app-icon-button type="button" icon="zoom-in" label="Acercar" aria-label="Acercar" [disabled]="$zoom() >= maxZoom" (click)="setZoom($zoom() + 0.25)"></button>
      <button app-button type="button" variant="text" (click)="setZoom(1)">Ajustar</button>
    </div>
    <div #frame class="bg-muted relative min-h-0 grow overflow-auto rounded-lg" tabindex="0" aria-label="Página del documento" (keydown.arrowRight)="go($page() + 1)" (keydown.arrowLeft)="go($page() - 1)">
      @if ($error(); as error) {
        <p class="text-body text-muted-foreground flex items-center gap-2 p-4"><app-icon name="circle-alert" [size]="18" />{{ error }}</p>
      }
      <canvas #canvas class="mx-auto block" [attr.aria-label]="'Página ' + $page()"></canvas>
    </div>
  `,
})
export class PdfViewerComponent {
  readonly $url = input.required<string>({ alias: 'url' });
  /** La página en que se abre. */
  readonly $start = input(1, { alias: 'start' });
  /** Se llegó a la última página. */
  readonly lastPage = output<void>();
  readonly pageChange = output<number>();
  /** El documento se pudo abrir: trae el número de páginas. */
  readonly loaded = output<number>();

  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;
  protected readonly $page = signal(1);
  protected readonly $pages = signal(0);
  /** 1 = ajustada al ancho. */
  protected readonly $zoom = signal(1);
  protected readonly $error = signal<string | null>(null);
  protected readonly zoomText = computed(() => `${Math.round(this.$zoom() * 100)} %`);
  private readonly frame = viewChild.required<ElementRef<HTMLDivElement>>('frame');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  #doc: PDFDocumentProxy | null = null;
  #task: PDFDocumentLoadingTask | null = null;
  #render: RenderTask | null = null;
  #endedSent = false;

  constructor() {
    effect(() => {
      const url = this.$url();
      untracked(() => void this.#open(url));
    });
    effect(() => {
      this.$page();
      this.$zoom();
      untracked(() => void this.#draw());
    });
    inject(DestroyRef).onDestroy(() => {
      this.#render?.cancel();
      void this.#task?.destroy();
    });
  }

  protected go(page: number) {
    if (!this.$pages() || page < 1 || page > this.$pages()) return;
    this.$page.set(page);
    this.pageChange.emit(page);
    if (page === this.$pages() && !this.#endedSent) {
      this.#endedSent = true;
      this.lastPage.emit();
    }
  }

  protected setZoom(zoom: number) {
    this.$zoom.set(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100)));
  }

  async #open(url: string) {
    this.$error.set(null);
    this.$pages.set(0);
    this.#endedSent = false;
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/assets/pdfjs/pdf.worker.min.mjs`;
      await this.#task?.destroy();
      this.#task = pdfjs.getDocument({ url });
      this.#doc = await this.#task.promise;
      const pages = this.#doc.numPages;
      this.$pages.set(pages);
      this.loaded.emit(pages);
      const start = Math.min(Math.max(1, this.$start()), pages);
      this.$page.set(start);
      if (pages === 1) this.go(1);
      await this.#draw();
    } catch {
      this.$error.set('No pudimos abrir el documento. Revisa tu conexión o descárgalo.');
    }
  }

  async #draw() {
    const doc = this.#doc;
    if (!doc || !this.$pages()) return;
    this.#render?.cancel();
    try {
      const page = await doc.getPage(this.$page());
      const width = this.frame().nativeElement.clientWidth || 360;
      const base = page.getViewport({ scale: 1 });
      const scale = (width / base.width) * this.$zoom();
      const ratio = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: scale * ratio });
      const canvas = this.canvas().nativeElement;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
      canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
      this.#render = page.render({ canvas, viewport });
      await this.#render.promise;
    } catch {
      // Un render cancelado por otro más nuevo no es un error.
    }
  }
}
