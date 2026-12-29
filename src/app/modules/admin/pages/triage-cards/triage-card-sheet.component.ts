import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { TRIAGE_COLOR_LABELS, TRIAGE_COLORS, TriageCard } from 'src/app/shared/mass-casualty/mass-casualty';
import { printSheet } from 'src/app/shared/service-record/print-sheet';
import { CrestComponent, QrCodeComponent } from 'src/ui';

/** Ocho tarjetas por hoja (2 × 4): caben en carta y en A4 con los márgenes de `printSheet`. */
const PER_PAGE = 8;

const SWATCH: Readonly<Record<string, string>> = {
  RED: 'bg-triage-red',
  YELLOW: 'bg-triage-yellow',
  GREEN: 'bg-triage-green',
  BLACK: 'bg-triage-black',
};

/**
 * La hoja para imprimir las tarjetas de triage (T-150 · contrato 68): tarjetas recortables en una grilla de 2 × 4 por
 * hoja, cada una con la insignia y el nombre del cuerpo, el QR (`GERAB-T:…`), el número grande en mono y las casillas
 * para marcar el color con su nombre. Tinta sobre papel blanco en claro y en noche. «Generado con GERAB» va al pie de cada
 * hoja (lo pone `printSheet`). No se ve en pantalla: `print()` la copia a un iframe.
 */
@Component({
  selector: 'app-triage-card-sheet',
  imports: [CrestComponent, QrCodeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hidden' },
  template: `
    <div #sheet class="bg-qr-paper text-qr-ink font-sans">
      @for (page of $pages(); track $index; let last = $last) {
        <div class="grid grid-cols-2" [class.break-after-page]="!last">
          @for (card of page; track card.id) {
            <article class="border-print-muted flex h-56 flex-col gap-2 border border-dashed p-3 break-inside-avoid">
              <header class="flex min-w-0 items-center gap-2">
                <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="24" />
                <span class="text-caption truncate font-bold uppercase">{{ $tenantName() }}</span>
              </header>
              <div class="flex min-h-0 grow items-center gap-3">
                <app-qr-code [value]="card.qr" [label]="'Tarjeta de triage ' + card.number" [size]="140" [logo]="false" />
                <div class="flex min-w-0 flex-col gap-1.5">
                  <span class="text-micro text-print-muted uppercase">Tarjeta de triage</span>
                  <span class="text-status-code font-mono font-bold">{{ card.number }}</span>
                  <span class="text-micro text-print-muted">Marca el color</span>
                  <ul class="grid grid-cols-2 gap-x-2 gap-y-1">
                    @for (color of colors; track color) {
                      <li class="text-caption flex items-center gap-1">
                        <span class="border-qr-ink size-4 shrink-0 border-2"></span>
                        <span class="size-2.5 shrink-0 rounded-full" [class]="swatch[color]"></span>
                        {{ labels[color] }}
                      </li>
                    }
                  </ul>
                </div>
              </div>
              <p class="text-micro text-print-muted">Una tarjeta, una víctima. Escanéala al hacer el triage.</p>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class TriageCardSheetComponent {
  readonly #whoami = inject(WhoamiService);

  readonly $cards = input.required<readonly TriageCard[]>({ alias: 'cards' });

  protected readonly colors = TRIAGE_COLORS;
  protected readonly labels = TRIAGE_COLOR_LABELS;
  protected readonly swatch = SWATCH;
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $pages = computed(() => {
    const cards = this.$cards();
    const pages: TriageCard[][] = [];
    for (let i = 0; i < cards.length; i += PER_PAGE) pages.push(cards.slice(i, i + PER_PAGE));
    return pages;
  });
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  /** Con el pie de cada hoja: «Generado con GERAB · impreso el …» y «Página X de Y». */
  print(title: string) {
    printSheet(this.sheet()?.nativeElement, title, { footer: true });
  }
}
