import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CodeComponent, IconComponent, StatusDotComponent, StatusDotState } from '../../atoms';

/**
 * Fila de lista: clave (carro) + título + detalle con punto de estado + chevron.
 * Se aplica sobre <button> o <a> cuando abre algo: <button app-list-row code="B-2" …>.
 */
@Component({
  selector: 'app-list-row, button[app-list-row], a[app-list-row]',
  imports: [CodeComponent, StatusDotComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-border flex min-h-touch w-full items-center gap-2.5 border-t pt-2.5 text-left' },
  template: `
    @if ($code()) {
      <app-code class="min-w-10.5 shrink-0 font-bold whitespace-nowrap">{{ $code() }}</app-code>
    }
    <span class="flex min-w-0 grow flex-col">
      <span class="text-body truncate">{{ $title() }}</span>
      <span class="text-caption text-muted-foreground flex items-center gap-1.5">
        @if ($state()) {
          <app-status-dot [state]="$state()!" />
        }
        <span class="truncate">{{ $detail() }}</span>
      </span>
    </span>
    @if ($chevron()) {
      <app-icon class="text-muted-foreground" name="chevron-right" [size]="18" />
    }
  `,
})
export class ListRowComponent {
  readonly $code = input<string | null>(null, { alias: 'code' });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $detail = input<string>('', { alias: 'detail' });
  readonly $state = input<StatusDotState | null>(null, { alias: 'state' });
  readonly $chevron = input<boolean>(true, { alias: 'chevron' });
}
