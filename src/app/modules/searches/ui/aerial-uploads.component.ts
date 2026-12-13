import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, untracked, viewChild } from '@angular/core';
import { AERIAL_ACCEPT, AerialUpload, AerialUploader, clock, PendingUpload, sizeText } from 'src/app/shared/searches';
import { ButtonComponent, IconComponent, ProgressBarComponent, ToastService } from 'src/ui';

/**
 * «Subir material» de un vuelo (contrato 65): fotos, video y el registro de vuelo, todo junto desde la tarjeta del dron
 * o el celular. Muestra el avance de cada archivo, lo que pasó al terminar («queda en A2», «sin ubicación») y
 * «Reintentar» si se cortó. Las subidas sin terminar (24 h) se retoman eligiendo el mismo archivo.
 */
@Component({
  selector: 'app-aerial-uploads',
  imports: [ButtonComponent, IconComponent, ProgressBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <input #picker type="file" class="hidden" multiple [accept]="accept" (change)="picked($event)" />
    <button app-button type="button" variant="tonal" class="self-start" [disabled]="$disabled()" (click)="pick(null)">
      <app-icon name="upload" [size]="18" />
      Subir fotos, video o registro
    </button>
    @for (pending of $pending(); track pending.mediaId) {
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-body text-warning flex grow items-center gap-1.5"><app-icon name="triangle-alert" [size]="16" />{{ pending.fileName ?? (pending.kind === 'VIDEO' ? 'Un video' : 'Una foto') }} quedó sin terminar ({{ size(pending.sizeBytes) }}, {{ clock(pending.createdAt) }})</span>
        <button app-button type="button" variant="text" (click)="pick(pending.mediaId)">Elegir el archivo otra vez</button>
      </div>
    }
    @if ($uploads().length) {
      <ul class="flex flex-col gap-2" aria-label="Subidas">
        @for (upload of $uploads(); track upload.key) {
          <li class="flex flex-col gap-1">
            <div class="text-body flex flex-wrap items-center gap-x-2">
              <app-icon [name]="icon(upload)" [size]="16" class="shrink-0" />
              <span class="min-w-0 grow truncate">{{ upload.name }}</span>
              <span class="text-caption text-muted-foreground">{{ stateText(upload) }}</span>
            </div>
            @if (upload.state === 'uploading' || upload.state === 'waiting' || upload.state === 'confirming') {
              <app-progress-bar [value]="pct(upload)" [label]="'Subiendo ' + upload.name" />
            }
            @if (upload.message) {
              <span class="text-caption" [class]="upload.state === 'failed' ? 'text-destructive' : 'text-muted-foreground'">{{ upload.message }}</span>
            }
            @if (upload.state === 'failed') {
              <button app-button type="button" variant="text" class="self-start" (click)="uploader.retry(upload.key)">Reintentar</button>
            }
          </li>
        }
      </ul>
      @if ($active()) {
        <p class="text-caption text-muted-foreground">Deja la app abierta hasta que termine. Con datos móviles, un video grande demora.</p>
      }
    }
  `,
})
export class AerialUploadsComponent {
  protected readonly uploader = inject(AerialUploader);
  readonly #toast = inject(ToastService);
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $flightId = input.required<string>({ alias: 'flightId' });
  /** Las subidas sin confirmar de este vuelo (las de otra sesión o de otro equipo). */
  readonly $pendingInput = input<readonly PendingUpload[]>([], { alias: 'pending' });
  readonly $disabled = input(false, { alias: 'disabled' });
  /** Cada archivo que termina: para leer de nuevo el vuelo. */
  readonly finished = output<void>();

  protected readonly accept = AERIAL_ACCEPT;
  protected readonly clock = clock;
  protected readonly size = sizeText;
  protected readonly $uploads = computed(() => this.uploader.$uploads().filter((upload) => upload.flightId === this.$flightId()));
  protected readonly $active = computed(() => this.$uploads().some((upload) => upload.state !== 'done' && upload.state !== 'failed'));
  /** Las sin terminar que no se están subiendo ahora desde aquí. */
  protected readonly $pending = computed(() => {
    const here = new Set(this.$uploads().map((upload) => upload.key));
    return this.$pendingInput().filter((pending) => pending.flightId === this.$flightId() && !here.has(pending.mediaId));
  });
  #resume: string | null = null;

  constructor() {
    let seen = this.uploader.$finished();
    effect(() => {
      const count = this.uploader.$finished();
      if (count === seen) return;
      seen = count;
      untracked(() => this.finished.emit());
    });
  }

  protected pick(resumeMediaId: string | null) {
    this.#resume = resumeMediaId;
    const input = this.picker().nativeElement;
    input.multiple = !resumeMediaId;
    input.click();
  }

  protected picked(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    const rejected = this.uploader.add(this.$incidentId(), this.$flightId(), files, this.#resume);
    this.#resume = null;
    if (rejected.length) this.#toast.show(rejected.join(' '), 'warning');
  }

  protected pct(upload: AerialUpload): number {
    return upload.sizeBytes ? Math.round((upload.sentBytes / upload.sizeBytes) * 100) : 0;
  }

  protected icon(upload: AerialUpload): string {
    if (upload.state === 'done') return 'circle-check';
    if (upload.state === 'failed') return 'triangle-alert';
    return upload.kind === 'VIDEO' ? 'video' : upload.kind === 'PHOTO' ? 'camera' : 'route';
  }

  protected stateText(upload: AerialUpload): string {
    switch (upload.state) {
      case 'waiting':
        return `En espera · ${sizeText(upload.sizeBytes)}`;
      case 'uploading':
        return `${this.pct(upload)} % de ${sizeText(upload.sizeBytes)}`;
      case 'confirming':
        return upload.kind === 'LOG' ? 'Leyendo el registro…' : 'Revisando el archivo…';
      case 'done':
        return 'Listo';
      default:
        return 'No se subió';
    }
  }
}
