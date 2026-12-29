import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { TriageTone } from '../../atoms/triage-chip';

const TONE: Readonly<Record<Exclude<TriageTone, 'transported'>, string>> = {
  red: 'bg-triage-red text-triage-red-foreground',
  yellow: 'bg-triage-yellow text-triage-yellow-foreground',
  green: 'bg-triage-green text-triage-green-foreground',
  black: 'bg-triage-black text-triage-black-foreground',
};

/**
 * El color del triage (lámina VictimasTriage): la caja con el fondo del color, «Color propuesto», el nombre en grande y
 * el motivo. El nombre va siempre: el color nunca solo.
 */
@Component({
  selector: 'app-triage-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '$classes()', role: 'status' },
  template: `
    <span class="text-label uppercase">{{ $caption() }}</span>
    <span class="font-display text-alarm-title font-bold">{{ $color() }}</span>
    @if ($reason()) {
      <span class="text-body">{{ $reason() }}</span>
    }
  `,
})
export class TriageResultComponent {
  readonly $tone = input.required<Exclude<TriageTone, 'transported'>>({ alias: 'tone' });
  /** «Rojo», «Amarillo»… */
  readonly $color = input.required<string>({ alias: 'color' });
  readonly $caption = input('Color propuesto', { alias: 'caption' });
  readonly $reason = input<string | null>(null, { alias: 'reason' });
  protected readonly $classes = computed(() => `${TONE[this.$tone()]} border-border rounded-tile flex flex-col gap-1.5 border p-4`);
}
