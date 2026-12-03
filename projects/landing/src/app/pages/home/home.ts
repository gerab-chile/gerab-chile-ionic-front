import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, DOCUMENT, inject } from '@angular/core';
import { Capacity } from '../../sections/capacity';
import { Codes } from '../../sections/codes';
import { Contact } from '../../sections/contact';
import { Faq } from '../../sections/faq';
import { Hero } from '../../sections/hero';
import { HowItWorks } from '../../sections/how-it-works';
import { Management } from '../../sections/management';
import { Modules } from '../../sections/modules';
import { Origin } from '../../sections/origin';
import { Problem } from '../../sections/problem';
import { Roadmap } from '../../sections/roadmap';
import { SiteFooter } from '../../sections/site-footer';
import { SiteHeader } from '../../sections/site-header';
import { Trust } from '../../sections/trust';
import { startLandingEffects } from '../../ui/effects';

/**
 * Página única de gerab.cl. Se genera como HTML estático en el build (prerender) para SEO; el movimiento y lo
 * interactivo (ui/effects.ts) parten en el navegador. La app vive aparte, en app.gerab.cl.
 */
@Component({
  selector: 'lnd-home',
  imports: [
    SiteHeader,
    Hero,
    Problem,
    HowItWorks,
    Modules,
    Management,
    Codes,
    Capacity,
    Roadmap,
    Trust,
    Origin,
    Faq,
    Contact,
    SiteFooter,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="bg-alarm text-night z-70 sr-only rounded-lg px-4 py-2.5 font-bold no-underline focus:not-sr-only focus:fixed focus:top-3 focus:left-4"
      href="#contenido"
      >Saltar al contenido</a
    >
    <lnd-site-header />
    <main id="contenido">
      <lnd-hero />
      <lnd-problem />
      <lnd-how-it-works />
      <lnd-modules />
      <lnd-management />
      <lnd-codes />
      <lnd-capacity />
      <lnd-roadmap />
      <lnd-trust />
      <lnd-origin />
      <lnd-faq />
      <lnd-contact />
    </main>
    <lnd-site-footer />
  `,
})
export class Home {
  constructor() {
    const doc = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const stop = startLandingEffects(doc);
      destroyRef.onDestroy(stop);
    });
  }
}
