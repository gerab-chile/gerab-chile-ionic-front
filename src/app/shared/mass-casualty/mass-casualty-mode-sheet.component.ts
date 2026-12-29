import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, ToastService } from 'src/ui';
import { MassCasualtyMode } from './mass-casualty';
import { MassCasualtyApi } from './mass-casualty.api';
import { MassCasualtyStore } from './mass-casualty.store';

/**
 * Activar o desactivar el modo víctimas múltiples (contrato 68) con una nota opcional: la central, el mando y la tablet
 * de mando. Al activar le llega el aviso a quien está en la emergencia; al desactivar no se borra nada. La nota queda
 * lista para escribir y Enter confirma. Si la pantalla tiene un `MassCasualtyStore` de esa emergencia, lo actualiza.
 */
@Component({
  selector: 'app-mass-casualty-mode-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet
      [open]="$open()"
      [title]="$active() ? 'Desactivar víctimas múltiples' : 'Activar víctimas múltiples'"
      [description]="
        $active()
          ? 'Las víctimas, sus colores y los traslados quedan guardados. El triage nuevo deja de entrar.'
          : 'Avisa a la tripulación de los carros, a la asistencia sin carro y a quien respondió «Voy»: abren el triage START en su celular.'
      "
      (dismiss)="$dismiss.emit()">
      <app-field label="Nota (opcional)" for="mass-casualty-mode-note" [hint]="$active() ? 'Por ejemplo: todas trasladadas.' : 'Por ejemplo: choque de bus, unas 15 víctimas.'">
        <input app-input id="mass-casualty-mode-note" maxlength="280" autocomplete="off" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      @if ($error(); as error) {
        <app-notice variant="critical">{{ error }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [variant]="$active() ? 'destructive' : 'primary'" [loading]="$busy()" (click)="confirm()">
          <app-icon [name]="$active() ? 'x' : 'ambulance'" [size]="20" />
          {{ $active() ? 'Desactivar' : 'Activar' }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MassCasualtyModeSheetComponent {
  readonly #api = inject(MassCasualtyApi);
  readonly #store = inject(MassCasualtyStore, { optional: true });
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** El modo como está ahora: la hoja ofrece lo contrario. */
  readonly $active = input(false, { alias: 'active' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $changed = output<MassCasualtyMode>({ alias: 'changed' });

  protected readonly $note = signal('');
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$note.set('');
      this.$error.set(null);
    });
  }

  protected confirm() {
    if (this.$busy()) return;
    const active = !this.$active();
    const note = this.$note().trim() || null;
    const id = this.$incidentId();
    const request: Observable<MassCasualtyMode> = this.#store?.incidentId() === id ? this.#store.setMode(active, note) : this.#api.setMode(id, active, note);
    this.$busy.set(true);
    this.$error.set(null);
    request.subscribe({
      next: (mode) => {
        this.$busy.set(false);
        this.#toast.show(active ? 'Víctimas múltiples activado. Se avisó a quien está en la emergencia.' : 'Víctimas múltiples desactivado. Los datos quedan guardados.', 'success');
        this.$changed.emit(mode);
        this.$dismiss.emit();
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        const { status, code } = readApiError(error);
        this.$error.set(
          status === 0
            ? 'No hay conexión. Vuelve a intentarlo cuando vuelva la señal.'
            : code === 'INCIDENT_CLOSED'
              ? 'La emergencia ya está cerrada: el modo no cambia.'
              : status === 403
                ? 'No tienes permiso para cambiar este modo. Lo cambian la central y quien tiene el mando.'
                : 'No se pudo cambiar el modo. Vuelve a intentarlo.',
        );
      },
    });
  }
}
