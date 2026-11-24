import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { CommandRequest, REQUEST_SHORTCUTS, REQUEST_STATUS } from './command-board';

const TONES: Record<string, string> = { warning: 'text-warning', info: 'text-info', success: 'text-success', muted: 'text-muted-foreground' };

/**
 * «Pedir a la central» (columna derecha de `tablet-comando-01`): los atajos del mockup (2ª alarma, otro cuerpo, SAMU,
 * Carabineros, empresas) y «Otro pedido», y abajo cada pedido con su estado (pendiente, recibido, hecho, rechazado) y su
 * hora. El estado va con ícono y texto, nunca solo por color.
 */
@Component({
  selector: 'app-board-requests',
  imports: [ButtonComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <app-section-label>Pedir a la central</app-section-label>
    @if ($editable()) {
      <div class="grid grid-cols-2 gap-2">
        @for (shortcut of shortcuts; track shortcut.key) {
          <button app-button type="button" variant="tonal" (click)="$shortcut.emit(shortcut.key)">{{ shortcut.label }}</button>
        }
        <button app-button type="button" variant="outline" class="col-span-2" (click)="$other.emit()">
          <app-icon name="plus" [size]="18" />
          Otro pedido
        </button>
      </div>
    }
    @if ($requests().length) {
      <ul class="flex flex-col gap-2" aria-label="Pedidos a la central">
        @for (request of $requests(); track request.id) {
          @let status = statuses[request.status];
          <li class="border-border flex items-start gap-2.5 border-b pb-2 last:border-b-0">
            <app-icon [name]="status.icon" [size]="18" [class]="tone(status.tone)" class="mt-0.5" />
            <div class="flex min-w-0 flex-col">
              <span class="text-body font-bold">{{ request.label }}{{ request.detail && request.detail !== request.label ? ' · ' + request.detail : '' }}</span>
              <span class="text-caption text-muted-foreground">
                <b [class]="tone(status.tone)">{{ status.label }}</b>
                · pedido {{ clock(request.requestedAt) }}
                @if (request.handledAt) {
                  · {{ status.label.toLowerCase() }} {{ clock(request.handledAt) }}{{ request.handledBy ? ' por ' + request.handledBy : '' }}
                } @else if (request.acknowledgedAt) {
                  · recibido {{ clock(request.acknowledgedAt) }}
                }
              </span>
              @if (request.note) {
                <span class="text-caption">{{ request.note }}</span>
              }
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class BoardRequestsComponent {
  readonly $requests = input.required<readonly CommandRequest[]>({ alias: 'requests' });
  readonly $editable = input(false, { alias: 'editable' });
  readonly $shortcut = output<string>({ alias: 'shortcut' });
  readonly $other = output<void>({ alias: 'other' });

  protected readonly shortcuts = REQUEST_SHORTCUTS;
  protected readonly statuses = REQUEST_STATUS;
  protected readonly clock = clockTime;

  protected tone(tone: string): string {
    return TONES[tone] ?? '';
  }
}
