import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { eraCalc, minutesText, openEntryOf, Personnel, PersonnelPerson } from 'src/app/shared/personnel';
import { ButtonComponent, ChoiceChipComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent } from 'src/ui';
import {
  Mayday,
  MAYDAY_ACCESSES,
  MAYDAY_FLOORS,
  MAYDAY_OUTCOMES,
  MAYDAY_SECTORS,
  MAYDAY_SITUATIONS,
  MaydayEventInput,
  MaydayFields,
  maydayElapsed,
  MaydayOutcome,
  maydayWho,
  OUTCOME_LABELS,
} from './mayday';

/** Un carro que se puede enviar al rescate: primero los que tienen la tarea «Equipo de rescate». */
export type RescueUnit = Readonly<{ dispatchId: string; vehicleCode: string; rapid: boolean; task: string | null }>;

type Candidate = Readonly<{ firefighterId: string; name: string; vehicleCode: string | null }>;
type TextField = 'access' | 'floor' | 'note';

/**
 * Seguimiento de un MAYDAY (contrato 36): se abre ya declarado y cada toque se registra en el acto, sin «Guardar»:
 * - quién (con su último dato y la ERA del contrato 35), o «no sé quién»;
 * - qué pasa, dónde (acceso, piso, lado) y una nota (se registran con Enter o al salir del campo);
 * - «Ubicado» por persona;
 * - solo el mando (`canCommand`): enviar al equipo de rescate (primero el designado) y «Terminó».
 * Lo que se toca sale por `send`.
 */
