import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FilesService } from 'src/app/core/services/files';
import { readApiError } from 'src/app/core/utils';
import {
  AerialMedia,
  AerialMediaKind,
  aerialErrorText,
  clock,
  CLUE_TYPE_LABELS,
  CLUE_TYPES,
  MEDIA_STATUS_LABELS,
  mediaTitle,
  REVIEW_STATUS_LABELS,
  SearchClueType,
  SearchesApi,
  sizeText,
  TIME_SOURCE_LABELS,
  videoTime,
} from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapPoint, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

/**
 * Qué revisar: «Revisar lo siguiente» (la cola, con un filtro opcional por sector o tipo) o una pieza elegida (del
 * mapa, de la lista o de un indicio).
 */
export type AerialReviewRequest = Readonly<{ mode: 'queue'; sectorId?: string | null; kind?: AerialMediaKind | null }> | Readonly<{ mode: 'media'; mediaId: string }>;

/**
 * Revisar una foto o un video del dron (contrato 65). En la cola, la pieza queda reservada 10 minutos para que dos
 * personas no revisen lo mismo; al decidir pasa sola a la siguiente, «Saltar» la suelta y cerrar también. «Posible
 * indicio» crea el indicio (contrato 25) con el punto de la foto, o del `.SRT` en el segundo del video; sin punto, se
 * marca en el mapa. De un video se guarda además el cuadro como foto del indicio, si el navegador puede.
 */
