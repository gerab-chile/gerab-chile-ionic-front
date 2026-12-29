import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { TriageTone } from '../../atoms/triage-chip';

export type TriageCount = Readonly<{ tone: TriageTone; label: string; value: number; detail?: string | null }>;

const TONE: Readonly<Record<TriageTone, string>> = {
  red: 'bg-triage-red text-triage-red-foreground',
  yellow: 'bg-triage-yellow text-triage-yellow-foreground',
  green: 'bg-triage-green text-triage-green-foreground',
  black: 'bg-triage-black text-triage-black-foreground border border-border',
  transported: 'bg-triage-transported text-triage-transported-foreground',
};

/**
 * El conteo del triage (lámina VictimasMando): Rojo, Amarillo, Verde, Negro y Trasladadas, cada uno con su nombre y su
 * cifra en Big Shoulders. En el celular se acomoda en filas.
 */
@Component({
  selector: 'app-triage-counts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid grid-cols-3 gap-2.5 sm:grid-cols-5', role: 'list' },
  template: `
    @for (count of $counts(); track count.label) {
      <div role="listitem" class="rounded-tile flex flex-col gap-1 px-3 py-2.5" [class]="tone[count.tone]" [attr.aria-label]="count.label + ': ' + count.value">
        <span class="text-caption font-bold">{{ count.label }}</span>
        <span class="font-display text-screen-title leading-none font-bold">{{ count.value }}</span>
        @if (count.detail) {
          <span class="text-micro">{{ count.detail }}</span>
        }
      </div>
    }
  `,
})
export class TriageCountsComponent {
  readonly $counts = input.required<readonly TriageCount[]>({ alias: 'counts' });
  protected readonly tone = TONE;
}
