import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Hero } from '../../sections/hero';
import { SiteFooter } from '../../sections/site-footer';
import { SiteHeader } from '../../sections/site-header';

/** Página única de gerab.cl. Se genera como HTML estático en el build (prerender) para SEO. */
@Component({
  selector: 'lnd-home',
  imports: [SiteHeader, Hero, SiteFooter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#inicio" class="sr-only focus:not-sr-only focus:bg-card focus:text-card-foreground focus:fixed focus:top-4 focus:left-4 focus:z-60 focus:rounded-lg focus:px-4 focus:py-2">Saltar al contenido</a>
    <lnd-site-header />
    <main>
      <lnd-hero />
    </main>
    <lnd-site-footer />
  `,
})
export class Home {}
