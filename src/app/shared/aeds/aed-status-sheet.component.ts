import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { AedMarkComponent, aedMarkState, aedOpenText, ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent } from 'src/ui';
import { AED_ACCESS_LABELS, AED_REPORTABLE, AED_STATUS_LABELS, AedAccess, AedStatus } from './aeds';

export type AedStatusView = Readonly<{
  id: string;
  name: string;
  status: AedStatus;
  statusNote?: string | null;
  openNow: boolean | null;
  access: AedAccess;
  locationDetail: string | null;
  address?: string | null;
  contactPhone: string | null;
  hoursText?: string | null;
  statusChangedAt?: string | null;
  statusChangedBy?: string | null;
}>;
export type AedStatusReport = Readonly<{ aedId: string; aedStatus: AedStatus; note?: string }>;

/**
 * Un desfibrilador (contrato 31) tocado en el mapa o en «Desfibriladores (DEA)»: dónde está, si está abierto ahora, el
 * teléfono del lugar y el cambio de estado («No estaba», «No funcionó» → Fuera de servicio, o Disponible). Desde la
 * tablet (por la cola sin señal), la central o el oficial; con una emergencia queda en su bitácora. Quien la usa
 * guarda el cambio; `saving` deja el botón esperando.
 */
@Component({
  selector: 'app-aed-status-sheet',
  imports: [AedMarkComponent, ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$aed()" [title]="$aed()?.name ?? 'Desfibrilador'" (dismiss)="$dismiss.emit()">
      @if ($aed(); as aed) {
        <div class="flex items-start gap-3">
          <app-aed-mark [state]="state(aed)" [size]="28" />
          <div class="flex flex-col gap-0.5">
            <p class="text-body-lg font-bold">{{ labels[aed.status] }} · {{ openText(aed.openNow) }}</p>
            @if (aed.statusNote) {
              <p class="text-body">{{ aed.statusNote }}</p>
            }
            @if ($since(); as since) {
              <p class="text-body text-muted-foreground">{{ since }}</p>
            }
          </div>
        </div>

        <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          @if (aed.locationDetail) {
            <dt class="text-muted-foreground">Dónde está</dt>
            <dd>{{ aed.locationDetail }}</dd>
          }
          @if (aed.address) {
            <dt class="text-muted-foreground">Dirección</dt>
            <dd>{{ aed.address }}</dd>
          }
          <dt class="text-muted-foreground">Acceso</dt>
          <dd>{{ access[aed.access] }}</dd>
          @if (aed.hoursText) {
            <dt class="text-muted-foreground">Horario</dt>
            <dd class="font-mono">{{ aed.hoursText }}</dd>
          }
          @if (aed.contactPhone) {
            <dt class="text-muted-foreground">Teléfono</dt>
            <dd class="font-mono">{{ aed.contactPhone }}</dd>
          }
        </dl>

        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-2 font-bold">¿Cómo está?</legend>
          @for (status of statuses; track status) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="$status() === status ? 'primary' : 'tonal'" [attr.aria-pressed]="$status() === status" (click)="$status.set(status)">
              <app-aed-mark [state]="status === 'OUT_OF_SERVICE' ? 'OUT' : 'OPEN'" [size]="22" />
              {{ labels[status] }}
            </button>
          }
        </fieldset>

        <app-field label="Nota (opcional)" for="aed-status-note" hint="Por ejemplo: no estaba, sin parches.">
          <input app-input id="aed-status-note" maxlength="300" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [disabled]="!$status()" [loading]="$saving()" (click)="submit()">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AedStatusSheetComponent {
  readonly $aed = input<AedStatusView | null>(null, { alias: 'aed' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $submitted = output<AedStatusReport>({ alias: 'submitted' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly statuses = AED_REPORTABLE;
  protected readonly labels = AED_STATUS_LABELS;
  protected readonly access = AED_ACCESS_LABELS;
  protected readonly state = aedMarkState;
  protected readonly openText = aedOpenText;
  protected readonly $status = signal<AedStatus | null>(null);
  protected readonly $note = signal('');
  protected readonly $since = computed(() => {
    const aed = this.$aed();
    if (!aed?.statusChangedAt) return null;
    const day = new Date(aed.statusChangedAt).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
    return `Desde ${day} ${clockTime(aed.statusChangedAt)}${aed.statusChangedBy ? ` · ${aed.statusChangedBy}` : ''}`;
  });

  constructor() {
    const id = computed(() => this.$aed()?.id);
    effect(() => {
      id();
      this.$status.set(null);
      this.$note.set('');
    });
  }

  protected submit() {
    const aed = this.$aed();
    const status = this.$status();
    if (!aed || !status) return;
    const note = this.$note().trim();
    this.$submitted.emit({ aedId: aed.id, aedStatus: status, ...(note ? { note } : {}) });
  }
}
