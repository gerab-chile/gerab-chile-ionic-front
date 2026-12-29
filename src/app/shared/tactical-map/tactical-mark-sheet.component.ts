import type { MarkInfo } from 'src/app/shared/task-force/task-force';
import { isAlertableZone } from 'src/app/shared/community-alerts/community-alerts';
import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  CheckboxComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TacticalMarkComponent,
} from 'src/ui';
import type { TriageColor } from 'src/app/core/api/operations/models';
import {
  compassText,
  EVACUATION_IN_CHARGE_LABELS,
  EVACUATION_STATUS_LABELS,
  EvacuationInCharge,
  EvacuationStatus,
  FIRE_FRONT_INTENSITY_LABELS,
  FireFrontIntensity,
  floorText,
  markTitle,
  TACTICAL_KINDS,
  tacticalSymbol,
  TacticalGeometry,
  TacticalMark,
  TacticalMarkDraft,
  TacticalMarkKind,
  TRIAGE_AREA_LABELS,
  VICTIM_STATUS_LABELS,
  VICTIM_STATUSES,
  VictimStatus,
  WATER_SOURCE_KIND_LABELS,
  WaterSourceKind,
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
  REHAB: 'Por ejemplo: plaza de armas',
  SIDES: 'Por ejemplo: casa de 2 pisos',
  AREA: 'Por ejemplo: zona de exclusión',
  NOTE: 'Lo que quieres que vean todos',
  PERIMETER: 'Por ejemplo: perímetro 14:20',
  FIRE_FRONT: 'Por ejemplo: frente norte',
  LOOKOUT: 'Por ejemplo: vigía cerro',
  ESCAPE_ROUTE: 'Por ejemplo: R-1 por el camino',
  SAFETY_ZONE: 'Por ejemplo: Z-1 cancha',
  EVACUATION_ZONE: 'Texto interno (opcional)',
  MEETING_POINT: 'Texto interno (opcional)',
};
const NUMBER_FIELDS = { inputmode: 'numeric', min: 0 } as const;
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
  imports: [ButtonComponent, CheckboxComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent, TacticalMarkComponent],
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

        <!-- Contrato 53: si la zona es de la fuerza de tarea (el área de un sector o la zona de espera), su ficha. -->
        @if ($info(); as zone) {
          <section class="bg-background rounded-tile flex flex-col gap-1.5 p-3" aria-label="Fuerza de tarea">
            <b class="text-body-lg">{{ zone.title }}</b>
            @for (line of zone.lines; track $index) {
              <span class="text-body">{{ line }}</span>
            }
            @if (zone.warning) {
              <app-notice variant="warning" icon="triangle-alert">{{ zone.warning }}</app-notice>
            }
            @if (zone.action) {
              <button app-button type="button" variant="tonal" class="self-start" (click)="$infoAction.emit()"><app-icon name="layers" [size]="18" />{{ zone.action }}</button>
            }
          </section>
        }

        <!-- Contrato 72: avisar a los vecinos de esta zona (o ver el aviso vigente). -->
        @if (mark && $canAlert() && alertable(mark)) {
          <section class="bg-background rounded-tile flex flex-col gap-1.5 p-3" aria-label="Aviso a la comunidad">
            @if ($alertLabel(); as label) {
              <b class="text-body inline-flex items-center gap-1.5"><app-icon name="megaphone" [size]="18" />{{ label }}</b>
            }
            <button app-button type="button" variant="tonal" class="self-start" (click)="$alertAction.emit()">
              <app-icon name="megaphone" [size]="18" />{{ $alertLabel() ? 'Ver el aviso a la comunidad' : 'Avisar a la comunidad' }}
            </button>
          </section>
        }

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
          <!-- Contrato 68: una «Zona» puede ser el área roja, amarilla, verde o negra de víctimas múltiples. -->
          @if (context.kind === 'AREA') {
            <fieldset class="flex flex-col gap-2">
              <legend class="text-body mb-2 font-bold">Color de triage</legend>
              <div class="flex flex-wrap gap-2">
                @for (option of triageOptions; track option.label) {
                  <button app-choice-chip [selected]="$triageColor() === option.value" (click)="$triageColor.set(option.value)">{{ option.label }}</button>
                }
              </div>
              <p class="text-caption text-muted-foreground">Para víctimas múltiples: el área donde se juntan las víctimas de ese color.</p>
            </fieldset>
          }
          @switch (context.kind) {
            @case ('FIRE_FRONT') {
              <div class="flex flex-col gap-2">
                <span class="text-body font-bold">Intensidad</span>
                <app-segmented label="Intensidad del frente" [options]="intensityOptions" [value]="$intensity()" (valueChange)="$intensity.set($event)" />
              </div>
            }
            @case ('LOOKOUT') {
              <app-field label="Canal de radio (opcional)" for="tactical-radio">
                <input app-input mono id="tactical-radio" maxlength="20" autocomplete="off" [value]="$radio()" (input)="$radio.set($any($event.target).value)" />
              </app-field>
            }
            @case ('ESCAPE_ROUTE') {
              <app-field label="Lleva a la zona segura (opcional)" for="tactical-safety-zone">
                <select app-select id="tactical-safety-zone" (change)="$safetyZoneId.set($any($event.target).value)">
                  <option value="">Sin zona elegida</option>
                  @for (zone of $safetyZones(); track zone.id) {
                    <option [value]="zone.id" [selected]="$safetyZoneId() === zone.id">{{ zone.label }}</option>
                  }
                </select>
              </app-field>
            }
            @case ('SAFETY_ZONE') {
              <app-field label="Para cuántas personas (opcional)" for="tactical-capacity">
                <input app-input mono id="tactical-capacity" type="number" [attr.inputmode]="numbers.inputmode" [min]="numbers.min" [value]="$capacity()" (input)="$capacity.set($any($event.target).value)" />
              </app-field>
            }
            @case ('EVACUATION_ZONE') {
              <app-field label="Nombre del sector" for="tactical-place" hint="Se ve en el enlace público. Por ejemplo: Villa Los Robles.">
                <input app-input id="tactical-place" maxlength="80" autocomplete="off" [value]="$placeName()" (input)="$placeName.set($any($event.target).value)" />
              </app-field>
              <div class="flex flex-col gap-2">
                <span class="text-body font-bold">Estado</span>
                <app-segmented label="Estado de la evacuación" [options]="evacuationOptions" [value]="$evacStatus()" (valueChange)="$evacStatus.set($event)" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <app-field label="Viviendas (aprox.)" for="tactical-homes">
                  <input app-input mono id="tactical-homes" type="number" [attr.inputmode]="numbers.inputmode" [min]="numbers.min" [value]="$homes()" (input)="$homes.set($any($event.target).value)" />
                </app-field>
                <app-field label="A cargo" for="tactical-in-charge">
                  <select app-select id="tactical-in-charge" (change)="$inCharge.set($any($event.target).value)">
                    <option value="">Sin definir</option>
                    @for (option of inChargeOptions; track option.value) {
                      <option [value]="option.value" [selected]="$inCharge() === option.value">{{ option.label }}</option>
                    }
                  </select>
                </app-field>
                <app-field label="No quieren salir" for="tactical-refusing">
                  <input app-input mono id="tactical-refusing" type="number" [attr.inputmode]="numbers.inputmode" [min]="numbers.min" [value]="$refusing()" (input)="$refusing.set($any($event.target).value)" />
                </app-field>
                <app-field label="Necesitan ayuda para salir" for="tactical-needs-help">
                  <input app-input mono id="tactical-needs-help" type="number" [attr.inputmode]="numbers.inputmode" [min]="numbers.min" [value]="$needsHelp()" (input)="$needsHelp.set($any($event.target).value)" />
                </app-field>
              </div>
            }
            @case ('MEETING_POINT') {
              <app-field label="Nombre del lugar" for="tactical-place" hint="Se ve en el enlace público. Por ejemplo: Escuela Básica 12.">
                <input app-input id="tactical-place" maxlength="80" autocomplete="off" [value]="$placeName()" (input)="$placeName.set($any($event.target).value)" />
              </app-field>
              <app-field label="Capacidad (opcional)" for="tactical-capacity">
                <input app-input mono id="tactical-capacity" type="number" [attr.inputmode]="numbers.inputmode" [min]="numbers.min" [value]="$capacity()" (input)="$capacity.set($any($event.target).value)" />
              </app-field>
              <app-checkbox [checked]="$shelter()" (checkedChange)="$shelter.set($event)">Es albergue</app-checkbox>
            }
            @case ('WATER_SOURCE') {
              <app-field label="Tipo (opcional)" for="tactical-water-kind">
                <select app-select id="tactical-water-kind" (change)="$waterKind.set($any($event.target).value)">
                  <option value="">Sin tipo</option>
                  @for (option of waterOptions; track option.value) {
                    <option [value]="option.value" [selected]="$waterKind() === option.value">{{ option.label }}</option>
                  }
                </select>
              </app-field>
              <app-checkbox [checked]="$inUse()" (checkedChange)="$inUse.set($event)">Se está usando</app-checkbox>
            }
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
            @if (storedLabel(mark); as label) {
              <dt class="text-muted-foreground">Texto</dt>
              <dd>{{ label }}</dd>
            }
            @if (mark && floorName(mark.floor); as floor) {
              <dt class="text-muted-foreground">Piso</dt>
              <dd>{{ floor }}</dd>
            }
            @if (mark?.detail) {
              <dt class="text-muted-foreground">Detalle</dt>
              <dd>{{ mark?.detail }}</dd>
            }
            @for (line of $readLines(); track line.term) {
              <dt class="text-muted-foreground">{{ line.term }}</dt>
              <dd>{{ line.value }}</dd>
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
  /** Las zonas seguras del mapa, para elegir adónde lleva una ruta de escape (contrato 52). */
  readonly $safetyZones = input<readonly Readonly<{ id: string; label: string }>[]>([], { alias: 'safetyZones' });
  /** La ficha de la fuerza de tarea de esta zona (contrato 53), si la tiene. */
  readonly $info = input<MarkInfo | null>(null, { alias: 'info' });
  readonly $infoAction = output<void>({ alias: 'infoAction' });
  /** Contrato 72: el aviso vigente de esta zona («Aviso: Quédese adentro»), si lo tiene. */
  readonly $alertLabel = input<string | null>(null, { alias: 'alertLabel' });
  /** Quien mira puede avisar a la comunidad. */
  readonly $canAlert = input(false, { alias: 'canAlert' });
  readonly $alertAction = output<void>({ alias: 'alertAction' });
  protected readonly alertable = isAlertableZone;
  readonly $submitted = output<TacticalMarkDraft>({ alias: 'submitted' });
  readonly $remove = output<TacticalMark>({ alias: 'remove' });
  /** Volver al mapa para ubicarla de nuevo. */
  readonly $move = output<void>({ alias: 'move' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly directions = WIND_DIRECTIONS;
  protected readonly storedLabel = storedLabel;
  protected readonly floors = FLOORS;
  protected readonly floorName = floorText;
  protected readonly compass = compassText;
  protected readonly victimOptions: SegmentedOption<VictimStatus>[] = VICTIM_STATUSES.map((value) => ({ value, label: VICTIM_STATUS_LABELS[value] }));
  protected readonly numbers = NUMBER_FIELDS;
  protected readonly intensityOptions: SegmentedOption<FireFrontIntensity>[] = (['LOW', 'MEDIUM', 'HIGH'] as const).map((value) => ({ value, label: FIRE_FRONT_INTENSITY_LABELS[value] }));
  protected readonly evacuationOptions: SegmentedOption<EvacuationStatus>[] = (['PENDING', 'IN_PROGRESS', 'DONE'] as const).map((value) => ({ value, label: EVACUATION_STATUS_LABELS[value] }));
  protected readonly inChargeOptions = (Object.keys(EVACUATION_IN_CHARGE_LABELS) as EvacuationInCharge[]).map((value) => ({ value, label: EVACUATION_IN_CHARGE_LABELS[value] }));
  protected readonly waterOptions = (Object.keys(WATER_SOURCE_KIND_LABELS) as WaterSourceKind[]).map((value) => ({ value, label: WATER_SOURCE_KIND_LABELS[value] }));
  protected readonly triageOptions: readonly Readonly<{ value: TriageColor | null; label: string }>[] = [
    { value: null, label: 'Ninguno' },
    { value: 'RED', label: 'Rojo' },
    { value: 'YELLOW', label: 'Amarillo' },
    { value: 'GREEN', label: 'Verde' },
    { value: 'BLACK', label: 'Negro' },
  ];
  /** Contrato 68: el color de triage de una «Zona». */
  protected readonly $triageColor = signal<TriageColor | null>(null);

  // Contrato 52: los datos propios de las marcas forestales.
  protected readonly $intensity = signal<FireFrontIntensity>('MEDIUM');
  protected readonly $radio = signal('');
  protected readonly $safetyZoneId = signal('');
  protected readonly $capacity = signal('');
  protected readonly $placeName = signal('');
  protected readonly $evacStatus = signal<EvacuationStatus>('PENDING');
  protected readonly $homes = signal('');
  protected readonly $inCharge = signal<EvacuationInCharge | ''>('');
  protected readonly $refusing = signal('');
  protected readonly $needsHelp = signal('');
  protected readonly $shelter = signal(false);
  protected readonly $waterKind = signal<WaterSourceKind | ''>('');
  protected readonly $inUse = signal(false);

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
  protected readonly $valid = computed(() => {
    const kind = this.$context()?.kind;
    if (kind === 'NOTE') return !!this.$label().trim();
    if (kind === 'EVACUATION_ZONE' || kind === 'MEETING_POINT') return !!this.$placeName().trim();
    return true;
  });
  /** Lo propio de una marca forestal, para leerla sin editar. */
  protected readonly $readLines = computed(() => {
    const mark = this.$context()?.mark;
    if (!mark) return [];
    const lines: { term: string; value: string }[] = [];
    if (mark.fireFront) lines.push({ term: 'Intensidad', value: FIRE_FRONT_INTENSITY_LABELS[mark.fireFront.intensity] });
    if (mark.lookout?.radioChannel) lines.push({ term: 'Canal', value: mark.lookout.radioChannel });
    if (mark.escapeRoute?.safetyZoneMarkId) lines.push({ term: 'Lleva a', value: this.$safetyZones().find((z) => z.id === mark.escapeRoute?.safetyZoneMarkId)?.label ?? 'Una zona segura' });
    if (mark.safetyZone?.capacity) lines.push({ term: 'Capacidad', value: `${mark.safetyZone.capacity} personas` });
    if (mark.evacuation) {
      const e = mark.evacuation;
      lines.push({ term: 'Sector', value: e.placeName }, { term: 'Estado', value: EVACUATION_STATUS_LABELS[e.status] });
      if (e.homes) lines.push({ term: 'Viviendas', value: String(e.homes) });
      if (e.inCharge) lines.push({ term: 'A cargo', value: EVACUATION_IN_CHARGE_LABELS[e.inCharge] });
      if (e.refusing) lines.push({ term: 'No quieren salir', value: String(e.refusing) });
      if (e.needsHelp) lines.push({ term: 'Necesitan ayuda', value: String(e.needsHelp) });
    }
    if (mark.meetingPoint) {
      lines.push({ term: 'Lugar', value: mark.meetingPoint.placeName + (mark.meetingPoint.shelter ? ' (albergue)' : '') });
      if (mark.meetingPoint.capacity) lines.push({ term: 'Capacidad', value: `${mark.meetingPoint.capacity} personas` });
    }
    if (mark.kind === 'AREA' && mark.triageColor) lines.push({ term: 'Triage', value: TRIAGE_AREA_LABELS[mark.triageColor] });
    if (mark.waterSource?.kind) lines.push({ term: 'Tipo', value: WATER_SOURCE_KIND_LABELS[mark.waterSource.kind] + (mark.waterSource.inUse ? ' · en uso' : '') });
    return lines;
  });

  constructor() {
    // Al abrir otra marca (o la misma ya movida) se cargan sus datos.
    effect(() => {
      const context = this.$context();
      const mark = context?.mark;
      if (!mark) this.#newId = crypto.randomUUID();
      // Una zona rotulada por la fuerza de tarea («Sector A · 2 unidades») se edita con su nombre real.
      this.$label.set(storedLabel(mark) ?? '');
      this.$detail.set(mark?.detail ?? '');
      this.$floor.set(mark?.floor === null || mark?.floor === undefined ? '' : String(mark.floor));
      this.$victimStatus.set(mark?.victimStatus ?? 'POSSIBLE');
      // Se elige entre 8 rumbos: uno guardado con otro ángulo se muestra en el más cercano.
      this.$bearing.set((Math.round((mark?.bearingDegrees ?? 0) / 45) * 45) % 360);
      this.$intensity.set(mark?.fireFront?.intensity ?? 'MEDIUM');
      this.$radio.set(mark?.lookout?.radioChannel ?? '');
      this.$safetyZoneId.set(mark?.escapeRoute?.safetyZoneMarkId ?? '');
      this.$capacity.set(String(mark?.safetyZone?.capacity ?? mark?.meetingPoint?.capacity ?? ''));
      this.$placeName.set(mark?.evacuation?.placeName ?? mark?.meetingPoint?.placeName ?? '');
      this.$evacStatus.set(mark?.evacuation?.status ?? 'PENDING');
      this.$homes.set(String(mark?.evacuation?.homes ?? ''));
      this.$inCharge.set(mark?.evacuation?.inCharge ?? '');
      this.$refusing.set(String(mark?.evacuation?.refusing ?? ''));
      this.$needsHelp.set(String(mark?.evacuation?.needsHelp ?? ''));
      this.$shelter.set(!!mark?.meetingPoint?.shelter);
      this.$waterKind.set(mark?.waterSource?.kind ?? '');
      this.$inUse.set(!!mark?.waterSource?.inUse);
      this.$triageColor.set(mark?.triageColor ?? null);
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
      ...this.#extras(context.kind),
    });
  }

  /** Lo propio de cada tipo forestal (contrato 52). */
  #extras(kind: TacticalMarkKind) {
    const count = (value: string) => (value.trim() === '' ? null : Math.max(0, Math.round(Number(value))) || 0);
    switch (kind) {
      case 'FIRE_FRONT':
        return { fireFront: { intensity: this.$intensity() } };
      case 'LOOKOUT':
        return { lookout: { radioChannel: this.$radio().trim() || null } };
      case 'ESCAPE_ROUTE':
        return { escapeRoute: { safetyZoneMarkId: this.$safetyZoneId() || null } };
      case 'SAFETY_ZONE':
        return { safetyZone: { capacity: count(this.$capacity()) } };
      case 'EVACUATION_ZONE':
        return {
          evacuation: {
            placeName: this.$placeName().trim(),
            status: this.$evacStatus(),
            homes: count(this.$homes()),
            inCharge: this.$inCharge() || null,
            refusing: count(this.$refusing()),
            needsHelp: count(this.$needsHelp()),
          },
        };
      case 'MEETING_POINT':
        return { meetingPoint: { placeName: this.$placeName().trim(), capacity: count(this.$capacity()), shelter: this.$shelter() } };
      case 'WATER_SOURCE':
        return { waterSource: { kind: this.$waterKind() || null, inUse: this.$inUse() } };
      case 'AREA':
        return { triageColor: this.$triageColor() };
      default:
        return {};
    }
  }
}

/** El nombre guardado de una marca: el de la fuerza de tarea (`storedLabel`) es solo para el mapa. */
function storedLabel(mark: TacticalMark | null | undefined): string | null {
  if (!mark) return null;
  const stored = (mark as TacticalMark & { storedLabel?: string | null }).storedLabel;
  return stored !== undefined ? stored : mark.label;
}
