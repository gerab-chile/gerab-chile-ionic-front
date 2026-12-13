import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { readApiError } from 'src/app/core/utils';
import { FAMILY_SEARCH_STATUS, familyClock, familyInFieldText, familyWhen, PublicFamilyLink, PublicFamilyLinkApi } from 'src/app/shared/family-links';
import { BrandComponent, ButtonComponent, CrestComponent, DrillBannerComponent, HeadingComponent, IconComponent, NoticeComponent, SkeletonComponent } from 'src/ui';

/** Si el backend no lo dice. */
const DEFAULT_REFRESH_S = 60;
/** Si un 429 no trae `Retry-After`. */
const DEFAULT_RETRY_S = 60;

type State = 'loading' | 'ready' | 'unavailable';

/**
 * Página para la familia de una búsqueda (T-121 · contrato 62), en `/f/<token>`, sin cuenta: el cuerpo, si se está
 * buscando, si está en pausa (y cuándo se retoma) o si terminó, desde cuándo, cuántas personas y cuerpos hay en
 * terreno, el mensaje del mando y un teléfono. Nunca el mapa, los indicios, los nombres de los voluntarios ni el
 * resultado de un hallazgo: al terminar solo dice «el mando se comunicará contigo». Se refresca sola con ETag.
 */
