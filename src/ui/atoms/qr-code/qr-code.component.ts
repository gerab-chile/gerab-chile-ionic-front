import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, numberAttribute } from '@angular/core';
import { create } from 'qrcode';
import { BrandComponent } from '../brand';

/** Margen alrededor, en módulos. La norma pide 4; el fondo blanco de la tarjeta suma el resto. */
const QUIET = 2;
/** Las tres marcas de posición miden 7 × 7 módulos. */
const FINDER = 7;
/** El logo tapa hasta un 20 % del lado: con corrección H (30 %) se sigue leyendo. */
const LOGO_SHARE = 0.2;

/**
 * Código QR (librería `qrcode`) con el estilo de GERAB: módulos redondos en `qr-ink`, las tres marcas de las esquinas
 * redondeadas en el rojo GERAB (`qr-accent`) y, con `logo`, el símbolo de GERAB al centro sobre blanco. Siempre sobre
 * `qr-paper`, también en modo noche, para que cualquier cámara lo lea. `label` es lo que lee el lector de pantalla.
 */
@Component({
  selector: 'app-qr-code',
  imports: [BrandComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bg-qr-paper relative inline-block shrink-0 rounded-tile p-2',
    role: 'img',
    '[attr.aria-label]': '$label()',
    '[style.width.px]': '$size()',
    '[style.height.px]': '$size()',
  },
  template: `
    @let qr = $qr();
    <svg [attr.viewBox]="'0 0 ' + qr.size + ' ' + qr.size" class="block size-full" aria-hidden="true">
      <path class="fill-qr-ink" [attr.d]="qr.dots" />
      @for (finder of qr.finders; track $index) {
        <rect class="fill-none stroke-qr-accent" [attr.x]="finder.x + 0.5" [attr.y]="finder.y + 0.5" width="6" height="6" rx="1.8" stroke-width="1" />
        <rect class="fill-qr-accent" [attr.x]="finder.x + 2" [attr.y]="finder.y + 2" width="3" height="3" rx="0.9" />
      }
    </svg>
    @if ($logo()) {
      <span class="bg-qr-paper absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg p-1">
        <app-brand variant="simbolo-color" [height]="$logoSize()" decorative />
      </span>
    }
  `,
})
export class QrCodeComponent {
  readonly $value = input.required<string>({ alias: 'value' });
  readonly $label = input.required<string>({ alias: 'label' });
  /** Lado en px (con el margen blanco). */
  readonly $size = input(200, { alias: 'size', transform: numberAttribute });
  /** El símbolo de GERAB al centro. */
  readonly $logo = input(true, { alias: 'logo', transform: booleanAttribute });

  protected readonly $qr = computed(() => {
    const { modules } = create(this.$value(), { errorCorrectionLevel: this.$logo() ? 'H' : 'M' });
    const n = modules.size;
    const size = n + QUIET * 2;
    // Zona del logo (en módulos), que queda en blanco.
    const hole = this.$logo() ? Math.ceil(n * LOGO_SHARE) + 2 : 0;
    const from = Math.floor((n - hole) / 2);
    const inFinder = (row: number, col: number) =>
      (row < FINDER && col < FINDER) || (row < FINDER && col >= n - FINDER) || (row >= n - FINDER && col < FINDER);
    const inHole = (row: number, col: number) => hole > 0 && row >= from && row < from + hole && col >= from && col < from + hole;
    let dots = '';
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (!modules.get(row, col) || inFinder(row, col) || inHole(row, col)) continue;
        // Un punto de radio 0,45 por módulo (dos arcos).
        const x = col + QUIET + 0.05;
        const y = row + QUIET + 0.5;
        dots += `M${x} ${y}a0.45 0.45 0 1 0 0.9 0a0.45 0.45 0 1 0 -0.9 0z`;
      }
    }
    const finders = [
      { x: QUIET, y: QUIET },
      { x: QUIET + n - FINDER, y: QUIET },
      { x: QUIET, y: QUIET + n - FINDER },
    ];
    return { size, dots, finders };
  });

  /** El símbolo mide un poco menos que el hueco (el resto es margen blanco). */
  protected readonly $logoSize = computed(() => Math.round(this.$size() * LOGO_SHARE * 0.85));
}
