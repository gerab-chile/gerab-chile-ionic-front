import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandComponent, CrestComponent } from '../../atoms';

/** Sección de la central. Sin `link` la sección aún no existe: se muestra apagada, con «Próximamente». */
/** `exact`: activa solo en su ruta, no en las de más abajo (la central en `/dispatch` no se marca en `/dispatch/vehicle-logs`). */
export type CentralNavItem = Readonly<{ label: string; link?: string; exact?: boolean }>;

/**
 * Encabezado de la central de alarmas (docs/diseno/pantallas/escritorio/escritorio-0*): insignia y nombre del cuerpo
 * primero, secciones de la central, estado ([centralStatus]: «2 activas», «5 de 11 carros»), logo «Siempre 0-9»
 * (tablero claro u oscuro según el modo, 120 px; símbolo en el celular) y la hora en IBM Plex Mono (desde sm).
 */
@Component({
  selector: 'app-central-header',
  imports: [RouterLink, RouterLinkActive, BrandComponent, CrestComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pt-safe bg-card border-border block shrink-0 border-b' },
  template: `
    <div class="flex min-h-18 items-center gap-2 px-3 sm:gap-3 sm:px-5">
      <a [routerLink]="$homeLink()" class="flex min-w-0 shrink items-center gap-3 rounded-lg" [attr.aria-label]="$tenantName() + ', ir al inicio'">
        <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="48" />
        <!-- En el celular no cabe: la insignia y la etiqueta nombran al cuerpo. -->
        <span class="hidden min-w-0 flex-col sm:flex">
          <span class="font-display text-card-title truncate font-bold uppercase">{{ $tenantName() }}</span>
          @if ($subtitle()) {
            <span class="text-caption text-muted-foreground truncate">{{ $subtitle() }}</span>
          }
        </span>
      </a>

      <nav class="ml-2 hidden shrink-0 items-center gap-1 xl:flex" aria-label="Secciones de la central">
        @for (item of $nav(); track item.label) {
          @if (item.link) {
            <a
              class="text-body-lg min-h-touch flex items-center rounded-lg px-3.5 whitespace-nowrap text-muted-foreground hover:text-foreground"
              [routerLink]="item.link"
              routerLinkActive="bg-muted text-foreground! font-bold"
              [routerLinkActiveOptions]="{ exact: !!item.exact }"
              ariaCurrentWhenActive="page">
              {{ item.label }}
            </a>
          } @else {
            <span class="text-body-lg min-h-touch text-inactive flex items-center px-3.5 whitespace-nowrap" [attr.title]="'Próximamente'">
              {{ item.label }}<span class="sr-only">, próximamente</span>
            </span>
          }
        }
      </nav>

      <span class="grow"></span>
      <div class="flex shrink-0 items-center gap-2"><ng-content select="[centralStatus]" /></div>
      <!-- Logo: símbolo en el celular, «tablero» desde md (marca.md, como app-app-header). -->
      <span class="flex shrink-0 md:hidden"><app-brand variant="simbolo-color" [height]="28" /></span>
      <span class="hidden shrink-0 md:flex dark:md:hidden"><app-brand variant="tablero-claro" [width]="120" /></span>
      <span class="hidden shrink-0 dark:md:flex"><app-brand variant="tablero-oscuro" [width]="120" /></span>
      <!-- La hora ya está en la barra del teléfono. -->
      <time class="font-mono text-card-title hidden shrink-0 tabular-nums sm:block" [attr.datetime]="$now().toISOString()">{{ time($now()) }}</time>
    </div>
  `,
})
export class CentralHeaderComponent {
  readonly $tenantName = input.required<string>({ alias: 'tenantName' });
  readonly $crestUrl = input<string | null>(null, { alias: 'crestUrl' });
  /** «Central de alarmas · Op. María Soto». */
  readonly $subtitle = input<string | null>(null, { alias: 'subtitle' });
  readonly $nav = input<CentralNavItem[]>([], { alias: 'nav' });
  readonly $homeLink = input<string>('/home', { alias: 'homeLink' });

  protected readonly $now = signal(new Date());

  constructor() {
    const timer = setInterval(() => this.$now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected time(date: Date): string {
    return date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  }
}
