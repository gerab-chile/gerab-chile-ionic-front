import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, FieldComponent, FormSheetComponent, HydrantMarkComponent, IconComponent, InputComponent } from 'src/ui';
import { HYDRANT_STATUS_LABELS, HYDRANT_STATUSES, HydrantStatus, inspectedLabel } from './hydrants';

export type HydrantStatusView = Readonly<{
  id: string;
  code: string;
  status: HydrantStatus;
  statusNote: string | null;
  address?: string | null;
  statusChangedAt?: string | null;
  statusChangedBy?: string | null;
  lastInspectedOn?: string | null;
}>;
export type HydrantStatusReport = Readonly<{ hydrantId: string; hydrantStatus: HydrantStatus; note?: string }>;

/**
 * Cambiar la disponibilidad de un grifo (contrato 20): desde la tablet (por la cola sin señal), la central o el oficial,
 * al tocarlo en el mapa o en «Grifos cercanos». Con una emergencia, el cambio queda en su bitácora. Cada estado con su
 * forma y su texto. Quien la usa guarda el cambio; `saving` deja el botón esperando. En la tablet en el lugar, también
 * conecta el carro al grifo (`connectable`).
 */
@Component({
  selector: 'app-hydrant-status-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, HydrantMarkComponent, IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$hydrant()" [title]="'Grifo ' + ($hydrant()?.code ?? '')" (dismiss)="$dismiss.emit()">
      @if ($hydrant(); as hydrant) {
        <div class="flex items-start gap-3">
          <app-hydrant-mark [status]="hydrant.status" [size]="28" />
          <div class="flex flex-col gap-0.5">
            <p class="text-body-lg font-bold">{{ labels[hydrant.status] }}{{ hydrant.statusNote ? ' · ' + hydrant.statusNote : '' }}</p>
            @if ($since(); as since) {
              <p class="text-body text-muted-foreground">{{ since }}</p>
            }
            @if (hydrant.address) {
              <p class="text-body text-muted-foreground">{{ hydrant.address }}</p>
            }
          </div>
        </div>

        @if ($connectable() && $connected()) {
          <button app-button type="button" size="lg" variant="outline" (click)="$disconnect.emit()">
            <app-icon name="unplug" [size]="22" />
            Desconectar de este grifo
          </button>
        } @else if ($connectable()) {
          <button app-button type="button" size="lg" (click)="$connect.emit(hydrant)">
            <app-icon name="plug" [size]="22" />
            {{ hydrant.status === 'NO_PRESSURE' || hydrant.status === 'OUT_OF_SERVICE' ? 'Conectar igual a este grifo' : 'Conectar a este grifo' }}
          </button>
        }

        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-2 font-bold">¿Cómo está?</legend>
          @for (status of statuses; track status) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="$status() === status ? 'primary' : 'tonal'" [attr.aria-pressed]="$status() === status" (click)="$status.set(status)">
              <app-hydrant-mark [status]="status" [size]="22" />
              {{ labels[status] }}
            </button>
          }
        </fieldset>

        <app-field label="Nota (opcional)" for="unit-hydrant-note" hint="Por ejemplo: tapa trabada.">
          <input app-input id="unit-hydrant-note" maxlength="300" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [disabled]="!$status()" [loading]="$saving()" (click)="submit()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class HydrantStatusSheetComponent {
  readonly $hydrant = input<HydrantStatusView | null>(null, { alias: 'hydrant' });
  readonly $saving = input(false, { alias: 'saving' });
  /** La tablet en el lugar: «Conectar a este grifo» (el evento «Conectado a grifo»), además del estado. */
  readonly $connectable = input(false, { alias: 'connectable' });
  readonly $connect = output<HydrantStatusView>({ alias: 'connect' });
  /** El carro ya está conectado a este grifo (contrato 21): «Desconectar» en vez de «Conectar». */
  readonly $connected = input(false, { alias: 'connected' });
  readonly $disconnect = output<void>({ alias: 'disconnect' });
  readonly $submitted = output<HydrantStatusReport>({ alias: 'submitted' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly statuses = HYDRANT_STATUSES;
  protected readonly labels = HYDRANT_STATUS_LABELS;
  protected readonly $status = signal<HydrantStatus | null>(null);
  protected readonly $note = signal('');
  protected readonly $since = computed(() => {
    const hydrant = this.$hydrant();
    if (!hydrant) return null;
    if (hydrant.statusChangedAt) {
      const day = new Date(hydrant.statusChangedAt).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
      return `Desde ${day} ${clockTime(hydrant.statusChangedAt)}${hydrant.statusChangedBy ? ` · ${hydrant.statusChangedBy}` : ''}`;
    }
    const inspected = inspectedLabel(hydrant.lastInspectedOn ?? null);
    return inspected ? `Revisado el ${inspected}` : null;
  });

  constructor() {
    // Cada grifo parte en blanco (la lista se refresca mientras la hoja está abierta: solo cuenta el id).
    const id = computed(() => this.$hydrant()?.id);
    effect(() => {
      id();
      this.$status.set(null);
      this.$note.set('');
    });
  }

  protected submit() {
    const hydrant = this.$hydrant();
    const status = this.$status();
    if (!hydrant || !status) return;
    const note = this.$note().trim();
    this.$submitted.emit({ hydrantId: hydrant.id, hydrantStatus: status, ...(note ? { note } : {}) });
  }
}
