import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../../atoms/icon';
import { TriageChipComponent, TriageTone } from '../../atoms/triage-chip';

/**
 * Una víctima en la lista del triage (lámina VictimasTriage): el color con su nombre, la etiqueta (T-0054 o V-12) en
 * IBM Plex Mono, el estado y «Por enviar» si sigue en el celular. Se aplica sobre <button> cuando abre sus acciones.
 */
@Component({
  selector: 'app-triage-victim-row, button[app-triage-victim-row]',
  imports: [IconComponent, TriageChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-border flex min-h-touch w-full items-center gap-3 border-t py-2.5 text-left first:border-t-0' },
  template: `
    <app-triage-chip [tone]="$tone()">{{ $color() }}</app-triage-chip>
    <span class="flex min-w-0 grow flex-col">
      <span class="text-body-lg truncate font-mono">{{ $label() }}</span>
      <span class="text-caption text-muted-foreground truncate">{{ $status() }}</span>
    </span>
    @if ($pending()) {
      <span class="text-caption text-warning flex shrink-0 items-center gap-1 font-bold">
        <app-icon name="cloud-off" [size]="16" />
        Por enviar
      </span>
    }
    <app-icon class="text-muted-foreground shrink-0" name="chevron-right" [size]="18" />
  `,
})
export class TriageVictimRowComponent {
  readonly $tone = input.required<TriageTone>({ alias: 'tone' });
  readonly $color = input.required<string>({ alias: 'color' });
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $status = input<string>('', { alias: 'status' });
  readonly $pending = input(false, { alias: 'pending', transform: booleanAttribute });
}
