import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideMonitor, LucideMoon, LucideSun } from '@lucide/angular';
import { APP_LINKS } from '../ui/links';
import { LandingTheme } from '../ui/theme';

/** Provisorio: la landing todavía no tiene diseño en docs/diseno; usa la marca y los tokens. */
@Component({
  selector: 'lnd-site-header',
  imports: [LucideSun, LucideMoon, LucideMonitor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-border bg-background sticky top-0 z-50 border-b">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <a href="/" aria-label="GERAB, inicio">
          <img src="assets/brand/gerab-horizontal-color.svg" alt="GERAB" class="block h-auto w-60 dark:hidden" />
          <img src="assets/brand/gerab-horizontal-negativo.svg" alt="GERAB" class="hidden h-auto w-60 dark:block" />
        </a>
        <div class="flex items-center gap-2">
          <button type="button" class="flex size-12 items-center justify-center rounded-full" (click)="theme.cycleMode()" [attr.aria-label]="modeLabel()">
            @switch (theme.mode()) {
              @case ('dark') { <svg lucideMoon [size]="20"></svg> }
              @case ('light') { <svg lucideSun [size]="20"></svg> }
              @default { <svg lucideMonitor [size]="20"></svg> }
            }
          </button>
          <a [href]="links.signIn" class="bg-primary text-primary-foreground rounded-full px-5 py-3 font-bold">Ingresar</a>
        </div>
      </div>
    </header>
  `,
})
export class SiteHeader {
  readonly theme = inject(LandingTheme);
  readonly links = APP_LINKS;
  readonly modeLabel = computed(() => {
    const mode = this.theme.mode();
    return `Modo ${mode === 'dark' ? 'noche' : mode === 'light' ? 'claro' : 'del dispositivo'}. Cambiar modo`;
  });
}
