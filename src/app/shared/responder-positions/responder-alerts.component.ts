import { booleanAttribute, ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { ButtonComponent, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { ALERT_KIND_ICONS, ALERT_KIND_LABELS, alertDetail, alertTitle, ResponderAlert } from './responder-positions';
import { ResponderAlertsStore } from './responder-alerts.store';

/**
 * «Alertas del personal» (contrato 58): quien no se mueve y no respondió, quien salió de su sector y los SOS, con
 * «Ver en el mapa», «Declarar MAYDAY» y «Está bien» (con nota). Sin alertas abiertas no ocupa lugar. Usa el
 * `ResponderAlertsStore` de la pantalla.
 */
@Component({
  selector: 'app-responder-alerts',
  imports: [ButtonComponent, IconComponent, NoteSheetComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (store.$open().length) {
      <section class="bg-card border-warning rounded-card flex flex-col gap-2 border-l-4 p-3" aria-labelledby="responder-alerts" aria-live="polite">
        <app-section-label id="responder-alerts">Alertas del personal · {{ store.$open().length }}</app-section-label>
        @for (alert of store.$open(); track alert.id) {
          <article class="border-border flex flex-col gap-2 border-t pt-2 first-of-type:border-t-0 first-of-type:pt-0">
            <div class="flex items-start gap-2">
              <app-icon [name]="icons[alert.kind]" [size]="22" [class]="alert.kind === 'LEFT_SECTOR' ? 'text-warning shrink-0' : 'text-accent shrink-0'" />
              <div class="flex min-w-0 flex-col">
                <span class="text-caption text-muted-foreground font-bold tracking-wide uppercase">{{ labels[alert.kind] }}</span>
                <span class="text-body font-bold">{{ title(alert) }}</span>
                <span class="text-caption text-muted-foreground">{{ detail(alert) }}</span>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              @if ($canLocate() && alert.point) {
                <button app-button type="button" variant="text" (click)="locate.emit(alert)"><app-icon name="map-pin" [size]="18" />Ver en el mapa</button>
              }
              @if ($editable()) {
                @if (alert.kind !== 'SOS') {
                  <button app-button type="button" variant="destructive" [loading]="$busy() === alert.id + ':mayday'" (click)="mayday(alert)"><app-icon name="siren" [size]="18" />Declarar MAYDAY</button>
                }
                <button app-button type="button" variant="outline" (click)="$closing.set(alert)"><app-icon name="check" [size]="18" />Está bien</button>
              }
            </div>
          </article>
        }
      </section>
    }
    <app-note-sheet [request]="$closing() ? closeRequest : null" [busy]="$busy() === $closing()?.id + ':close'" (send)="close($event)" (dismiss)="$closing.set(null)" />
  `,
})
export class ResponderAlertsComponent {
  protected readonly store = inject(ResponderAlertsStore);
  readonly #toast = inject(ToastService);

  /** Muestra «Ver en el mapa» (la pantalla sabe adónde ir). */
  readonly $canLocate = input(false, { alias: 'canLocate', transform: booleanAttribute });
  /** Con la emergencia cerrada, solo se lee. */
  readonly $editable = input(true, { alias: 'editable' });
  readonly locate = output<ResponderAlert>();

  protected readonly icons = ALERT_KIND_ICONS;
  protected readonly labels = ALERT_KIND_LABELS;
  protected readonly $busy = signal<string | null>(null);
  protected readonly $closing = signal<ResponderAlert | null>(null);
  protected readonly closeRequest: NoteSheetRequest = {
    title: 'Está bien',
    description: 'Alguien lo vio o habló con él por radio. La alerta se cierra y queda en la bitácora.',
    label: 'Nota (opcional)',
    hint: 'Por ejemplo: «Habló por radio, está en el carro».',
    confirm: 'Cerrar la alerta',
  };

  protected title(alert: ResponderAlert) {
    return alertTitle(alert, this.store.$now());
  }

  protected detail(alert: ResponderAlert) {
    return alertDetail(alert);
  }

  protected mayday(alert: ResponderAlert) {
    this.$busy.set(`${alert.id}:mayday`);
    this.store
      .mayday(alert)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (result) => this.#toast.show(result.merged ? `${alert.name} ya estaba en un MAYDAY activo: se sumó a ese.` : `MAYDAY declarado · ${alert.name}.`, result.merged ? 'warning' : 'error'),
        error: (error: unknown) => this.#failed(error, 'No se pudo declarar el MAYDAY. Hazlo con «Bombero en peligro».'),
      });
  }

  protected close(note: string | null) {
    const alert = this.$closing();
    if (!alert) return;
    this.$busy.set(`${alert.id}:close`);
    this.store
      .close(alert, note)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.$closing.set(null);
          this.#toast.show(alert.kind === 'SOS' ? 'Alerta cerrada. El MAYDAY sigue activo hasta que lo termines.' : 'Alerta cerrada.', 'success');
        },
        error: (error: unknown) => {
          this.$closing.set(null);
          this.#failed(error, 'No se pudo cerrar la alerta. Intenta de nuevo.');
        },
      });
  }

  #failed(error: unknown, fallback: string) {
    const code = readApiError(error).code;
    if (code === 'ALERT_CLOSED' || code === 'RESPONDER_ALERT_NOT_FOUND') {
      this.#toast.show('Esa alerta ya se cerró.', 'warning');
      this.store.reload();
      return;
    }
    if (code === 'INCIDENT_CLOSED') return this.#toast.show('La emergencia ya terminó.', 'warning');
    this.#toast.show(fallback, 'error');
  }
}
