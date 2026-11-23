import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../../atoms';

/**
 * El viento sobre el mapa táctico (`tablet-comando-01`): una flecha hacia donde va y el texto con de dónde viene
 * («Viento SO 15 km/h»), que es como lo dice la radio. Sin viento, «Viento sin informar». Es un botón: tocarlo lo
 * informa o lo cambia (`button[app-wind-badge]`).
 */
@Component({
  selector: 'button[app-wind-badge]',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    class:
      'bg-card text-card-foreground border-border min-h-touch flex items-center gap-2 rounded-full border py-1 pr-4 pl-1 shadow focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-default',
  },
  template: `
    <span class="bg-muted flex size-10 items-center justify-center rounded-full" aria-hidden="true">
      @if ($fromDegrees() !== null) {
        <app-icon class="text-info transition-transform" name="navigation-2" [size]="22" [filled]="true" [style.transform]="$rotation()" />
      } @else {
        <app-icon class="text-muted-foreground" name="wind" [size]="22" />
      }
    </span>
    <span class="text-body flex flex-col items-start leading-tight">
      <span class="font-bold">{{ $text() }}</span>
      @if ($detail()) {
        <span class="text-caption text-muted-foreground">{{ $detail() }}</span>
      }
    </span>
  `,
})
export class WindBadgeComponent {
  /** De dónde viene (225 = del suroeste); null sin informar. */
  readonly $fromDegrees = input<number | null>(null, { alias: 'fromDegrees' });
  /** «Viento SO 15 km/h» o «Viento sin informar». */
  readonly $text = input.required<string>({ alias: 'text' });
  /** Quién y a qué hora. */
  readonly $detail = input<string | null>(null, { alias: 'detail' });
  /** La flecha apunta hacia donde va el viento: el contrario de donde viene. */
  protected readonly $rotation = computed(() => `rotate(${((this.$fromDegrees() ?? 0) + 180) % 360}deg)`);
}
