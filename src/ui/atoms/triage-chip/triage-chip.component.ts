import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type TriageTone = 'red' | 'yellow' | 'green' | 'black' | 'transported';

const TONE: Readonly<Record<TriageTone, string>> = {
  red: 'bg-triage-red text-triage-red-foreground',
  yellow: 'bg-triage-yellow text-triage-yellow-foreground',
  green: 'bg-triage-green text-triage-green-foreground',
  black: 'bg-triage-black text-triage-black-foreground border border-border',
  transported: 'bg-triage-transported text-triage-transported-foreground',
};

/**
 * El color del triage con su nombre (lámina VictimasMando: «Rojo», «Amarillo»…). Nunca solo el color: el texto va
 * siempre. Tokens `triage-*`, iguales en claro y noche.
 */
@Component({
  selector: 'app-triage-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()' },
  template: `<ng-content />`,
})
export class TriageChipComponent {
  readonly $tone = input.required<TriageTone>({ alias: 'tone' });
  readonly $size = input<'sm' | 'lg'>('sm', { alias: 'size' });
  protected readonly $classes = computed(
    () =>
      `${TONE[this.$tone()]} inline-flex shrink-0 items-center justify-center rounded-lg font-bold text-center ${this.$size() === 'lg' ? 'min-w-24 px-3 py-2 text-body-lg' : 'min-w-19 px-2 py-1.5 text-micro'}`,
  );
}