@Component({
  selector: 'app-aerial-review-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let media = $media();
    <app-form-sheet [open]="$open()" [autofocus]="false" [title]="media ? mediaTitle(media) : $loading() ? 'Cargando…' : 'Revisar material aéreo'" [description]="$description()" (dismiss)="close()">
      @if ($empty()) {
        <app-notice variant="success" icon="circle-check">No queda nada por revisar{{ $queueFilter() }}. Las piezas nuevas aparecen al subirlas.</app-notice>
      } @else if (media) {
        <div class="bg-muted rounded-card flex min-h-48 items-center justify-center overflow-hidden">
          @if (media.status === 'READY' && media.url) {
            @if (media.kind === 'PHOTO') {
              <img class="max-h-96 w-full object-contain" [src]="media.url" [alt]="mediaTitle(media)" (error)="reload()" />
            } @else {
              <video #video class="max-h-96 w-full" controls playsinline preload="metadata" crossorigin="anonymous" [src]="media.url" (timeupdate)="$frameAt.set($any($event.target).currentTime)" (error)="reload()"></video>
            }
          } @else {
            <p class="text-body text-muted-foreground p-4 text-center">{{ statusLabels[media.status] }}{{ media.error ? ': ' + media.error : '' }}</p>
          }
        </div>
        @if (media.codecHint === 'HEVC') {
          <app-notice variant="info" icon="video">Este video está en HEVC: algunos navegadores no lo reproducen. Si no se ve, descárgalo y ábrelo en el computador.</app-notice>
        }
        <div class="flex flex-wrap items-center gap-2">
          <app-chip [variant]="media.reviewStatus === 'POSSIBLE_CLUE' ? 'critical' : media.reviewStatus === 'PENDING' ? 'warning' : 'neutral'">{{ reviewLabels[media.reviewStatus] }}</app-chip>
          @if (media.tenant) {
            <app-chip variant="info">De {{ media.tenant.name }}</app-chip>
          }
          <span class="text-caption text-muted-foreground grow">{{ $meta() }}</span>
          @if (media.fileId) {
            <button app-button type="button" variant="text" (click)="download(media)">
              <app-icon name="download" [size]="18" />
              Descargar
            </button>
          }
        </div>
        @if (!media.located) {
          <p class="text-caption text-muted-foreground">Sin ubicación propia: queda en el sector del vuelo y no va en el mapa.</p>
        }
        @for (review of media.reviews; track review.id) {
          <p class="text-body">
            <b>{{ resultLabels[review.result] }}</b> · {{ clock(review.at) }}{{ review.by ? ' · ' + review.by : '' }}{{ review.frameAt !== null ? ' · cuadro ' + videoTime(review.frameAt) : '' }}{{ review.note ? ' · ' + review.note : '' }}
            @if (review.clueId) {
              <button app-button type="button" variant="text" (click)="openClue.emit(review.clueId)">Ver el indicio</button>
            }
          </p>
        }

        @if (media.reviewStatus === 'PENDING' && media.status === 'READY') {
          @if ($lockedBy(); as locked) {
            <app-notice variant="warning" icon="lock">{{ locked }}</app-notice>
          } @else {
            <app-field label="Nota (opcional)" for="review-note">
              <input app-input id="review-note" maxlength="300" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
            </app-field>
            @if ($clueStep()) {
              <div class="bg-card border-border border-l-alarm rounded-card flex flex-col gap-3 border border-l-4 p-3">
                <app-field label="Qué parece" for="review-clue-type">
                  <select app-select id="review-clue-type" (change)="$clueType.set($any($event.target).value)">
                    @for (type of clueTypes; track type) {
                      <option [value]="type" [selected]="$clueType() === type">{{ clueTypeLabels[type] }}</option>
                    }
                  </select>
                </app-field>
                <app-field label="Descripción (opcional)" for="review-clue-description" hint="Por ejemplo: mancha roja junto al estero.">
                  <input app-input id="review-clue-description" maxlength="300" enterkeyhint="done" [value]="$clueDescription()" (input)="$clueDescription.set($any($event.target).value)" />
                </app-field>
                @if (media.kind === 'VIDEO') {
                  <p class="text-caption text-muted-foreground">Del cuadro en {{ videoTime($frameAt()) }}: pausa el video donde se ve.</p>
                }
                @if ($needsPoint()) {
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-body grow">{{ $point() ? 'Punto marcado en el mapa' : 'Falta marcar dónde está: la pieza no trae ubicación.' }}</span>
                    @if ($canPickPoint()) {
                      <button app-button type="button" variant="tonal" (click)="pickPoint.emit()">
                        <app-icon name="map-pin" [size]="18" />
                        {{ $point() ? 'Marcar otro' : 'Marcar en el mapa' }}
                      </button>
                    }
                  </div>
                }
              </div>
            }
          }
        }
        @if ($problem(); as problem) {
          <app-notice variant="critical">{{ problem }}</app-notice>
        }
      } @else if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      <ng-container sheetActions>
        @if (media && media.reviewStatus === 'PENDING' && media.status === 'READY' && !$lockedBy()) {
          @if ($clueStep()) {
            <button app-button type="button" variant="outline" (click)="$clueStep.set(false)">Volver</button>
            <button app-button type="button" variant="alarm" [loading]="$busy() === 'POSSIBLE_CLUE'" [disabled]="$needsPoint() && !$point()" (click)="decide('POSSIBLE_CLUE')">Crear indicio</button>
          } @else {
            @if ($request()?.mode === 'queue') {
              <button app-button type="button" variant="text" [disabled]="!!$busy()" (click)="skip()">
                <app-icon name="skip-forward" [size]="18" />
                Saltar
              </button>
            }
            <button app-button type="button" variant="alarm" [disabled]="!!$busy()" (click)="$clueStep.set(true)">Posible indicio</button>
            <button app-button type="button" variant="success" [loading]="$busy() === 'NOTHING'" (click)="decide('NOTHING')">Sin nada</button>
          }
        } @else if ($request()?.mode === 'queue' && !$empty() && !$loading()) {
          <button app-button type="button" variant="outline" (click)="close()">Cerrar</button>
          <button app-button type="button" (click)="next(null)">Revisar lo siguiente</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="close()">Cerrar</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class AerialReviewSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #files = inject(FilesService);
  readonly #toast = inject(ToastService);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $request = input<AerialReviewRequest | null>(null, { alias: 'request' });
  /** Oculta mientras se marca el punto en el mapa: la reserva y lo escrito se mantienen. */
  readonly $hidden = input(false, { alias: 'hidden' });
  readonly $canPickPoint = input(false, { alias: 'canPickPoint' });
  readonly $point = input<MapPoint | null>(null, { alias: 'point' });
  /** Los nombres de los sectores para el filtro de la cola. */
  readonly $sectorCodes = input<Readonly<Record<string, string>>>({}, { alias: 'sectorCodes' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  /** Se revisó algo: el tablero vuelve a leer. */
  readonly changed = output<void>();
  readonly pickPoint = output<void>();
  readonly openClue = output<string>();

  protected readonly mediaTitle = mediaTitle;
  protected readonly clock = clock;
  protected readonly videoTime = videoTime;
  protected readonly statusLabels = MEDIA_STATUS_LABELS;
  protected readonly reviewLabels = REVIEW_STATUS_LABELS;
  protected readonly resultLabels: Record<'NOTHING' | 'POSSIBLE_CLUE', string> = { NOTHING: 'Sin nada', POSSIBLE_CLUE: 'Posible indicio' };
  protected readonly clueTypes = CLUE_TYPES;
  protected readonly clueTypeLabels = CLUE_TYPE_LABELS;

  protected readonly $media = signal<AerialMedia | null>(null);
  protected readonly $loading = signal(false);
  protected readonly $empty = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $busy = signal<'NOTHING' | 'POSSIBLE_CLUE' | null>(null);
  protected readonly $note = signal('');
  protected readonly $clueStep = signal(false);
  protected readonly $clueType = signal<SearchClueType>('OTHER');
  protected readonly $clueDescription = signal('');
  protected readonly $frameAt = signal(0);
  /** La pieza que este equipo tiene reservada (se suelta al cerrar o saltar). */
  #claimed: string | null = null;
  protected readonly $open = computed(() => !!this.$request() && !this.$hidden());
  protected readonly $needsPoint = computed(() => {
    const media = this.$media();
    return !!media && !media.point && !(media.kind === 'VIDEO' && media.track.length);
  });
  protected readonly $lockedBy = computed(() => {
    const media = this.$media();
    const claim = media?.claim;
    if (!claim || media.id === this.#claimedSignal() || new Date(claim.until).getTime() < Date.now()) return null;
    return `La está revisando ${claim.by ?? 'otra persona'} hasta las ${clock(claim.until)}.`;
  });
  readonly #claimedSignal = signal<string | null>(null);
  protected readonly $queueFilter = computed(() => {
    const request = this.$request();
    if (request?.mode !== 'queue') return '';
    const sector = request.sectorId ? this.$sectorCodes()[request.sectorId] : null;
    return sector ? ` en ${sector}` : '';
  });
  protected readonly $description = computed(() => {
    const media = this.$media();
    if (this.$request()?.mode === 'queue' && media && this.#claimedSignal() === media.id) return 'Reservada para ti por 10 minutos: nadie más la revisa mientras tanto.';
    return media ? `${media.kind === 'PHOTO' ? 'Foto' : 'Video'} de ${media.teamName}${media.fileName ? ' · ' + media.fileName : ''} · ${sizeText(media.sizeBytes)}` : '';
  });
  protected readonly $meta = computed(() => {
    const media = this.$media();
    if (!media) return '';
    return [
      media.takenAt ? `${clock(media.takenAt)} (${media.timeSource ? TIME_SOURCE_LABELS[media.timeSource] : 'hora'})` : null,
      media.relativeAltitudeM !== null ? `${Math.round(media.relativeAltitudeM)} m de altura` : null,
      media.durationSeconds ? `dura ${videoTime(media.durationSeconds)}` : null,
      media.sha256 ? `sha256 ${media.sha256.slice(0, 12)}…` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  constructor() {
    effect(() => {
      const request = this.$request();
      untracked(() => {
        void this.#releaseClaim();
        this.#reset();
        this.$media.set(null);
        this.$empty.set(false);
        this.$problem.set(null);
        if (!request) return;
        if (request.mode === 'queue') void this.next(null);
        else void this.#load(request.mediaId);
      });
    });
    inject(DestroyRef).onDestroy(() => void this.#releaseClaim());
  }

  protected close() {
    void this.#releaseClaim();
    this.$dismiss.emit();
  }

  /** La URL venció (60 min) o la imagen no cargó: se pide la pieza otra vez. */
  protected reload() {
    const media = this.$media();
    if (media && media.urlExpiresAt && new Date(media.urlExpiresAt).getTime() < Date.now() + 60_000) void this.#load(media.id, true);
  }

  protected async download(media: AerialMedia) {
    const url = await this.#files.freshUrl(null, null, media.fileId);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el archivo. Inténtalo de nuevo.', 'error');
  }

  /** La siguiente sin revisar de la cola (`skip`: soltar esta y saltarla). */
  protected async next(skip: string | null) {
    const request = this.$request();
    if (request?.mode !== 'queue') return;
    this.$loading.set(true);
    this.$problem.set(null);
    this.#reset();
    try {
      const result = await firstValueFrom(this.#api.claimNext(this.$incidentId(), { id: crypto.randomUUID(), sectorId: request.sectorId ?? null, kind: request.kind ?? null, skipMediaId: skip }));
      this.#claimed = result.claim?.mediaId ?? null;
      this.#claimedSignal.set(this.#claimed);
      this.$media.set(result.media);
      this.$empty.set(!result.claim);
    } catch (error) {
      this.$media.set(null);
      this.$problem.set(this.#errorText(error));
    } finally {
      this.$loading.set(false);
    }
  }

  protected skip() {
    const media = this.$media();
    this.#claimed = null;
    this.#claimedSignal.set(null);
    void this.next(media?.id ?? null);
  }

  protected async decide(result: 'NOTHING' | 'POSSIBLE_CLUE') {
    const media = this.$media();
    if (!media || this.$busy()) return;
    const frameAt = media.kind === 'VIDEO' ? Math.round((this.video()?.nativeElement.currentTime ?? this.$frameAt()) * 10) / 10 : null;
    const frame = result === 'POSSIBLE_CLUE' && media.kind === 'VIDEO' ? await this.#frame() : null;
    this.$busy.set(result);
    this.$problem.set(null);
    try {
      const review = await firstValueFrom(
        this.#api.reviewMedia(this.$incidentId(), media.id, {
          id: crypto.randomUUID(),
          result,
          note: this.$note().trim() || null,
          frameAt,
          point: result === 'POSSIBLE_CLUE' && this.$needsPoint() ? this.$point() : null,
          clue: result === 'POSSIBLE_CLUE' ? { type: this.$clueType(), ...(this.$clueDescription().trim() ? { description: this.$clueDescription().trim() } : {}) } : null,
        }),
      );
      if (this.#claimed === media.id) {
        this.#claimed = null;
        this.#claimedSignal.set(null);
      }
      this.changed.emit();
      if (result === 'POSSIBLE_CLUE' && review.clueId) {
        const saved = frame ? await this.#uploadFrame(review.clueId, frame) : media.kind === 'PHOTO';
        this.#toast.show(saved ? 'Indicio creado con la foto. Verifícalo en el tablero.' : 'Indicio creado. No pudimos guardar el cuadro del video: agrégale una foto en su hoja.', saved ? 'success' : 'warning');
      } else this.#toast.show('Revisada: sin nada.', 'success');
      if (this.$request()?.mode === 'queue') await this.next(null);
      else await this.#load(media.id);
    } catch (error) {
      const { code } = readApiError(error);
      this.$problem.set(this.#errorText(error));
      if (code === 'MEDIA_ALREADY_REVIEWED' || code === 'REVIEW_LOCKED') await this.#load(media.id, true);
    } finally {
      this.$busy.set(null);
    }
  }

  async #load(mediaId: string, keepForm = false) {
    this.$loading.set(true);
    if (!keepForm) this.#reset();
    try {
      this.$media.set(await firstValueFrom(this.#api.aerialMediaItem(this.$incidentId(), mediaId)));
    } catch (error) {
      this.$problem.set(this.#errorText(error));
    } finally {
      this.$loading.set(false);
    }
  }

  #reset() {
    this.$note.set('');
    this.$clueStep.set(false);
    this.$clueType.set('OTHER');
    this.$clueDescription.set('');
    this.$frameAt.set(0);
  }

  async #releaseClaim() {
    const claimed = this.#claimed;
    if (!claimed) return;
    this.#claimed = null;
    this.#claimedSignal.set(null);
    await firstValueFrom(this.#api.releaseClaim(this.$incidentId(), claimed)).catch(() => undefined);
  }

  /** El cuadro del video donde está pausado, como JPG. `null` si el navegador no lo permite (sin CORS o HEVC). */
  async #frame(): Promise<Blob | null> {
    const video = this.video()?.nativeElement;
    if (!video || !video.videoWidth) return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    } catch {
      return null;
    }
  }

  /** El cuadro va como foto del indicio (contrato 25), en tres pasos. */
  async #uploadFrame(clueId: string, frame: Blob): Promise<boolean> {
    try {
      const upload = await firstValueFrom(this.#api.clueFile(this.$incidentId(), clueId, { id: crypto.randomUUID(), contentType: 'image/jpeg', sizeBytes: frame.size, takenAt: new Date().toISOString() }));
      if (upload.uploadUrl) await this.#files.put(upload.uploadUrl, upload.uploadHeaders, frame);
      await firstValueFrom(this.#api.confirmClueFile(this.$incidentId(), clueId, upload.fileId));
      return true;
    } catch {
      return false;
    }
  }

  #errorText(error: unknown): string {
    const { code, details, status } = readApiError(error);
    return status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : status === 404 ? 'Esa pieza ya no existe o se borró por el plazo.' : aerialErrorText(code, details);
  }
}
