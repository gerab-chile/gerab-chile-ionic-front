import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { IconComponent } from '../icon';
import { SIGNED_URL_MARGIN_MS, SIGNED_URL_RENEWER, signedUrlExpired } from './signed-url';

/**
 * Imagen de un archivo privado (contrato 29): la URL firmada vence, así que se pide una nueva un minuto antes y también
 * si la imagen no carga. Si el archivo ya no existe, muestra el contenido proyectado (iniciales, un ícono) o un ícono de
 * imagen no disponible, nunca una imagen rota. El tamaño y la forma los pone quien la usa (`class`).
 */
@Component({
  selector: 'app-signed-image',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden' },
  template: `
    @if ($current(); as src) {
      <img class="size-full" [class]="$fit() === 'contain' ? 'object-contain' : 'object-cover'" [src]="src" [alt]="$alt()" loading="lazy" (error)="failed()" />
    } @else {
      <span class="bg-muted text-muted-foreground flex size-full items-center justify-center" role="img" [attr.aria-label]="$alt() + ' no disponible'">
        <ng-content>
          <app-icon name="image-off" [size]="20" />
        </ng-content>
      </span>
    }
  `,
})
export class SignedImageComponent {
  readonly #renew = inject(SIGNED_URL_RENEWER);

  readonly $src = input<string | null | undefined>(null, { alias: 'src' });
  readonly $expiresAt = input<string | null | undefined>(null, { alias: 'expiresAt' });
  readonly $fileId = input<string | null | undefined>(null, { alias: 'fileId' });
  readonly $alt = input.required<string>({ alias: 'alt' });
  readonly $fit = input<'cover' | 'contain'>('cover', { alias: 'fit' });

  protected readonly $current = signal<string | null>(null);
  #timer: ReturnType<typeof setTimeout> | undefined;
  #retried = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#timer));
    effect(() => {
      const src = this.$src() ?? null;
      const expiresAt = this.$expiresAt() ?? null;
      untracked(() => {
        this.#retried = false;
        if (src && !signedUrlExpired(expiresAt)) this.#use(src, expiresAt);
        else if (this.$fileId()) void this.#refresh();
        else this.#use(src, expiresAt);
      });
    });
  }

  /** No cargó (venció antes de tiempo o el equipo estuvo dormido): se pide una vez más; si no, el marcador. */
  protected failed() {
    if (this.#retried || !this.$fileId()) return this.$current.set(null);
    this.#retried = true;
    void this.#refresh();
  }

  #use(url: string | null, expiresAt: string | null) {
    clearTimeout(this.#timer);
    this.$current.set(url);
    if (!url || !expiresAt || !this.$fileId()) return;
    const wait = Date.parse(expiresAt) - SIGNED_URL_MARGIN_MS - Date.now();
    // Un setTimeout más largo que ~24 días se dispara al tiro; las URLs duran 10 min o 12 h.
    if (Number.isFinite(wait)) this.#timer = setTimeout(() => void this.#refresh(), Math.max(0, Math.min(wait, 2 ** 31 - 1)));
  }

  async #refresh() {
    const fileId = this.$fileId();
    if (!fileId) return;
    const fresh = await this.#renew(fileId).catch(() => null);
    if (fileId !== this.$fileId()) return;
    this.#use(fresh?.url ?? null, fresh?.expiresAt ?? null);
  }
}
