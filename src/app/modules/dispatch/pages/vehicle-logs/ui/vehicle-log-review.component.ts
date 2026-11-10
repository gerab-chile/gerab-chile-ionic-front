import { booleanAttribute, ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, InputComponent, NoticeComponent } from 'src/ui';

export type VehicleLogReview = Readonly<{ action: 'approve'; note: string | null } | { action: 'return'; reason: string }>;

/**
 * Validar una bitácora por validar (contrato 11, `approve-vehicle-log`): «Aprobar» (con una nota opcional) o «Devolver
 * con observaciones» (el motivo es obligatorio y lo ve la tripulación en la tablet). Lo usan el celular del oficial y
 * la central.
 */
@Component({
  selector: 'app-vehicle-log-review',
  imports: [ButtonComponent, FieldComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @if ($mode() === 'return') {
      <app-field label="Qué hay que corregir" for="review-reason" hint="La tripulación lo ve en la tablet al volver a cerrar.">
        <textarea app-input id="review-reason" rows="3" maxlength="500" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
      </app-field>
    } @else if ($mode() === 'note') {
      <app-field label="Nota de la aprobación (opcional)" for="review-note">
        <input app-input id="review-note" maxlength="500" [value]="$text()" (input)="$text.set($any($event.target).value)" />
      </app-field>
    }
    @if ($error()) {
      <app-notice variant="critical">{{ $error() }}</app-notice>
    }
    <div class="flex flex-wrap gap-2" [class.flex-col]="$stacked()">
      @switch ($mode()) {
        @case ('return') {
          <button app-button variant="outline" type="button" [disabled]="$saving()" (click)="$mode.set('idle')">Cancelar</button>
          <button app-button variant="destructive" type="button" [loading]="$saving()" [disabled]="!$text().trim()" (click)="submitReturn()">Devolver</button>
        }
        @case ('note') {
          <button app-button variant="outline" type="button" [disabled]="$saving()" (click)="$mode.set('idle')">Cancelar</button>
          <button app-button variant="success" type="button" [loading]="$saving()" (click)="approve()">Aprobar</button>
        }
        @default {
          <button app-button variant="success" type="button" [size]="$stacked() ? 'lg' : 'md'" [loading]="$saving()" (click)="approve()">Aprobar</button>
          <button app-button variant="tonal" type="button" [size]="$stacked() ? 'lg' : 'md'" [disabled]="$saving()" (click)="open('return')">Devolver con observaciones</button>
          <button app-button variant="text" type="button" [disabled]="$saving()" (click)="open('note')">Aprobar con una nota</button>
        }
      }
    </div>
  `,
})
export class VehicleLogReviewComponent {
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  /** En el celular, botones a lo ancho y uno bajo otro. */
  readonly $stacked = input(false, { alias: 'stacked', transform: booleanAttribute });
  /** Cambia con cada bitácora: vuelve al inicio. */
  readonly $logId = input<string | null>(null, { alias: 'logId' });
  readonly $reviewed = output<VehicleLogReview>({ alias: 'reviewed' });

  protected readonly $mode = signal<'idle' | 'return' | 'note'>('idle');
  protected readonly $text = signal('');
  protected readonly $note = computed(() => (this.$mode() === 'note' ? this.$text().trim() || null : null));

  constructor() {
    effect(() => {
      this.$logId();
      this.$mode.set('idle');
      this.$text.set('');
    });
  }

  protected open(mode: 'return' | 'note') {
    this.$text.set('');
    this.$mode.set(mode);
  }

  protected approve() {
    this.$reviewed.emit({ action: 'approve', note: this.$note() });
  }

  protected submitReturn() {
    this.$reviewed.emit({ action: 'return', reason: this.$text().trim() });
  }
}

/** El error de aprobar o devolver, en palabras. `taken`: otro oficial llegó antes (hay que recargar). */
export function reviewError(error: unknown): { text: string; taken: boolean } {
  const { code, details, status } = readApiError(error);
  if (code === 'VEHICLE_LOG_NOT_PENDING') {
    const who = typeof details['by'] === 'string' ? details['by'] : 'otro oficial';
    const at = typeof details['at'] === 'string' ? ` a las ${new Date(details['at']).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}` : '';
    return { text: `${details['status'] === 'APPROVED' ? 'Ya la aprobó' : 'Ya la devolvió'} ${who}${at}.`, taken: true };
  }
  if (status === 403) return { text: 'Tu cuenta no tiene permiso para validar bitácoras.', taken: false };
  if (code === 'INVALID_OCCURRED_AT') return { text: 'La hora del equipo no calza. Revisa la fecha y hora.', taken: false };
  return { text: status === 0 ? 'No hay conexión. Vuelve a intentarlo al recuperarla.' : 'No se pudo guardar. Vuelve a intentarlo.', taken: false };
}
