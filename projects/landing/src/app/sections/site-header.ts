import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icon } from '../ui/icon';
import { APP_LINKS } from '../ui/links';
import { LandingTheme } from '../ui/theme';

/** Provisorio: se rediseña cuando llegue el diseño. */
@Component({
  selector: 'lnd-site-header',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-border sticky top-0 z-50 border-b bg-[var(--background)]/80 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <a href="/" class="text-lg font-semibold">Gerab</a>
        <div class="flex items-center gap-3 text-sm">
          <button type="button" class="size-5" (click)="theme.cycleMode()" aria-label="Cambiar modo claro/oscuro">
            <lnd-icon [name]="theme.mode() === 'dark' ? 'moon' : theme.mode() === 'light' ? 'sun' : 'system'" class="size-5" />
          </button>
          <a [href]="links.signIn" class="text-muted-foreground">Ingresar</a>
          <a [href]="links.signUp" class="bg-primary text-primary-foreground rounded-lg px-3 py-1.5">Crear cuenta</a>
        </div>
      </div>
    </header>
  `,
})
export class SiteHeader {
  readonly theme = inject(LandingTheme);
  readonly links = APP_LINKS;
}
