import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Insignia del cuerpo de bomberos. Con `src` muestra la imagen del cuerpo; sin ella, un marcador punteado.
 * GERAB no usa la cruz de Malta ni símbolos institucionales propios: la insignia la aporta cada cuerpo.
 */
@Component({
  selector: 'app-crest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', '[style.width.px]': '$size()', '[style.height.px]': '$size()' },
  template: `
    @if ($src()) {
      <img [src]="$src()" [alt]="'Insignia de ' + $name()" class="size-full rounded-full object-contain" />
    } @else {
      <span
        class="border-inactive bg-card text-muted-foreground flex size-full items-center justify-center rounded-full border-2 border-dashed text-center leading-none font-bold"
        [style.fontSize.px]="$fontSize()"
        role="img"
        [attr.aria-label]="'Insignia de ' + $name()">
        INSIG-<br />NIA
      </span>
    }
  `,
})
export class CrestComponent {
  readonly $src = input<string | null>(null, { alias: 'src' });
  readonly $name = input<string>('el cuerpo', { alias: 'name' });
  readonly $size = input<number>(40, { alias: 'size' });

  protected readonly $fontSize = computed(() => Math.max(7, Math.round(this.$size() * 0.19)));
}