@Component({
  selector: 'app-mayday-sheet',
  imports: [ButtonComponent, ChoiceChipComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$mayday()" [title]="$title()" [description]="$description()" (dismiss)="$dismiss.emit()">
      @if ($mayday(); as mayday) {
        @let active = mayday.status === 'ACTIVE' && $editable();
        @if (mayday.status !== 'ACTIVE') {
          <app-notice variant="success" icon="circle-check" [title]="'Terminó a las ' + clock(mayday.resolvedAt!) + ' · ' + resolvedText(mayday)">
            {{ mayday.resolvedBy ? 'Lo cerró ' + mayday.resolvedBy + '.' : '' }} {{ mayday.note ?? '' }}
          </app-notice>
        } @else {
          <p class="text-body-lg inline-flex items-center gap-2 font-bold"><app-icon name="radio" [size]="20" />Silencio radial: solo tráfico de emergencia.</p>
        }

        <!-- Equipo de rescate -->
        <section class="flex flex-col gap-2" aria-labelledby="mayday-rescue">
          <app-section-label id="mayday-rescue">Equipo de rescate</app-section-label>
          @for (rescue of mayday.rescue; track rescue.dispatchId) {
            <p class="text-body inline-flex items-center gap-2"><app-icon name="life-buoy" [size]="18" /><b class="font-mono">{{ rescue.vehicleCode }}</b> enviado a las {{ clock(rescue.sentAt) }}{{ rescue.sentBy ? ' por ' + rescue.sentBy : '' }}</p>
          } @empty {
            <p class="text-body text-accent inline-flex items-center gap-2 font-bold"><app-icon name="triangle-alert" [size]="18" />Sin equipo de rescate enviado.</p>
          }
          @if (active && $canCommand()) {
            <div class="flex flex-wrap gap-2">
              @for (unit of $units(); track unit.dispatchId) {
                <button app-button type="button" [variant]="unit.rapid ? 'primary' : 'tonal'" (click)="sendRescue(mayday, unit.dispatchId)">
                  <app-icon name="life-buoy" [size]="20" />
                  Enviar {{ unit.vehicleCode }}{{ unit.rapid ? ' · equipo de rescate' : '' }}
                </button>
              } @empty {
                @if (!mayday.rescue.length) {
                  <p class="text-body text-muted-foreground">No hay otro carro en la emergencia para enviar.</p>
                }
              }
            </div>
          } @else if (active && !mayday.rescue.length) {
            <p class="text-body text-muted-foreground">El mando envía al equipo de rescate.</p>
          }
        </section>

        <!-- Quién -->
        <section class="flex flex-col gap-2" aria-labelledby="mayday-who">
          <app-section-label id="mayday-who">Quién</app-section-label>
          @for (person of mayday.people; track person.firefighterId) {
            <div class="bg-background border-accent rounded-tile flex flex-col gap-2 border p-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body-lg grow font-bold">{{ person.name }}{{ person.vehicleCode ? ' (' + person.vehicleCode + ')' : '' }}</span>
                @if (person.located) {
                  <span class="text-body text-success inline-flex items-center gap-1 font-bold"><app-icon name="map-pin" [size]="16" />Ubicado {{ clock(person.locatedAt!) }}</span>
                } @else if (active) {
                  <button app-button type="button" variant="success" (click)="locate(mayday, person.firefighterId)"><app-icon name="map-pin" [size]="18" />Ubicado</button>
                }
              </div>
              @if (lastData(person.firefighterId); as data) {
                <span class="text-body text-muted-foreground">{{ data }}</span>
              }
              @if (active) {
                <button app-button type="button" variant="text" class="self-start" (click)="removePerson(mayday, person.firefighterId)">Quitar (se marcó por error)</button>
              }
            </div>
          }
          <!-- Contrato 53: una unidad externa en peligro, por su sigla. -->
          @for (unit of mayday.externalUnits; track unit.externalUnitId) {
            <div class="bg-background border-accent rounded-tile flex flex-wrap items-center gap-2 border p-3">
              <span class="text-body-lg grow font-mono font-bold">{{ unit.callSign }}</span>
              <span class="text-body text-muted-foreground">Unidad externa · desde {{ clock(unit.addedAt) }}</span>
            </div>
          }
          @if (active) {
            @if ($externalCandidates().length) {
              <div class="flex flex-wrap gap-2" aria-label="Unidades externas en zona">
                @for (unit of $externalCandidates(); track unit.externalUnitId) {
                  <button app-choice-chip (click)="addExternal(mayday, unit.externalUnitId)">
                    <app-icon name="plus" [size]="16" /><span class="font-mono">{{ unit.callSign }}</span>
                  </button>
                }
              </div>
            }
            @if ($candidates().length) {
              <div class="flex flex-wrap gap-2">
                @for (person of $candidates(); track person.firefighterId) {
                  <button app-choice-chip (click)="addPerson(mayday, person.firefighterId)">
                    <app-icon name="plus" [size]="16" />{{ person.name }}{{ person.vehicleCode ? ' · ' + person.vehicleCode : '' }}
                  </button>
                }
              </div>
            }
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-body">Sin identificar:</span>
              @for (count of [0, 1, 2, 3]; track count) {
                <button app-choice-chip [selected]="mayday.unknownCount === count" (click)="update(mayday, { unknownCount: count })">{{ count }}</button>
              }
            </div>
            @if (!mayday.people.length && !mayday.locatedAt) {
              <button app-button type="button" variant="success" class="self-start" (click)="locate(mayday, null)"><app-icon name="map-pin" [size]="18" />Ubicado</button>
            }
          }
        </section>

        <!-- Qué pasa -->
        <fieldset class="flex flex-col gap-2" [disabled]="!active">
          <legend class="mb-1"><app-section-label>Qué pasa</app-section-label></legend>
          <div class="flex flex-wrap gap-2">
            @for (item of situations; track item.situation) {
              <button app-choice-chip [selected]="mayday.situation === item.situation" (click)="update(mayday, { situation: mayday.situation === item.situation ? null : item.situation })">
                <app-icon [name]="item.icon" [size]="16" />{{ item.label }}
              </button>
            }
          </div>
        </fieldset>

        <!-- Dónde -->
        <fieldset class="flex flex-col gap-2" [disabled]="!active">
          <legend class="mb-1"><app-section-label>Dónde</app-section-label></legend>
          <div class="flex flex-wrap gap-2">
            @for (access of accesses; track access) {
              <button app-choice-chip [selected]="same(mayday.access, access)" (click)="update(mayday, { access: same(mayday.access, access) ? null : access })">{{ access }}</button>
            }
          </div>
          <input app-input id="mayday-access" maxlength="40" enterkeyhint="done" aria-label="Otro acceso" placeholder="Otro acceso: ventana lado C…" [value]="isChip(accesses, mayday.access) ? '' : (mayday.access ?? '')" (change)="saveText(mayday, 'access', $event)" (keydown.enter)="$event.preventDefault(); blur($event)" />
          <div class="flex flex-wrap gap-2">
            @for (floor of floors; track floor) {
              <button app-choice-chip [selected]="same(mayday.floor, floor)" (click)="update(mayday, { floor: same(mayday.floor, floor) ? null : floor })">{{ floor }}</button>
            }
          </div>
          <input app-input id="mayday-floor" maxlength="20" enterkeyhint="done" aria-label="Otro piso" placeholder="Otro piso: 5º, mansarda…" [value]="isChip(floors, mayday.floor) ? '' : (mayday.floor ?? '')" (change)="saveText(mayday, 'floor', $event)" (keydown.enter)="$event.preventDefault(); blur($event)" />
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-body">Lado:</span>
            @for (sector of sectors; track sector) {
              <button app-choice-chip [selected]="mayday.sector === sector" (click)="update(mayday, { sector: mayday.sector === sector ? null : sector })">{{ sector }}</button>
            }
          </div>
        </fieldset>

        <!-- Nota -->
        <input app-input id="mayday-note" maxlength="200" enterkeyhint="done" aria-label="Nota" placeholder="Nota: lo que se oyó por radio…" [disabled]="!active" [value]="mayday.note ?? ''" (change)="saveText(mayday, 'note', $event)" (keydown.enter)="$event.preventDefault(); blur($event)" />

        @if (active && $canStartCheck()) {
          <button app-button type="button" variant="tonal" (click)="$startCheck.emit()"><app-icon name="users" [size]="20" />Nuevo control de personal</button>
        }

        <!-- Terminó -->
        @if (active && !$canCommand()) {
          <app-notice variant="info" icon="info">Lo cierra el mando: quien está a cargo o la tablet puesto de mando, con «Terminó».</app-notice>
        }
        @if (active && $canCommand()) {
          <section class="border-border flex flex-col gap-2 border-t pt-3" aria-labelledby="mayday-end">
            <app-section-label id="mayday-end">Terminó</app-section-label>
            <div class="grid gap-2 sm:grid-cols-3">
              @for (item of outcomes; track item.outcome) {
                <button app-button type="button" variant="outline" (click)="resolve(mayday, item.outcome)"><app-icon [name]="item.icon" [size]="20" />{{ item.label }}</button>
              }
            </div>
          </section>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" (click)="$dismiss.emit()">Listo</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MaydaySheetComponent {
  readonly $mayday = input<Mayday | null>(null, { alias: 'mayday' });
  readonly $personnel = input<Personnel | null>(null, { alias: 'personnel' });
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $rescueUnits = input<readonly RescueUnit[]>([], { alias: 'rescueUnits' });
  readonly $canCommand = input(false, { alias: 'canCommand' });
  readonly $canStartCheck = input(false, { alias: 'canStartCheck' });
  readonly $editable = input(true, { alias: 'editable' });
  readonly $send = output<MaydayEventInput>({ alias: 'send' });
  readonly $startCheck = output<void>({ alias: 'startCheck' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly situations = MAYDAY_SITUATIONS;
  protected readonly outcomes = MAYDAY_OUTCOMES;
  protected readonly accesses = MAYDAY_ACCESSES;
  protected readonly floors = MAYDAY_FLOORS;
  protected readonly sectors = MAYDAY_SECTORS;

  /** Los textos ya enviados, para no repetir el mismo cambio al salir del campo. */
  readonly #sent = signal<Partial<Record<TextField, string>>>({});

  protected readonly $title = computed(() => {
    const mayday = this.$mayday();
    return mayday ? `${mayday.drill ? 'Simulacro · ' : ''}MAYDAY · ${maydayWho(mayday)}` : 'MAYDAY';
  });
  protected readonly $description = computed(() => {
    const mayday = this.$mayday();
    if (!mayday) return null;
    const by = mayday.declaredBy ? ` por ${mayday.declaredBy}` : '';
    const elapsed = mayday.status === 'ACTIVE' ? ` · hace ${maydayElapsed(mayday, this.$now())}` : '';
    return `Declarado a las ${clockTime(mayday.declaredAt)}${by}${elapsed}`;
  });
  /** Quien está en zona o con ERA y todavía no está en este MAYDAY. */
  protected readonly $candidates = computed<readonly Candidate[]>(() => {
    const mayday = this.$mayday();
    const personnel = this.$personnel();
    if (!mayday || !personnel) return [];
    const inside = new Set(mayday.people.map((person) => person.firefighterId));
    return personnel.people.filter((person) => !inside.has(person.firefighterId) && (person.inZone || !!openEntryOf(personnel, person.firefighterId)));
  });
  protected readonly $externalCandidates = computed(() => {
    const mayday = this.$mayday();
    const personnel = this.$personnel();
    if (!mayday || !personnel) return [];
    const inside = new Set((mayday.externalUnits ?? []).map((unit) => unit.externalUnitId));
    return (personnel.externalUnits ?? []).filter((unit) => unit.confirmed && unit.inZone && !inside.has(unit.externalUnitId));
  });
  protected readonly $units = computed(() => {
    const sent = new Set(this.$mayday()?.rescue.map((item) => item.dispatchId) ?? []);
    return [...this.$rescueUnits()].filter((unit) => !sent.has(unit.dispatchId)).sort((a, b) => Number(b.rapid) - Number(a.rapid) || a.vehicleCode.localeCompare(b.vehicleCode));
  });

  constructor() {
    // Otro MAYDAY abierto: los textos parten de cero.
    const openedId = computed(() => this.$mayday()?.id ?? null);
    effect(() => {
      openedId();
      untracked(() => this.#sent.set({}));
    });
  }

  protected clock(iso: string): string {
    return clockTime(iso);
  }

  /** «acceso A» de la radio es el chip «Acceso A». */
  protected same(value: string | null, chip: string): boolean {
    return !!value && value.trim().toLowerCase() === chip.toLowerCase();
  }

  protected isChip(chips: readonly string[], value: string | null): boolean {
    return chips.some((chip) => this.same(value, chip));
  }

  protected resolvedText(mayday: Mayday): string {
    const outcome = mayday.outcome ? OUTCOME_LABELS[mayday.outcome].toLowerCase() : 'terminado';
    return mayday.resolvedAt ? `${outcome} · ${Math.max(0, Math.round((Date.parse(mayday.resolvedAt) - Date.parse(mayday.declaredAt)) / 60_000))} min` : outcome;
  }

  /** «Con ERA desde 01:31 por acceso A · ~8 min de aire estimado», o dónde se le vio por última vez. */
  protected lastData(firefighterId: string): string | null {
    const personnel = this.$personnel();
    if (!personnel) return null;
    const entry = openEntryOf(personnel, firefighterId);
    if (entry) {
      const calc = eraCalc(entry, personnel.settings, this.$now());
      const air = calc.state === 'EXHAUSTED' ? 'sin aire estimado' : `~${minutesText(calc.minutesToLow)} de aire estimado`;
      return `Con ERA desde las ${clockTime(entry.enteredAt)}${entry.access ? ' por ' + entry.access : ''} · ${air}`;
    }
    const seen = personnel.people.find((person: PersonnelPerson) => person.firefighterId === firefighterId)?.lastSeen;
    if (!seen) return null;
    return `Último dato: ${seen.access ? 'ingresó por ' + seen.access : seen.vehicleCode ? 'llegó en ' + seen.vehicleCode : 'llegó'} a las ${clockTime(seen.at)}`;
  }

  protected update(mayday: Mayday, fields: MaydayFields) {
    this.$send.emit({ type: 'MAYDAY_UPDATED', maydayId: mayday.id, maydayFields: fields });
  }

  protected addPerson(mayday: Mayday, firefighterId: string) {
    this.update(mayday, { firefighterIds: [firefighterId] });
  }

  protected addExternal(mayday: Mayday, externalUnitId: string) {
    this.$send.emit({ type: 'MAYDAY_UPDATED', maydayId: mayday.id, maydayFields: {}, externalUnitIds: [externalUnitId] });
  }

  protected removePerson(mayday: Mayday, firefighterId: string) {
    this.update(mayday, { removedFirefighterIds: [firefighterId] });
  }

  protected saveText(mayday: Mayday, field: TextField, event: Event) {
    const value = (event.target as HTMLInputElement).value.trim();
    const current = (field === 'access' && this.isChip(this.accesses, mayday.access)) || (field === 'floor' && this.isChip(this.floors, mayday.floor)) ? '' : (mayday[field] ?? '');
    if (value === current || this.#sent()[field] === value) return;
    // Borrar el texto libre no borra el chip elegido.
    if (!value && field !== 'note' && current === '') return;
    this.#sent.update((sent) => ({ ...sent, [field]: value }));
    this.update(mayday, { [field]: value || null });
  }

  protected blur(event: Event) {
    (event.target as HTMLInputElement).blur();
  }

  protected locate(mayday: Mayday, firefighterId: string | null) {
    this.$send.emit({ type: 'MAYDAY_LOCATED', maydayId: mayday.id, ...(firefighterId ? { firefighterId } : {}) });
  }

  protected sendRescue(mayday: Mayday, dispatchId: string) {
    this.$send.emit({ type: 'MAYDAY_RESCUE_SENT', maydayId: mayday.id, rescueDispatchIds: [dispatchId] });
  }

  protected resolve(mayday: Mayday, outcome: MaydayOutcome) {
    this.$send.emit({ type: 'MAYDAY_RESOLVED', maydayId: mayday.id, outcome });
    this.$dismiss.emit();
  }
}
