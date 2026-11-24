import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent, TacticalMarkComponent } from 'src/ui';
import {
  compassText,
  floorText,
  markTitle,
  TACTICAL_KINDS,
  tacticalSymbol,
  TacticalGeometry,
  TacticalMark,
  TacticalMarkDraft,
  TacticalMarkKind,
  VICTIM_STATUS_LABELS,
  VICTIM_STATUSES,
  VictimStatus,
  WIND_DIRECTIONS,
} from './tactical-map';

/** La marca que se completa: nueva (`mark` null) o una que ya está en el mapa. */
export type TacticalMarkContext = Readonly<{ kind: TacticalMarkKind; geometry: TacticalGeometry; mark: TacticalMark | null }>;

const PLACEHOLDERS: Record<TacticalMarkKind, string> = {
  FIRE: 'Por ejemplo: cocina',
  HAZARD: 'Por ejemplo: cilindros de gas',
  VICTIM: 'Por ejemplo: persona postrada',
  ACCESS: 'Por ejemplo: Q-1 entra por aquí',
  BLOCKED: 'Por ejemplo: calle cortada',
  WATER_SOURCE: 'Por ejemplo: piscina',
  COMMAND_POST: 'Por ejemplo: puesto de comando',
  STAGING: 'Por ejemplo: carros en espera',
  SIDES: 'Por ejemplo: casa de 2 pisos',
  AREA: 'Por ejemplo: zona de exclusión',
  NOTE: 'Lo que quieres que vean todos',
};
/** Tipos que se marcan en un piso. */
const WITH_FLOOR: readonly TacticalMarkKind[] = ['FIRE', 'HAZARD', 'VICTIM', 'ACCESS', 'NOTE'];
const FLOORS = [-2, -1, ...Array.from({ length: 10 }, (_, index) => index)];

/**
 * Una marca del mapa táctico (contrato 32): al crearla, su texto, piso, el estado de la persona o hacia dónde mira el
 * frente (lados A-D); al tocar una que ya está, quién la puso y cuándo, y editarla, moverla o quitarla. Sin permiso o con
 * la emergencia cerrada (`editable` en false), solo se lee. Los textos llevan la ayuda «Sin nombres ni RUT».
 */