@Component({
  selector: 'app-public-family',
  imports: [BrandComponent, ButtonComponent, CrestComponent, DrillBannerComponent, HeadingComponent, IconComponent, NoticeComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <div class="pt-safe pb-safe flex min-h-0 flex-1 flex-col overflow-y-auto">
      <main class="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-6">
        @switch ($state()) {
          @case ('loading') {
            @if ($problem(); as problem) {
              <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
            }
            <div role="status"><span class="sr-only">Cargando…</span><app-skeleton size="3xl" shape="card" /></div>
          }
          @case ('unavailable') {
            <div class="flex flex-col items-center gap-4 py-16 text-center">
              <app-icon name="link-2-off" [size]="48" class="text-muted-foreground" />
              <h1 app-heading>Este enlace ya no está disponible</h1>
              <p class="text-body-lg text-muted-foreground">Si necesitas información, comunícate con el cuerpo de bomberos que te lo envió.</p>
            </div>
          }
          @case ('ready') {
            @if ($data(); as data) {
              @let status = statusMeta[data.status];
              @if (data.drill) {
                <app-drill-banner text="Es una práctica: no hay una persona desaparecida de verdad." />
              }
              <header class="flex items-center gap-3">
                <app-crest [src]="data.tenant.badgeUrl" [name]="data.tenant.name" [size]="48" />
                <div class="flex min-w-0 flex-col">
                  <span class="font-display text-card-title font-bold uppercase">{{ data.tenant.name }}</span>
                  <span class="text-caption text-muted-foreground">{{ heading(data) }}</span>
                </div>
              </header>

              @if ($problem(); as problem) {
                <app-notice variant="warning" [icon]="$problemIcon()">{{ problem }}</app-notice>
              }

              <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-5" aria-labelledby="family-status-title" aria-live="polite">
                <div class="flex items-center gap-3">
                  <span class="bg-muted flex size-12 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
                    <app-icon [name]="status.icon" [size]="26" />
                  </span>
                  <h1 app-heading level="card-title" id="family-status-title">{{ status.title }}</h1>
                </div>
                @switch (data.status) {
                  @case ('SEARCHING') {
                    <p class="text-body-lg">{{ inField(data) }}</p>
                  }
                  @case ('PAUSED') {
                    <p class="text-body-lg">{{ data.resumesAt ? 'Se retoma ' + when(data.resumesAt) + '.' : 'El mando avisará cuándo se retoma.' }}</p>
                  }
                  @case ('ENDED') {
                    <p class="text-body-lg font-bold">El mando se comunicará contigo.</p>
                  }
                }
                <p class="text-body text-muted-foreground">Comenzó {{ when(data.since) }}.</p>
              </section>

              @if (data.message) {
                <app-notice variant="info" icon="message-square-text"><b>Mensaje del mando:</b> {{ data.message }}</app-notice>
              }

              <div class="flex flex-col gap-1.5">
                <a app-button size="lg" variant="tonal" class="w-full" [href]="'tel:' + data.contactPhone"><app-icon name="phone" [size]="20" />Llamar a bomberos</a>
                <span class="text-caption text-muted-foreground text-center font-mono">{{ data.contactPhone }}</span>
              </div>

              <footer class="border-border text-caption text-muted-foreground mt-2 flex flex-col items-center gap-1.5 border-t pt-4 text-center">
                <span>Última actualización {{ clock(data.updatedAt) }} · esta página se actualiza sola.</span>
                <span>Para una emergencia, llama al 132.</span>
                <span class="inline-flex items-center gap-1.5"><app-brand variant="simbolo-color" [height]="16" decorative />Generado con GERAB</span>
              </footer>
            }
          }
        }
      </main>
    </div>
  `,
})
export class PublicFamilyComponent {
  readonly #api = inject(PublicFamilyLinkApi);

  /** De la ruta `/f/:token` (`withComponentInputBinding`). */
  readonly token = input.required<string>();

  protected readonly statusMeta = FAMILY_SEARCH_STATUS;
  protected readonly clock = familyClock;

  protected readonly $state = signal<State>('loading');
  protected readonly $data = signal<PublicFamilyLink | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $problemIcon = signal<'clock' | 'wifi-off'>('wifi-off');
  readonly #loadedAt = signal<string | null>(null);

  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    title.setTitle('Búsqueda · bomberos');
    // Una página sobre una persona: que ningún buscador la guarde ni la cite.
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      if (this.#timer) clearTimeout(this.#timer);
      meta.removeTag('name="robots"');
      meta.removeTag('name="referrer"');
    });
    // El token llega con el primer ciclo de detección: se pide después.
    queueMicrotask(() => this.#load());
  }

  protected when(iso: string) {
    return familyWhen(iso);
  }

  /** «Búsqueda de Juan Pérez»; sin el nombre, «Búsqueda de persona» (el backend manda «la persona buscada»). */
  protected heading(data: PublicFamilyLink) {
    if (/^las personas buscadas$/i.test(data.personLabel)) return 'Búsqueda de personas';
    if (/^la persona buscada$/i.test(data.personLabel)) return 'Búsqueda de persona';
    return `Búsqueda de ${data.personLabel}`;
  }

  protected inField(data: PublicFamilyLink) {
    return familyInFieldText(data.inField);
  }

  #load() {
    this.#api.find(this.token()).subscribe({
      next: (data) => {
        // 304: queda lo que había.
        if (data) this.$data.set(data);
        this.$state.set(this.$data() ? 'ready' : 'loading');
        this.$problem.set(null);
        this.#loadedAt.set(new Date().toISOString());
        this.#schedule(this.$data()?.refreshSeconds || DEFAULT_REFRESH_S);
      },
      error: (error: unknown) => {
        const { code, status } = readApiError(error);
        if (status === 404 || code === 'FAMILY_LINK_UNAVAILABLE') {
          // Venció, se revocó o nunca existió: no queda nada en pantalla.
          this.$data.set(null);
          this.$state.set('unavailable');
          return;
        }
        if (status === 429) {
          const retry = Number(error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null) || DEFAULT_RETRY_S;
          this.$problem.set('Espera un momento: la página se actualizará sola.');
          this.$problemIcon.set('clock');
          this.#schedule(retry);
          return;
        }
        this.$problemIcon.set('wifi-off');
        this.$problem.set(this.$data() ? `Sin conexión. Lo que ves es de las ${familyClock(this.#loadedAt())}; se actualizará al recuperarla.` : 'No pudimos cargar la página. Reintentando…');
        this.#schedule(this.$data()?.refreshSeconds || DEFAULT_REFRESH_S);
      },
    });
  }

  #schedule(seconds: number) {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#load(), seconds * 1000);
  }
}
