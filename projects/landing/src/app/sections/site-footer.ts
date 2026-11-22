import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';
import { APP_LINKS } from '../ui/links';

const LINK = 'text-night-muted hover:text-paper no-underline transition-colors';
const TITLE = 'font-mono text-micro text-paper m-0 mb-3 font-normal tracking-wider uppercase';

@Component({
  selector: 'lnd-site-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <footer class="bg-night text-night-muted pt-18 overflow-hidden pb-9">
      <div [class]="ui.wrap">
        <div class="border-night-line grid grid-cols-1 gap-8 border-b pb-12 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sm:col-span-2">
            <a class="w-47.5 block" href="#inicio" aria-label="GERAB, volver al inicio"
              ><img
                class="w-47.5 h-auto"
                src="assets/brand/gerab-horizontal-negativo.svg"
                alt="GERAB Siempre 0-9"
                width="190"
                height="62"
            /></a>
            <p class="mt-4.5 max-w-sm">Gestión de Emergencias, Rescate y Alarmas de Bomberos.</p>
          </div>
          <div>
            <h4 [class]="title">Producto</h4>
            <ul class="m-0 grid list-none gap-2 p-0">
              <li><a [class]="link" href="#como-funciona">Cómo funciona</a></li>
              <li><a [class]="link" href="#modulos">Módulos</a></li>
              <li><a [class]="link" href="#claves">Claves</a></li>
              <li><a [class]="link" href="#hoja-de-ruta">Hoja de ruta</a></li>
              <li><a [class]="link" [href]="links.signIn">Ingresar a GERAB</a></li>
            </ul>
          </div>
          <div>
            <h4 [class]="title">Contacto</h4>
            <ul class="m-0 grid list-none gap-2 p-0">
              <li><a [class]="link" href="mailto:contacto&#64;gerab.cl">contacto&#64;gerab.cl</a></li>
              <li><a [class]="link" href="#contacto">Quiero ser piloto</a></li>
              <li><a [class]="link" href="#preguntas">Preguntas</a></li>
            </ul>
          </div>
        </div>
        <div
          class="font-display text-night-2 group mt-10 mb-2.5 select-none whitespace-nowrap text-6xl font-bold leading-none tracking-wide sm:text-8xl lg:text-9xl"
          aria-hidden="true">
          SIEMPRE <span class="lnd-outline">0-9</span>
        </div>
        <div class="text-micro flex flex-wrap justify-between gap-x-6 gap-y-3 font-mono">
          <span>© {{ year }} GERAB · gerab.cl</span><span>Hecho en Chile</span>
        </div>
      </div>
    </footer>
  `,
})
export class SiteFooter {
  protected readonly ui = UI;
  protected readonly link = LINK;
  protected readonly title = TITLE;
  protected readonly links = APP_LINKS;
  protected readonly year = new Date().getFullYear();
}