@Component({
  selector: 'app-tactical-mark-sheet',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent, TacticalMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$context()" [title]="$title()" [description]="$description()" (dismiss)="$dismiss.emit()">
      @if ($context(); as context) {
        @let mark = context.mark;
        <div class="flex items-center gap-3">
          @if ($symbol(); as symbol) {
            <app-tactical-mark [symbol]="symbol" size="lg" />
          } @else {
            <span class="border-warning text-card-title flex size-11 items-center justify-center rounded-full border-3 font-bold" aria-hidden="true">A</span>
          }
          <p class="text-body text-muted-foreground">{{ info().hint }}</p>
        </div>

        @if ($editable()) {
          @if (context.kind === 'VICTIM') {
            <div class="flex flex-col gap-2">
              <span class="text-body font-bold">Estado de la persona</span>
              <app-segmented label="Estado de la persona" [options]="victimOptions" [value]="$victimStatus()" (valueChange)="$victimStatus.set($event)" />
            </div>
          }
          @if (context.kind === 'SIDES') {
            <fieldset class="flex flex-col gap-2">
              <legend class="text-body mb-2 font-bold">El frente (lado A) mira hacia</legend>
              <div class="flex flex-wrap gap-2">
                @for (direction of directions; track direction.degrees) {
                  <button app-choice-chip [selected]="$bearing() === direction.degrees" (click)="$bearing.set(direction.degrees)">{{ direction.label }}</button>
                }
              </div>
              <p class="text-caption text-muted-foreground">Normalmente, hacia la calle. B, C y D siguen como el reloj.</p>
            </fieldset>
          }
          <app-field [label]="context.kind === 'NOTE' ? 'Texto' : 'Texto (opcional)'" for="tactical-label" hint="Sin nombres ni RUT.">
            <input app-input id="tactical-label" maxlength="60" [placeholder]="placeholder()" [value]="$label()" (input)="$label.set($any($event.target).value)" />
          </app-field>
          @if (withFloor()) {
            <app-field label="Piso (opcional)" for="tactical-floor">
              <select app-select id="tactical-floor" (change)="$floor.set($any($event.target).value)">
                <option value="">Sin piso</option>
                @for (floor of floors; track floor) {
                  <option [value]="floor" [selected]="$floor() === '' + floor">{{ floorName(floor) }}</option>
                }
              </select>
            </app-field>
          }
          <app-field label="Detalle (opcional)" for="tactical-detail" hint="Sin nombres ni RUT.">
            <textarea app-input id="tactical-detail" rows="2" maxlength="280" [value]="$detail()" (input)="$detail.set($any($event.target).value)"></textarea>
          </app-field>
        } @else {
          <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            @if (mark?.label) {
              <dt class="text-muted-foreground">Texto</dt>
              <dd>{{ mark?.label }}</dd>
            }
            @if (mark && floorName(mark.floor); as floor) {
              <dt class="text-muted-foreground">Piso</dt>
              <dd>{{ floor }}</dd>
            }
            @if (mark?.detail) {
              <dt class="text-muted-foreground">Detalle</dt>
              <dd>{{ mark?.detail }}</dd>
            }
            @if (mark?.bearingDegrees !== null && mark?.bearingDegrees !== undefined) {
              <dt class="text-muted-foreground">Frente (A)</dt>
              <dd>Hacia el {{ compass(mark!.bearingDegrees!) }}</dd>
            }
          </dl>
        }
        @if ($error(); as error) {
          <app-notice variant="critical">{{ error }}</app-notice>
        }
        @if (mark && $editable()) {
          <div class="flex flex-wrap gap-2">
            <button app-button type="button" variant="tonal" (click)="$move.emit()">
              <app-icon name="move" [size]="20" />
              Mover
            </button>
            <button app-button type="button" variant="text" class="text-destructive" (click)="$remove.emit(mark)">
              <app-icon name="trash-2" [size]="20" />
              Quitar del mapa
            </button>
          </div>
        }
      }
      <ng-container sheetActions>
        @if ($editable()) {
          <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
          <button app-button type="button" [disabled]="!$valid()" [loading]="$saving()" (click)="submit()">
            <app-icon name="check" [size]="20" />
            Guardar
          </button>
        } @else {
          <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cerrar</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class TacticalMarkSheetComponent {
  readonly $context = input<TacticalMarkContext | null>(null, { alias: 'context' });
  readonly $editable = input(true, { alias: 'editable' });
  readonly $saving = input(false, { alias: 'saving' });
  /** Lo que respondió el backend al guardar, en palabras. */
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $submitted = output<TacticalMarkDraft>({ alias: 'submitted' });
  readonly $remove = output<TacticalMark>({ alias: 'remove' });
  /** Volver al mapa para ubicarla de nuevo. */
  readonly $move = output<void>({ alias: 'move' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly directions = WIND_DIRECTIONS;
  protected readonly floors = FLOORS;
  protected readonly floorName = floorText;
  protected readonly compass = compassText;
  protected readonly victimOptions: SegmentedOption<VictimStatus>[] = VICTIM_STATUSES.map((value) => ({ value, label: VICTIM_STATUS_LABELS[value] }));

  protected readonly $label = signal('');
  protected readonly $detail = signal('');
  protected readonly $floor = signal('');
  protected readonly $victimStatus = signal<VictimStatus>('POSSIBLE');
  protected readonly $bearing = signal(0);
  /** El id de una marca nueva se crea al abrir la hoja: reintentar no la repite. */
  #newId = crypto.randomUUID();

  protected readonly info = computed(() => TACTICAL_KINDS[this.$context()?.kind ?? 'NOTE']);
  protected readonly placeholder = computed(() => PLACEHOLDERS[this.$context()?.kind ?? 'NOTE']);
  protected readonly withFloor = computed(() => WITH_FLOOR.includes(this.$context()?.kind ?? 'NOTE'));
  protected readonly $symbol = computed(() => {
    const context = this.$context();
    return context ? tacticalSymbol(context.kind, context.kind === 'VICTIM' ? this.$victimStatus() : null) : null;
  });
  protected readonly $title = computed(() => {
    const context = this.$context();
    if (!context) return 'Marca';
    return context.mark ? markTitle(context.mark) : `Nueva marca · ${TACTICAL_KINDS[context.kind].label}`;
  });
  protected readonly $description = computed(() => {
    const mark = this.$context()?.mark;
    if (!mark) return null;
    const created = `Marcó ${mark.createdBy ?? 'alguien'} a las ${clockTime(mark.createdAt)}`;
    return mark.updatedAt !== mark.createdAt && mark.updatedBy ? `${created} · cambió ${mark.updatedBy} a las ${clockTime(mark.updatedAt)}` : created;
  });
  protected readonly $valid = computed(() => this.$context()?.kind !== 'NOTE' || !!this.$label().trim());

  constructor() {
    // Al abrir otra marca (o la misma ya movida) se cargan sus datos.
    effect(() => {
      const context = this.$context();
      const mark = context?.mark;
      if (!mark) this.#newId = crypto.randomUUID();
      this.$label.set(mark?.label ?? '');
      this.$detail.set(mark?.detail ?? '');
      this.$floor.set(mark?.floor === null || mark?.floor === undefined ? '' : String(mark.floor));
      this.$victimStatus.set(mark?.victimStatus ?? 'POSSIBLE');
      // Se elige entre 8 rumbos: uno guardado con otro ángulo se muestra en el más cercano.
      this.$bearing.set((Math.round((mark?.bearingDegrees ?? 0) / 45) * 45) % 360);
    });
  }

  protected submit() {
    const context = this.$context();
    if (!context || !this.$valid()) return;
    const floor = this.$floor();
    this.$submitted.emit({
      id: context.mark?.id ?? this.#newId,
      kind: context.kind,
      geometry: context.geometry,
      label: this.$label().trim() || null,
      detail: this.$detail().trim() || null,
      floor: this.withFloor() && floor !== '' ? Number(floor) : null,
      victimStatus: context.kind === 'VICTIM' ? this.$victimStatus() : null,
      bearingDegrees: context.kind === 'SIDES' ? this.$bearing() : null,
      ...(context.mark ? { version: context.mark.version } : {}),
    });
  }
}
