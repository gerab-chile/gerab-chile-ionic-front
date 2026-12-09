import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CHIP_STATES, UI } from '../ui/classes';

/** Portada con brasas, la consola de la central simulando una emergencia y la cinta de claves. */
@Component({
  selector: 'lnd-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section
      id="inicio"
      class="bg-night text-paper min-h-svh pt-26 pb-22 sm:pt-30 relative flex items-center overflow-hidden sm:pb-20"
      aria-labelledby="hero-title">
      <canvas id="embers" class="size-full pointer-events-none absolute inset-0" aria-hidden="true"></canvas>
      <div class="lnd-hero-grid absolute inset-0" aria-hidden="true"></div>
      <div
        class="lnd-hero-glow animate-breathe -right-65 -bottom-105 size-225 pointer-events-none absolute rounded-full"
        aria-hidden="true"></div>
      <div [class]="ui.wrap + ' relative z-10 grid items-center gap-8 lg:grid-cols-2 lg:gap-18'">
        <div class="min-w-0">
          <span [class]="ui.eyebrowDark + ' lnd-fade'">Central de alarmas · Bomberos de Chile</span>
          <h1
            id="hero-title"
            class="font-display mt-5.5 mb-6.5 text-5xl font-bold leading-none sm:text-6xl lg:text-7xl">
            <span class="lnd-line block overflow-hidden pb-1"><span>La central</span></span>
            <span class="lnd-line block overflow-hidden pb-1" style="--d: 0.08s"><span>de alarmas,</span></span>
            <!-- Se escribe, se borra y se vuelve a escribir (ui/effects.ts); sin script o con movimiento reducido, «siempre 0-9.». -->
            <span class="sr-only">siempre 0-9.</span>
            <span
              class="lnd-line min-h-24 sm:min-h-30 lg:min-h-36 block overflow-hidden pb-1"
              style="--d: 0.16s"
              aria-hidden="true"
              ><span
                ><em id="hero-typed" class="text-alarm not-italic" [attr.data-phrases]="phrases">siempre 0-9.</em
                ><i class="animate-blink bg-alarm lg:h-15 ml-1 inline-block h-10 w-1 not-italic sm:h-12"></i></span
            ></span>
          </h1>
          <p [class]="ui.leadDark + ' lnd-fade'" style="--d: 0.35s">
            GERAB une la central, los carros y los voluntarios en una sola emergencia: del llamado al parte, con hora y
            autor en cada paso.
          </p>
          <div class="lnd-fade mt-9 flex flex-wrap gap-3.5" style="--d: 0.5s">
            <a [class]="ui.btn" href="#contacto">
              Quiero ser cuerpo piloto
              <svg
                [class]="ui.btnArrow"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
            <a [class]="ui.btnGhost" href="#como-funciona">Ver cómo funciona</a>
          </div>
          <div
            class="lnd-fade text-caption text-night-muted gap-x-5.5 mt-10 flex flex-wrap items-center gap-y-2.5 font-mono"
            style="--d: 0.65s">
            <span
              ><span class="bg-signal animate-beacon size-2 mr-2 inline-block rounded-full" aria-hidden="true"></span
              >Santiago <span id="clock" class="tabular-nums">--:--:--</span></span
            >
            <span>Siempre 0-9</span>
            <span>Hecho en Chile</span>
          </div>
        </div>

        <div
          id="console"
          class="lnd-console lnd-fade border-paper/10 min-w-0 overflow-hidden rounded-2xl border lg:max-w-none"
          style="--d: 0.8s"
          role="img"
          aria-label="Simulación de la central de alarmas">
          <div
            class="border-paper/10 text-micro text-night-muted flex items-center gap-2.5 border-b px-4 py-3 font-mono">
            <span class="flex gap-1.5" aria-hidden="true"
              ><i class="bg-paper/20 size-2.5 rounded-full"></i><i class="bg-paper/20 size-2.5 rounded-full"></i
              ><i class="bg-paper/20 size-2.5 rounded-full"></i
            ></span>
            <span class="truncate">Central · Cuerpo de Bomberos de Valle Alto</span>
            <span class="text-paper ml-auto inline-flex shrink-0 items-center gap-2"
              ><b class="bg-ember animate-blink size-2 rounded-full" aria-hidden="true"></b>EN VIVO</span
            >
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2">
            <div
              class="lnd-console-map border-paper/10 aspect-16/10 sm:min-h-65 relative border-b sm:aspect-auto sm:border-r sm:border-b-0"
              aria-hidden="true">
              <svg class="size-full absolute inset-0" viewBox="0 0 300 315" preserveAspectRatio="xMidYMid slice">
                <g class="stroke-paper/12 fill-none stroke-6" stroke-linecap="round">
                  <path d="M0 70 H300" />
                  <path d="M0 200 H300" />
                  <path d="M80 0 V315" />
                  <path d="M220 0 V315" />
                </g>
                <g class="stroke-paper/8 fill-none stroke-3" stroke-linecap="round">
                  <path d="M0 135 H300" />
                  <path d="M0 262 H300" />
                  <path d="M150 0 V315" />
                  <path d="M30 0 L300 290" />
                </g>
                <g class="fill-info opacity-75">
                  <circle cx="150" cy="190" r="3" />
                  <circle cx="212" cy="135" r="3" />
                  <circle cx="230" cy="62" r="3" />
                  <circle cx="88" cy="262" r="3" />
                </g>
                <path
                  id="route"
                  class="stroke-alarm animate-dash fill-none stroke-3"
                  stroke-dasharray="6 7"
                  stroke-linecap="round"
                  d="M80 262 V200 H150 V135 H220 V70" />
                <rect class="fill-paper" x="70" y="252" width="20" height="20" rx="4" />
                <text class="fill-night-muted font-mono" font-size="9" x="96" y="282">3ª CÍA.</text>
                <circle class="lnd-ring stroke-ember animate-ring fill-none stroke-2" cx="220" cy="70" r="10" />
                <circle class="fill-ember" cx="220" cy="70" r="7" />
                <text class="fill-night-muted font-mono" font-size="9" x="168" y="52">10-0-1-2</text>
                <g id="truck"><circle class="fill-alarm stroke-night stroke-2" r="8" /></g>
              </svg>
            </div>
            <div class="flex min-w-0 flex-col gap-2.5 p-3.5">
              <div class="flex flex-wrap gap-1.5">
                <span id="cKey" [class]="chips.red">10-0-1-2</span
                ><span id="cPrio" [class]="chips.base">Riesgo vital</span>
              </div>
              <div>
                <div class="font-display text-2xl leading-none">Los Aromos 1450</div>
                <div class="text-micro text-night-muted">Casa de 2 pisos · humo visible</div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <span id="cB3" [class]="chips.base">B-3 · disponible</span
                ><span id="cR1" [class]="chips.base">R-1 · disponible</span>
              </div>
              <ol
                id="log"
                class="text-micro min-h-42.5 sm:min-h-52.5 m-0 flex list-none flex-col gap-1.5 p-0 font-mono leading-snug"
                aria-live="off"></ol>
            </div>
          </div>
        </div>
      </div>
      <a
        class="text-micro text-night-muted bottom-6.5 absolute left-1/2 z-10 hidden -translate-x-1/2 justify-items-center gap-2 font-mono tracking-widest no-underline sm:grid"
        href="#problema"
        aria-label="Bajar al siguiente bloque">
        <i
          class="border-paper/35 after:bg-alarm after:animate-wheel w-5.5 after:h-1.75 after:w-0.75 relative h-9 rounded-xl border-2 after:absolute after:top-1.5 after:left-1/2 after:-ml-0.5 after:rounded-sm"></i>
        BAJA
      </a>
    </section>

    <div
      class="lnd-ticker border-night/20 bg-primary text-primary-foreground overflow-hidden border-y"
      aria-hidden="true">
      <div class="animate-ticker flex w-max">
        @for (round of rounds; track round) { @for (item of ticker; track item[0]) {
        <span
          class="px-6.5 inline-flex items-center gap-3 whitespace-nowrap py-4 font-mono text-sm uppercase tracking-wider"
          ><b class="font-display text-alarm text-2xl tracking-wide">{{ item[0] }}</b> {{ item[1] }}</span
        >
        } }
      </div>
    </div>
  `,
})
export class Hero {
  /** Lo que se escribe después de «La central de alarmas,», en orden. */
  protected readonly phrases = JSON.stringify([
    'siempre 0-9.',
    'del llamado al 6-10.',
    'con hora y autor.',
    'también sin señal.',
  ]);
  protected readonly ui = UI;
  protected readonly chips = CHIP_STATES;
  /** Dos vueltas iguales: la cinta corre hasta la mitad y vuelve a empezar sin salto. */
  protected readonly rounds = [0, 1];
  protected readonly ticker = [
    ['6-3', 'Material mayor en el lugar'],
    ['6-7', 'Situación controlada'],
    ['6-9', 'Material mayor se retira'],
    ['6-10', 'Material mayor en su cuartel'],
    ['0-9', 'En servicio'],
    ['0-8', 'Fuera de servicio'],
    ['7-0', 'Se establece puesto de mando'],
    ['1-2', 'Se solicita ambulancia'],
  ] as const;
}
