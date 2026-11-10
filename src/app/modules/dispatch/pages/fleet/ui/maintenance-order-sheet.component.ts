import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent } from 'src/ui';
import { MaintenanceOrder, MaintenanceOrderInput, MaintenancePriority } from '../../../data-access';

export type OrderSheet = Readonly<{ mode: 'create'; vehicleCode: string } | { mode: 'close'; order: MaintenanceOrder }>;

const PRIORITIES: readonly Readonly<{ value: MaintenancePriority; label: string }>[] = [
  { value: 'LOW', label: 'Baja' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'Alta' },
];

/**
 * Orden de mantención (contrato 12): crear una a mano (título, detalle, prioridad, si saca el carro de servicio y si es
 * programada a ciertos km o fecha) o cerrarla con el taller y una nota.
 */
@Component({
  selector: 'app-maintenance-order-sheet',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let sheet = $sheet();
    <app-form-sheet [open]="!!sheet" [title]="$title()" [description]="$description()" (dismiss)="$dismiss.emit()">
      @if (sheet?.mode === 'create') {
        <app-field label="Qué hay que hacer" for="order-title">
          <input app-input id="order-title" maxlength="120" [value]="$title2()" (input)="$title2.set($any($event.target).value)" />
        </app-field>
        <app-field label="Detalle (opcional)" for="order-description">
          <textarea app-input id="order-description" rows="3" maxlength="1000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body text-muted-foreground pb-2 font-medium">Prioridad</legend>
          <div class="flex gap-2">
            @for (priority of priorities; track priority.value) {
              <button app-choice-chip type="button" [selected]="$priority() === priority.value" (click)="$priority.set(priority.value)">{{ priority.label }}</button>
            }
          </div>
        </fieldset>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Programada a los km (opcional)" for="order-km">
            <input app-input mono id="order-km" inputmode="numeric" maxlength="7" [value]="$km()" (input)="$km.set($any($event.target).value)" />
          </app-field>
          <app-field label="O en la fecha (opcional)" for="order-date">
            <input app-input id="order-date" type="date" [value]="$date()" (input)="$date.set($any($event.target).value)" />
          </app-field>
        </div>
        <label class="text-body flex min-h-touch items-center gap-3">
          <input type="checkbox" class="size-5" [checked]="$out()" (change)="$out.set($any($event.target).checked)" />
          Saca el carro de servicio: no se ofrece en el despacho hasta cerrar la orden
        </label>
      } @else {
        <app-field label="Taller (opcional)" for="order-shop">
          <input app-input id="order-shop" maxlength="120" [value]="$title2()" (input)="$title2.set($any($event.target).value)" />
        </app-field>
        <app-field label="Qué se hizo (opcional)" for="order-note">
          <textarea app-input id="order-note" rows="3" maxlength="1000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
        </app-field>
        @if (sheet?.mode === 'close' && $closingOrder()?.takesOutOfService) {
          <app-notice variant="info">Al cerrarla, el carro vuelve al servicio si no tiene otra orden que lo saque.</app-notice>
        }
      }
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        @if (sheet?.mode === 'create') {
          <button app-button type="button" [loading]="$saving()" [disabled]="!$title2().trim() || ($km() !== '' && !$kmValid())" (click)="create()">Crear orden</button>
        } @else {
          <button app-button type="button" variant="success" [loading]="$saving()" (click)="close()">Cerrar orden</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class MaintenanceOrderSheetComponent {
  readonly $sheet = input<OrderSheet | null>(null, { alias: 'sheet' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $created = output<MaintenanceOrderInput>({ alias: 'created' });
  readonly $closed = output<{ shop?: string; note?: string }>({ alias: 'closed' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly priorities = PRIORITIES;
  /** El título de la orden o el taller, según el modo. */
  protected readonly $title2 = signal('');
  protected readonly $text = signal('');
  protected readonly $priority = signal<MaintenancePriority>('NORMAL');
  protected readonly $km = signal('');
  protected readonly $date = signal('');
  protected readonly $out = signal(false);
  protected readonly $kmValid = computed(() => /^\d{1,7}$/.test(this.$km().replace(/\./g, '')));
  protected readonly $closingOrder = computed(() => {
    const sheet = this.$sheet();
    return sheet?.mode === 'close' ? sheet.order : null;
  });
  protected readonly $title = computed(() => (this.$sheet()?.mode === 'close' ? 'Cerrar la orden' : 'Nueva orden de mantención'));
  protected readonly $description = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return null;
    return sheet.mode === 'create' ? `Para ${sheet.vehicleCode}.` : sheet.order.title;
  });

  constructor() {
    effect(() => {
      this.$sheet();
      this.$title2.set('');
      this.$text.set('');
      this.$priority.set('NORMAL');
      this.$km.set('');
      this.$date.set('');
      this.$out.set(false);
    });
  }

  protected create() {
    const km = this.$km().replace(/\./g, '');
    const text = this.$text().trim();
    this.$created.emit({
      title: this.$title2().trim(),
      priority: this.$priority(),
      takesOutOfService: this.$out(),
      ...(text ? { description: text } : {}),
      ...(km ? { dueKm: Number(km) } : {}),
      ...(this.$date() ? { dueOn: this.$date() } : {}),
    });
  }

  protected close() {
    const shop = this.$title2().trim();
    const note = this.$text().trim();
    this.$closed.emit({ ...(shop ? { shop } : {}), ...(note ? { note } : {}) });
  }
}
