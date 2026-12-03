import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';
import { APP_LINKS } from '../ui/links';

const LINK =
  'text-body text-paper relative rounded-lg px-3 py-2 no-underline opacity-85 transition-opacity hover:opacity-100 after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:bg-alarm after:transition-transform after:duration-300 hover:after:scale-x-100 data-active:opacity-100 data-active:after:scale-x-100 group-data-open/nav:py-3.5 group-data-open/nav:px-0 group-data-open/nav:text-xl group-data-open/nav:after:right-auto group-data-open/nav:after:left-0 group-data-open/nav:after:w-10';

/**
 * Barra de progreso de lectura y navegación: transparente sobre el hero, vidrio al bajar (`data-scrolled`), se esconde
 * al bajar rápido (`data-hidden`) y en el celular se abre como menú (`data-open`). «Ingresar» lleva a la app.
 */
@Component({
  selector: 'lnd-site-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <div class="z-60 h-0.75 pointer-events-none fixed inset-x-0 top-0" aria-hidden="true">
      <i id="progress" class="from-primary to-alarm bg-linear-to-r block h-full w-full origin-left scale-x-0"></i>
    </div>
    <header
      id="nav"
      class="group/nav text-paper data-scrolled:bg-night/70 data-open:bg-night data-hidden:-translate-y-full data-open:backdrop-blur-lg data-scrolled:shadow-sm data-scrolled:backdrop-blur-lg data-scrolled:backdrop-saturate-150 fixed inset-x-0 top-0 z-50 transition duration-300">
      <div [class]="ui.wrap + ' flex h-19 items-center gap-3'">
        <a class="w-33 mr-3 block shrink-0" href="#inicio" aria-label="GERAB, ir al inicio">
          <img
            class="w-33 h-auto"
            src="assets/brand/gerab-horizontal-negativo.svg"
            alt="GERAB Siempre 0-9"
            width="132"
            height="43" />
        </a>
        <button
          id="navToggle"
          type="button"
          class="border-paper/20 text-paper size-11 ml-auto cursor-pointer rounded-lg border bg-transparent lg:hidden"
          aria-expanded="false"
          aria-controls="navLinks"
          aria-label="Abrir menú">
          <span
            class="w-4.5 group-data-open/nav:translate-y-1.5 group-data-open/nav:rotate-45 mx-auto my-1 block h-0.5 bg-current transition-transform"></span>
          <span
            class="w-4.5 group-data-open/nav:opacity-0 mx-auto my-1 block h-0.5 bg-current transition-opacity"></span>
          <span
            class="w-4.5 group-data-open/nav:-translate-y-1.5 group-data-open/nav:-rotate-45 mx-auto my-1 block h-0.5 bg-current transition-transform"></span>
        </button>
        <ul
          id="navLinks"
          class="border-night-line bg-night group-data-open/nav:absolute group-data-open/nav:inset-x-0 group-data-open/nav:top-19 group-data-open/nav:flex group-data-open/nav:flex-col group-data-open/nav:border-b group-data-open/nav:px-4 group-data-open/nav:pt-2 group-data-open/nav:pb-6 m-0 hidden list-none gap-1 p-0 lg:ml-auto lg:flex lg:bg-transparent">
          @for (link of sections; track link.href) {
          <li>
            <a [class]="link_" [href]="link.href">{{ link.label }}</a>
          </li>
          }
          <li class="lg:hidden"><a [class]="link_" [href]="links.signIn">Ingresar a GERAB</a></li>
        </ul>
        <div class="hidden shrink-0 gap-3 lg:flex">
          <a [class]="ui.btnGhost + ' min-h-11 px-4.5 text-body whitespace-nowrap'" [href]="links.signIn">Ingresar</a>
          <a [class]="ui.btn + ' min-h-11 px-4.5 text-body whitespace-nowrap'" href="#contacto">Quiero ser piloto</a>
        </div>
      </div>
    </header>
  `,
})
export class SiteHeader {
  protected readonly ui = UI;
  protected readonly link_ = LINK;
  protected readonly links = APP_LINKS;
  protected readonly sections = [
    { href: '#problema', label: 'El problema' },
    { href: '#como-funciona', label: 'Cómo funciona' },
    { href: '#modulos', label: 'Módulos' },
    { href: '#administracion', label: 'Administración' },
    { href: '#claves', label: 'Claves' },
    { href: '#hoja-de-ruta', label: 'Hoja de ruta' },
    { href: '#preguntas', label: 'Preguntas' },
  ];
}
