import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { UnitTaskKind } from 'src/app/core/api/operations/models';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  ProgressBarComponent,
  ProgressTone,
  SelectComponent,
} from 'src/ui';
import {
  CREW_ROLE_LABELS,
  ERA_DISCLAIMER,
  ERA_STATE_META,
  eraCalc,
  EraCalc,
  EraEntry,
  isOpen,
  minutesText,
  openEntryOf,
  Personnel,
  PersonnelEventInput,
  PersonnelPerson,
  pickRate,
  RATE_SOURCE_LABELS,
} from './personnel';

/** La tarea de cada carro, para el encabezado de su columna y el consumo por tarea. */
export type PersonnelUnitTask = Readonly<{ kind: UnitTaskKind; text: string }>;

type Tone = 'success' | 'warning' | 'critical' | 'info' | 'muted';
type Status = Readonly<{ label: string; icon: string; tone: Tone }>;
type Row = Readonly<{ person: PersonnelPerson; entry: EraEntry | null; calc: EraCalc | null; status: Status; pending: boolean; missing: boolean }>;
type Column = Readonly<{ key: string; vehicleCode: string | null; task: string | null; rows: readonly Row[]; pending: readonly string[] }>;
interface EntryDraft { firefighterId: string; cylinderId: string; pressure: string; access: string }
interface EntrySheet { entry: EraEntry; mode: 'reading' | 'exit' | 'void'; pressure: string; note: string }

const DOT: Record<Tone, string> = { success: 'bg-success', warning: 'bg-warning', critical: 'bg-accent', info: 'bg-info', muted: 'bg-inactive' };
const TEXT: Record<Tone, string> = { success: 'text-success', warning: 'text-warning', critical: 'text-accent', info: 'text-info', muted: 'text-muted-foreground' };
const BAR: Record<string, ProgressTone> = { OK: 'info', RETURN: 'warning', LOW: 'warning', EXHAUSTED: 'accent' };
const ACCESSES = ['Acceso A', 'Acceso B', 'Acceso C', 'Acceso D'];

/**
 * Control de personal y de ERA (T-057, contrato 35; `tablet-comando-02`).
 * - Arriba, en rojo, quien no confirmó en el último control, con su último dato; y quien tiene la ERA baja.
 * - «Control de personal · 01:41», «6 de 7 confirmados», «Nuevo control» y «Cerrar control».
 * - Una columna por carro con su gente: estado con punto, ícono y texto, función, y la barra de autonomía de quien está
 *   con ERA. Confirmar por persona o el carro entero; entrada, lectura por radio y salida con ERA.
 *
 * El estado y la autonomía se calculan aquí cada vez que cambia `now`, con la fórmula del contrato. Lo que se toca sale
 * por `send`, que la pantalla envía por su cola. `canAccount`: hace el control de personal. `canEra`: anota entradas.
 * Con `mayday`, quien no confirmó o quedó sin aire tiene «Bombero en peligro» (`declareMayday`, contrato 36).
 */
@Component({
  selector: 'app-personnel-board',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, ProgressBarComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let personnel = $personnel();
    @let check = personnel.accountability?.current;

    @if (personnel.frozen) {
      <app-notice variant="info">La emergencia está cerrada: el control ya no cambia.</app-notice>
    }

    @for (alert of $missing(); track alert.person.firefighterId) {
      <app-notice variant="critical" icon="octagon-alert" [title]="alert.title">
        <span class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ alert.detail }}</span>
          <span class="flex flex-wrap gap-2">
            @if ($maydayEnabled()) {
              <button app-button type="button" variant="destructive" (click)="$mayday.emit(alert.person.firefighterId)">
                <app-icon name="siren" [size]="20" />
                {{ $inMayday().includes(alert.person.firefighterId) ? 'Ver MAYDAY' : 'Bombero en peligro' }}
              </button>
            }
            @if ($canAccount()) {
              <button app-button type="button" variant="success" (click)="confirm(alert.checkId, [alert.person.firefighterId])">
                <app-icon name="user-check" [size]="20" />
                Confirmar
              </button>
            }
          </span>
        </span>
      </app-notice>
    }
    @for (row of $critical(); track row.person.firefighterId) {
      <app-notice [variant]="row.calc!.state === 'EXHAUSTED' ? 'critical' : 'warning'" [icon]="meta[row.calc!.state].icon" [title]="criticalTitle(row)">
        <span class="flex flex-wrap items-center justify-between gap-3">
          <span>Entró {{ clock(row.entry!.enteredAt) }}{{ row.entry!.access ? ' por ' + row.entry!.access : '' }} con {{ row.entry!.entryPressureBar }} bar · {{ disclaimer }}</span>
          <span class="flex flex-wrap gap-2">
            @if ($maydayEnabled() && row.calc!.state === 'EXHAUSTED') {
              <button app-button type="button" variant="destructive" (click)="$mayday.emit(row.person.firefighterId)"><app-icon name="siren" [size]="20" />{{ $inMayday().includes(row.person.firefighterId) ? 'Ver MAYDAY' : 'Bombero en peligro' }}</button>
            }
            @if ($canEra()) {
              <button app-button type="button" variant="tonal" (click)="openEntry(row.entry!, 'reading')"><app-icon name="radio" [size]="20" />Lectura</button>
              <button app-button type="button" (click)="openEntry(row.entry!, 'exit')"><app-icon name="log-out" [size]="20" />Salió</button>
            }
          </span>
        </span>
      </app-notice>
    }

    <div class="flex flex-wrap items-center gap-3">
      <h2 app-heading level="card-title" class="grow">{{ personnel.accountability ? 'Control de personal' : 'ERA de la tripulación' }}{{ check ? ' · ' + clock(check.startedAt) : '' }}</h2>
      @if ($tally(); as tally) {
        <span class="text-body inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold" [class]="tally.all ? 'bg-success-muted text-success-muted-foreground' : 'bg-warning-muted text-foreground'">
          <app-icon [name]="tally.all ? 'circle-check' : 'clock'" [size]="16" />
          {{ tally.text }}
        </span>
      }
      @if ($editable() && $canEra()) {
        <button app-button type="button" variant="tonal" [disabled]="!personnel.settings.cylinders.length" (click)="openNewEntry(null)">
          <app-icon name="log-in" [size]="20" />
          Entrada con ERA
        </button>
      }
      @if ($editable() && $canAccount() && personnel.accountability) {
        @if (check && !check.closedAt) {
          <button app-button type="button" variant="outline" (click)="close(check.id)">Cerrar control</button>
        }
        <button app-button type="button" [disabled]="!$inZoneIds().length && !$externalInZone().length" (click)="start()">
          <app-icon name="users" [size]="20" />
          Nuevo control
        </button>
      }
    </div>

    <p class="text-body text-muted-foreground inline-flex items-center gap-1.5"><app-icon name="info" [size]="16" />{{ disclaimer }}</p>
    @if ($canEra() && !personnel.settings.cylinders.length) {
      <app-notice variant="warning">El cuerpo no tiene cilindros configurados. Agrégalos en Configuración › Claves › Equipos de respiración.</app-notice>
    }

    <div class="grid gap-4" [class]="$layout() === 'columns' ? 'lg:grid-cols-3' : ''">
      @for (column of $columns(); track column.key) {
        <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" [attr.aria-label]="column.vehicleCode ?? 'Sin carro'">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span class="text-card-title font-mono">{{ column.vehicleCode ?? 'Sin carro' }}</span>
            <span class="text-body-lg grow font-bold">{{ column.task ?? '' }}</span>
            <span class="text-body text-muted-foreground">{{ column.rows.length }} en zona</span>
          </div>
          @if ($editable() && $canAccount() && column.pending.length > 1) {
            <button app-button type="button" variant="success" (click)="confirm(check!.id, column.pending)">
              <app-icon name="user-check" [size]="20" />
              {{ column.vehicleCode ?? 'Sin carro' }} · confirmar los {{ column.pending.length }}
            </button>
          }
          <ul class="flex flex-col gap-3">
            @for (row of column.rows; track row.person.firefighterId) {
              <li class="bg-background rounded-tile flex flex-col gap-2 border p-3" [class]="row.missing || row.calc?.state === 'EXHAUSTED' ? 'border-accent' : 'border-border'">
                <div class="flex items-center gap-2">
                  <span class="size-3 shrink-0 rounded-full" [class]="dot(row.status.tone)" aria-hidden="true"></span>
                  <span class="text-body-lg grow font-bold">{{ row.person.name }}</span>
                  <span class="text-caption inline-flex items-center gap-1 font-bold" [class]="text(row.status.tone)">
                    <app-icon [name]="row.status.icon" [size]="14" />
                    {{ row.status.label }}
                  </span>
                </div>
                <span class="text-body text-muted-foreground">{{ role(row.person) }}</span>
                <!-- Contrato 57: la última posición que mandó su celular. -->
                @if ($lastSeen()[row.person.firefighterId]; as seen) {
                  <span class="text-caption text-muted-foreground inline-flex items-center gap-1"><app-icon name="map-pin" [size]="14" />{{ seen }}</span>
                }
                @if (row.entry && row.calc; as calc) {
                  <div class="flex items-center gap-3">
                    <app-icon name="gauge" [size]="18" class="text-muted-foreground" />
                    <app-progress-bar class="grow" [value]="calc.percent" [tone]="bar(calc.state)" [label]="'Autonomía de ' + row.person.name" />
                    <span class="text-body shrink-0 font-mono whitespace-nowrap">{{ minutes(calc.minutesToLow) }}</span>
                  </div>
                  <span class="text-caption text-muted-foreground">
                    Entró {{ clock(row.entry.enteredAt) }}{{ row.entry.access ? ' · ' + row.entry.access : '' }} · {{ row.entry.entryPressureBar }} → ~{{ round(calc.pressure) }} bar · salir {{ clockDate(calc.returnAt) }}
                  </span>
                }
                @if ($editable() && (($canAccount() && row.pending) || $canEra())) {
                  <div class="flex flex-wrap gap-2">
                    @if ($canAccount() && row.pending) {
                      <button app-button type="button" variant="success" (click)="confirm(check!.id, [row.person.firefighterId])"><app-icon name="user-check" [size]="18" />Confirmar</button>
                    }
                    @if ($canEra()) {
                      @if (row.entry) {
                        <button app-button type="button" variant="tonal" (click)="openEntry(row.entry, 'reading')"><app-icon name="radio" [size]="18" />Lectura</button>
                        <button app-button type="button" variant="outline" (click)="openEntry(row.entry, 'exit')"><app-icon name="log-out" [size]="18" />Salió</button>
                      } @else if (row.person.inZone && personnel.settings.cylinders.length) {
                        <button app-button type="button" variant="tonal" (click)="openNewEntry(row.person.firefighterId)"><app-icon name="log-in" [size]="18" />Entrada con ERA</button>
                      }
                    }
                  </div>
                }
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="text-body text-muted-foreground">No hay personal en zona.</p>
      }
    </div>

    <!-- Contrato 53: las unidades externas en zona, sin cuenta; en el control se confirman por número («5 de 5»). -->
    @if ($externalUnits().length) {
      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="personnel-external">
        <h3 id="personnel-external" class="text-body-lg font-bold">Unidades externas</h3>
        <ul class="flex flex-col gap-2">
          @for (unit of $externalUnits(); track unit.externalUnitId) {
            @let status = unitCheck(unit.externalUnitId);
            <li class="border-border flex flex-wrap items-center gap-x-3 gap-y-2 border-b pb-2">
              <span class="text-body min-w-0 grow">
                <b class="font-mono">{{ unit.callSign }}</b> · {{ unit.agencyName }} · {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}
                @if (unit.names.length) {
                  <span class="text-caption text-muted-foreground block">{{ unit.names.join(', ') }}</span>
                }
              </span>
              @if (status.confirmed; as confirmed) {
                <span class="text-body inline-flex items-center gap-1.5 font-bold" [class.text-success]="confirmed.confirmedCount >= confirmed.expectedCount" [class.text-accent]="confirmed.confirmedCount < confirmed.expectedCount">
                  <app-icon [name]="confirmed.confirmedCount >= confirmed.expectedCount ? 'user-check' : 'octagon-alert'" [size]="18" />
                  {{ confirmed.confirmedCount }} de {{ confirmed.expectedCount }}{{ confirmed.missingNames.length ? ' · falta ' + confirmed.missingNames.join(', ') : '' }}
                </span>
              } @else if (status.missing) {
                <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold"><app-icon name="octagon-alert" [size]="18" />Faltan {{ status.missing }}</span>
              }
              @if (status.expected && !status.confirmed && $editable() && $canAccount()) {
                <button app-button type="button" variant="success" (click)="confirmUnit(unit.externalUnitId, unit.peopleCount)">
                  <app-icon name="user-check" [size]="18" />
                  {{ unit.peopleCount }} de {{ unit.peopleCount }}
                </button>
                <button app-button type="button" variant="outline" (click)="openUnitMissing(unit.externalUnitId, unit.callSign, unit.peopleCount)">Falta alguien</button>
              }
            </li>
          }
        </ul>
      </section>
    }

    @if ($history().length) {
      <details class="text-body">
        <summary class="min-h-touch flex cursor-pointer items-center font-bold">Entradas con ERA terminadas · {{ $history().length }}</summary>
        <ul class="flex flex-col gap-1 pt-1">
          @for (entry of $history(); track entry.id) {
            <li>{{ historyText(entry) }}</li>
          }
        </ul>
      </details>
    }

    <!-- Contrato 53: una unidad externa con gente que falta en el control. -->
    <app-form-sheet [open]="!!$unitMissing()" [title]="'Control · ' + ($unitMissing()?.callSign ?? '')" description="Cuántos confirmó el jefe de la unidad por radio." (dismiss)="$unitMissing.set(null)">
      @if ($unitMissing(); as draft) {
        <app-field [label]="'Confirmados de ' + draft.expected" for="unit-confirmed">
          <input app-input id="unit-confirmed" type="number" inputmode="numeric" min="0" [max]="draft.expected" enterkeyhint="next" [value]="draft.count" (input)="patchUnitMissing({ count: $any($event.target).value })" />
        </app-field>
        <app-field label="Quiénes faltan (opcional, uno por línea)" for="unit-missing-names">
          <textarea app-input id="unit-missing-names" rows="3" [value]="draft.names" (input)="patchUnitMissing({ names: $any($event.target).value })"></textarea>
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$unitMissing.set(null)">Cancelar</button>
        <button app-button type="button" (click)="saveUnitMissing()">
          <app-icon name="check" [size]="20" />
          Registrar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Entrada con ERA -->
    <app-form-sheet [open]="!!$draft()" title="Entrada con ERA" description="Anota la presión del cilindro al entrar. El sistema estima el aire que queda." (dismiss)="$draft.set(null)">
      @if ($draft(); as draft) {
        @if (!$draftPerson()) {
          <app-field label="Quién entra" for="era-person">
            <select app-select id="era-person" (change)="patchDraft({ firefighterId: $any($event.target).value })">
              <option value="">Elige a la persona</option>
              @for (person of $candidates(); track person.firefighterId) {
                <option [value]="person.firefighterId" [selected]="draft.firefighterId === person.firefighterId">{{ person.name }}{{ person.vehicleCode ? ' · ' + person.vehicleCode : '' }}</option>
              }
            </select>
          </app-field>
        } @else {
          <p class="text-body-lg font-bold">{{ $draftPerson()!.name }}{{ $draftPerson()!.vehicleCode ? ' · ' + $draftPerson()!.vehicleCode : '' }}</p>
        }
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Cilindro</legend>
          <div class="flex flex-wrap gap-2">
            @for (cylinder of personnel.settings.cylinders; track cylinder.id) {
              <button app-choice-chip [selected]="draft.cylinderId === cylinder.id" (click)="patchDraft({ cylinderId: cylinder.id })">{{ cylinder.name }}</button>
            }
          </div>
        </fieldset>
        <app-field label="Presión al entrar (bar)" for="era-pressure" [hint]="$draftPreview()">
          <input app-input mono id="era-pressure" inputmode="numeric" enterkeyhint="done" maxlength="3" [value]="draft.pressure" (input)="patchDraft({ pressure: $any($event.target).value })" (keydown.enter)="$event.preventDefault(); saveEntry()" />
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Por dónde entra (opcional)</legend>
          <div class="flex flex-wrap gap-2">
            @for (access of accesses; track access) {
              <button app-choice-chip [selected]="draft.access === access" (click)="patchDraft({ access: draft.access === access ? '' : access })">{{ access }}</button>
            }
          </div>
          <input app-input id="era-access" maxlength="40" aria-label="Otro acceso" placeholder="Otro: ventana 2º piso…" [value]="accesses.includes(draft.access) ? '' : draft.access" (input)="patchDraft({ access: $any($event.target).value })" />
        </fieldset>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$draft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$draftValid()" (click)="saveEntry()"><app-icon name="log-in" [size]="20" />Entró</button>
      </ng-container>
    </app-form-sheet>

    <!-- Lectura, salida o anulación -->
    <app-form-sheet [open]="!!$sheet()" [title]="$sheetTitle()" (dismiss)="$sheet.set(null)">
      @if ($sheet(); as sheet) {
        <p class="text-body text-muted-foreground">Entró {{ clock(sheet.entry.enteredAt) }} con {{ sheet.entry.entryPressureBar }} bar · {{ sheet.entry.cylinderName }}</p>
        @if (sheet.mode === 'void') {
          <app-field label="Por qué se anula" for="era-void-note" hint="Por ejemplo: mal anotada, era otra persona.">
            <input app-input id="era-void-note" enterkeyhint="done" maxlength="200" [value]="sheet.note" (input)="patchSheet({ note: $any($event.target).value })" (keydown.enter)="$event.preventDefault(); saveSheet()" />
          </app-field>
        } @else {
          <app-field [label]="sheet.mode === 'reading' ? 'Presión que informa por radio (bar)' : 'Presión al salir (bar, opcional)'" for="era-sheet-pressure" [hint]="$sheetPreview()">
            <input app-input mono id="era-sheet-pressure" inputmode="numeric" enterkeyhint="done" maxlength="3" [value]="sheet.pressure" (input)="patchSheet({ pressure: $any($event.target).value })" (keydown.enter)="$event.preventDefault(); saveSheet()" />
          </app-field>
          @if (sheet.mode === 'exit') {
            <p class="text-body text-muted-foreground">Con la presión al salir, el sistema aprende el consumo de esta persona.</p>
          }
          <button app-button type="button" variant="text" class="self-start" (click)="startVoid()">Anular la entrada (mal anotada)</button>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheet.set(null)">Cancelar</button>
        <button app-button type="button" [variant]="$sheet()?.mode === 'void' ? 'destructive' : 'primary'" [disabled]="!$sheetValid()" (click)="saveSheet()">
          {{ $sheet()?.mode === 'reading' ? 'Anotar lectura' : $sheet()?.mode === 'exit' ? 'Salió' : 'Anular' }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class PersonnelBoardComponent {
  readonly $personnel = input.required<Personnel>({ alias: 'personnel' });
  readonly $now = input.required<Date>({ alias: 'now' });
  /** Contrato 57: firefighterId → «Ubicación: en vivo · hace 20 s». */
  readonly $lastSeen = input<Readonly<Record<string, string>>>({}, { alias: 'lastSeen' });
  /** La tarea de cada carro por `dispatchId`. */
  readonly $tasks = input<Readonly<Record<string, PersonnelUnitTask>>>({}, { alias: 'tasks' });
  readonly $canAccount = input(false, { alias: 'canAccount' });
  readonly $canEra = input(false, { alias: 'canEra' });
  readonly $layout = input<'columns' | 'stacked'>('columns', { alias: 'layout' });
  readonly $send = output<PersonnelEventInput>({ alias: 'send' });
  /** Contrato 36: «Bombero en peligro» en quien no confirmó o quedó sin aire (la pantalla declara el MAYDAY). */
  readonly $maydayEnabled = input(false, { alias: 'mayday' });
  readonly $mayday = output<string>({ alias: 'declareMayday' });
  /** Quienes ya están en un MAYDAY activo: el botón dice «Ver MAYDAY» y lo abre. */
  readonly $inMayday = input<readonly string[]>([], { alias: 'inMayday' });

  protected readonly meta = ERA_STATE_META;
  protected readonly disclaimer = ERA_DISCLAIMER;
  protected readonly accesses = ACCESSES;
  protected readonly $draft = signal<EntryDraft | null>(null);
  protected readonly $sheet = signal<EntrySheet | null>(null);

  protected readonly $editable = computed(() => !this.$personnel().frozen);

  readonly #rows = computed<readonly Row[]>(() => {
    const personnel = this.$personnel();
    const now = this.$now();
    const check = personnel.accountability?.current ?? null;
    const missing = new Set(personnel.accountability?.missing.map((item) => item.firefighterId) ?? []);
    return personnel.people
      .filter((person) => person.inZone || missing.has(person.firefighterId) || !!openEntryOf(personnel, person.firefighterId))
      .map((person) => {
        const entry = openEntryOf(personnel, person.firefighterId) ?? null;
        const calc = entry ? eraCalc(entry, personnel.settings, now) : null;
        const confirmation = check?.confirmations.find((item) => item.firefighterId === person.firefighterId);
        const pending = !!check && !check.closedAt && check.expected.includes(person.firefighterId) && !confirmation;
        const isMissing = missing.has(person.firefighterId);
        return { person, entry, calc, pending, missing: isMissing, status: statusOf(calc, confirmation?.at ?? null, pending, isMissing) };
      });
  });

  protected readonly $columns = computed<readonly Column[]>(() => {
    const tasks = this.$tasks();
    const groups = new Map<string, Row[]>();
    for (const row of this.#rows()) {
      const key = row.person.vehicleCode ?? '';
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
      .map(([key, rows]) => {
        const dispatchId = rows.find((row) => row.person.dispatchId)?.person.dispatchId;
        return {
          key: key || 'none',
          vehicleCode: key || null,
          task: dispatchId ? (tasks[dispatchId]?.text ?? null) : null,
          rows,
          pending: rows.filter((row) => row.pending).map((row) => row.person.firefighterId),
        };
      });
  });

  protected readonly $inZoneIds = computed(() => this.#rows().filter((row) => row.person.inZone).map((row) => row.person.firefighterId));
  protected readonly $critical = computed(() => this.#rows().filter((row) => row.calc && (row.calc.state === 'LOW' || row.calc.state === 'EXHAUSTED')));
  protected readonly $missing = computed(() => {
    const personnel = this.$personnel();
    const now = this.$now();
    return (personnel.accountability?.missing ?? []).map((item) => {
      const person = personnel.people.find((candidate) => candidate.firefighterId === item.firefighterId);
      const name = person?.name ?? 'Una persona';
      const entry = openEntryOf(personnel, item.firefighterId);
      const seen = person?.lastSeen;
      const parts: string[] = [];
      if (entry) parts.push(`ingresó${entry.access ? ' por ' + entry.access.toLowerCase() : ''} a las ${clockTime(entry.enteredAt)}`);
      else if (seen) parts.push(`${seen.access ? 'ingresó por ' + seen.access.toLowerCase() : seen.vehicleCode ? 'llegó en ' + seen.vehicleCode : 'llegó'} a las ${clockTime(seen.at)}`);
      if (entry) parts.push(`equipo de respiración con ${minutesText(eraCalc(entry, personnel.settings, now).minutesToLow)} de autonomía`);
      return {
        person: person ?? null,
        checkId: item.checkId,
        title: `${name}${person?.vehicleCode ? ' (' + person.vehicleCode + ')' : ''} no confirmó en el control de las ${clockTime(item.since)}`,
        detail: parts.length ? `Último dato: ${parts.join(' · ')}` : 'Sin otros datos.',
      };
    }).filter((item): item is typeof item & { person: PersonnelPerson } => !!item.person);
  });
  protected readonly $tally = computed(() => {
    const check = this.$personnel().accountability?.current;
    if (!check) return null;
    const confirmed = check.confirmations.length;
    return { text: `${confirmed} de ${check.expected.length} confirmados`, all: confirmed >= check.expected.length };
  });
  protected readonly $history = computed(() => this.$personnel().entries.filter((entry) => !isOpen(entry)));
  protected readonly $candidates = computed(() => {
    const personnel = this.$personnel();
    return personnel.people.filter((person) => person.inZone && !openEntryOf(personnel, person.firefighterId));
  });

  protected readonly $draftPerson = signal<PersonnelPerson | null>(null);
  protected readonly $draftValid = computed(() => {
    const draft = this.$draft();
    const cylinder = this.$personnel().settings.cylinders.find((item) => item.id === draft?.cylinderId);
    return !!draft?.firefighterId && !!cylinder && validPressure(draft.pressure, cylinder.workingPressureBar);
  });
  protected readonly $draftPreview = computed(() => {
    const draft = this.$draft();
    const personnel = this.$personnel();
    const cylinder = personnel.settings.cylinders.find((item) => item.id === draft?.cylinderId);
    if (!draft || !cylinder || !validPressure(draft.pressure, cylinder.workingPressureBar)) return 'Un número entero, por ejemplo 300.';
    const rate = this.#rateFor(draft.firefighterId);
    const now = this.$now();
    const calc = eraCalc({ liters: cylinder.liters, workingPressureBar: cylinder.workingPressureBar, entryPressureBar: +draft.pressure, rateLpm: rate.lpm, lastReading: { pressureBar: +draft.pressure, at: now.toISOString() } }, personnel.settings, now);
    const low = +draft.pressure < cylinder.workingPressureBar * 0.9 ? ' Entra con menos del 90 % del cilindro.' : '';
    return `Autonomía ~${minutesText(calc.minutesToLow)} · salir a las ${clockTime(calc.returnAt.toISOString())} · ${rate.lpm} L/min (${RATE_SOURCE_LABELS[rate.source]}).${low}`;
  });
  protected readonly $sheetTitle = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return '';
    const name = this.$personnel().people.find((person) => person.firefighterId === sheet.entry.firefighterId)?.name ?? '';
    return `${sheet.mode === 'reading' ? 'Lectura por radio' : sheet.mode === 'exit' ? 'Salida' : 'Anular la entrada'} · ${name}`;
  });
  protected readonly $sheetValid = computed(() => {
    const sheet = this.$sheet();
    if (!sheet) return false;
    if (sheet.mode === 'void') return true;
    if (sheet.mode === 'exit' && !sheet.pressure.trim()) return true;
    return validPressure(sheet.pressure, sheet.entry.workingPressureBar);
  });
  protected readonly $sheetPreview = computed(() => {
    const sheet = this.$sheet();
    if (!sheet || sheet.mode !== 'reading' || !validPressure(sheet.pressure, sheet.entry.workingPressureBar)) return null;
    const now = this.$now();
    const calc = eraCalc({ ...sheet.entry, lastReading: { pressureBar: +sheet.pressure, at: now.toISOString() } }, this.$personnel().settings, now);
    return `Le quedan ~${minutesText(calc.minutesToLow)} · ${ERA_STATE_META[calc.state].label.toLowerCase()}`;
  });

  protected clock(iso: string): string {
    return clockTime(iso);
  }

  protected clockDate(date: Date): string {
    return clockTime(date.toISOString());
  }

  protected round(value: number): number {
    return Math.round(value);
  }

  protected minutes(value: number): string {
    return minutesText(value);
  }

  protected dot(tone: Tone): string {
    return DOT[tone];
  }

  protected text(tone: Tone): string {
    return TEXT[tone];
  }

  protected bar(state: string): ProgressTone {
    return BAR[state] ?? 'info';
  }

  protected role(person: PersonnelPerson): string {
    return person.role ? CREW_ROLE_LABELS[person.role] : 'Sin asistencia ahora';
  }

  protected criticalTitle(row: Row): string {
    const name = `${row.person.name}${row.person.vehicleCode ? ' (' + row.person.vehicleCode + ')' : ''}`;
    return row.calc!.state === 'EXHAUSTED' ? `${name}: ERA sin aire estimado desde las ${clockTime(row.calc!.exhaustedAt.toISOString())}` : `${name}: ERA con ${minutesText(row.calc!.minutesToLow)} para la alarma`;
  }

  /** «J. Soto · 01:10 a 01:32 · 300 → 90 bar · 22 min · 48 L/min», o anulada. */
  protected historyText(entry: EraEntry): string {
    const name = this.$personnel().people.find((person) => person.firefighterId === entry.firefighterId)?.name ?? 'Alguien';
    if (entry.voided) return `${name} · ${clockTime(entry.enteredAt)} · anulada${entry.voidReason ? ': ' + entry.voidReason : ''}`;
    const parts = [name, `${clockTime(entry.enteredAt)} a ${entry.exitedAt ? clockTime(entry.exitedAt) : '—'}`];
    parts.push(entry.exitPressureBar !== null ? `${entry.entryPressureBar} → ${entry.exitPressureBar} bar` : `${entry.entryPressureBar} bar al entrar`);
    if (entry.exitMinutes !== null) parts.push(`${entry.exitMinutes} min`);
    if (entry.measuredLpm !== null) parts.push(`${Math.round(entry.measuredLpm)} L/min`);
    return parts.join(' · ');
  }

  protected start() {
    const ids = this.$inZoneIds();
    const units = this.$externalInZone().map((unit) => unit.externalUnitId);
    if (ids.length || units.length) this.$send.emit({ type: 'ACCOUNTABILITY_STARTED', checkId: crypto.randomUUID(), expectedFirefighterIds: [...ids], ...(units.length ? { expectedExternalUnitIds: units } : {}) });
  }

  // ---------- Contrato 53: unidades externas ----------
  protected readonly $externalUnits = computed(() => (this.$personnel().externalUnits ?? []).filter((unit) => unit.confirmed && (unit.inZone || this.unitCheck(unit.externalUnitId).missing)));
  protected readonly $externalInZone = computed(() => (this.$personnel().externalUnits ?? []).filter((unit) => unit.confirmed && unit.inZone));
  protected readonly $unitMissing = signal<{ externalUnitId: string; callSign: string; expected: number; count: string; names: string } | null>(null);

  protected unitCheck(externalUnitId: string) {
    const personnel = this.$personnel();
    const check = personnel.accountability?.current;
    const open = !!check && !check.closedAt;
    return {
      expected: open && check.expectedExternalUnits.includes(externalUnitId),
      confirmed: check?.unitConfirmations.find((item) => item.externalUnitId === externalUnitId) ?? null,
      missing: personnel.accountability?.missingExternalUnits.find((item) => item.externalUnitId === externalUnitId)?.missing ?? 0,
    };
  }

  protected confirmUnit(externalUnitId: string, confirmedCount: number, missingNames: string[] = []) {
    const check = this.$personnel().accountability?.current;
    if (!check) return;
    this.$send.emit({ type: 'ACCOUNTABILITY_CONFIRMED', checkId: check.id, firefighterIds: [], externalUnits: [{ externalUnitId, confirmedCount, ...(missingNames.length ? { missingNames } : {}) }] });
  }

  protected openUnitMissing(externalUnitId: string, callSign: string, expected: number) {
    this.$unitMissing.set({ externalUnitId, callSign, expected, count: String(Math.max(0, expected - 1)), names: '' });
  }

  protected patchUnitMissing(patch: Partial<{ count: string; names: string }>) {
    this.$unitMissing.update((draft) => draft && { ...draft, ...patch });
  }

  protected saveUnitMissing() {
    const draft = this.$unitMissing();
    if (!draft) return;
    const count = Math.max(0, Math.min(draft.expected, Math.floor(Number(draft.count) || 0)));
    const names = draft.names.split('\n').map((name) => name.trim()).filter(Boolean);
    this.confirmUnit(draft.externalUnitId, count, names);
    this.$unitMissing.set(null);
  }

  protected confirm(checkId: string, firefighterIds: readonly string[]) {
    if (firefighterIds.length) this.$send.emit({ type: 'ACCOUNTABILITY_CONFIRMED', checkId, firefighterIds: [...firefighterIds] });
  }

  protected close(checkId: string) {
    this.$send.emit({ type: 'ACCOUNTABILITY_CLOSED', checkId });
  }

  protected openNewEntry(firefighterId: string | null) {
    const cylinders = this.$personnel().settings.cylinders;
    const cylinder = cylinders.find((item) => item.isDefault) ?? cylinders[0];
    if (!cylinder) return;
    this.$draftPerson.set(firefighterId ? (this.$personnel().people.find((person) => person.firefighterId === firefighterId) ?? null) : null);
    this.$draft.set({ firefighterId: firefighterId ?? '', cylinderId: cylinder.id, pressure: String(cylinder.workingPressureBar), access: '' });
    // Con la persona elegida, el cursor queda en la presión, ya seleccionada: se escribe encima.
    this.#focus(firefighterId ? 'era-pressure' : 'era-person', true);
  }

  protected patchDraft(changes: Partial<EntryDraft>) {
    this.$draft.update((draft) => {
      if (!draft) return draft;
      const next = { ...draft, ...changes };
      // Al cambiar de cilindro, la presión parte en la de trabajo del nuevo.
      if (changes.cylinderId && changes.cylinderId !== draft.cylinderId) {
        const cylinder = this.$personnel().settings.cylinders.find((item) => item.id === changes.cylinderId);
        if (cylinder) next.pressure = String(cylinder.workingPressureBar);
      }
      return next;
    });
  }

  protected saveEntry() {
    const draft = this.$draft();
    if (!draft || !this.$draftValid()) return;
    const rate = this.#rateFor(draft.firefighterId);
    const access = draft.access.trim();
    this.$send.emit({
      type: 'ERA_ENTERED',
      entry: { id: crypto.randomUUID(), firefighterId: draft.firefighterId, cylinderTypeId: draft.cylinderId, pressureBar: +draft.pressure, access: access || null, rateLpm: rate.lpm, rateSource: rate.source },
    });
    this.$draft.set(null);
  }

  protected openEntry(entry: EraEntry, mode: 'reading' | 'exit') {
    this.$sheet.set({ entry, mode, pressure: '', note: '' });
    this.#focus('era-sheet-pressure');
  }

  protected startVoid() {
    this.patchSheet({ mode: 'void' });
    this.#focus('era-void-note');
  }

  protected patchSheet(changes: Partial<EntrySheet>) {
    this.$sheet.update((sheet) => sheet && { ...sheet, ...changes });
  }

  protected saveSheet() {
    const sheet = this.$sheet();
    if (!sheet || !this.$sheetValid()) return;
    const pressure = sheet.pressure.trim();
    if (sheet.mode === 'reading') this.$send.emit({ type: 'ERA_READING', entryId: sheet.entry.id, pressureBar: +pressure });
    else if (sheet.mode === 'exit') this.$send.emit({ type: 'ERA_EXITED', entryId: sheet.entry.id, pressureBar: pressure ? +pressure : null });
    else this.$send.emit({ type: 'ERA_VOIDED', entryId: sheet.entry.id, ...(sheet.note.trim() ? { note: sheet.note.trim() } : {}) });
    this.$sheet.set(null);
  }

  readonly #host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** El campo listo para escribir apenas se abre la hoja (y Enter registra): menos toques en terreno. */
  #focus(id: string, select = false) {
    setTimeout(() => {
      const field = this.#host.nativeElement.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
      field?.focus();
      if (select && field instanceof HTMLInputElement) field.select();
    }, 80);
  }

  #rateFor(firefighterId: string) {
    const personnel = this.$personnel();
    const person = personnel.people.find((item) => item.firefighterId === firefighterId);
    const task = person?.dispatchId ? this.$tasks()[person.dispatchId]?.kind : null;
    return pickRate(person, task, personnel.settings);
  }
}

function validPressure(value: string, workingPressure: number): boolean {
  if (!/^\d{1,3}$/.test(value.trim())) return false;
  const pressure = +value;
  return pressure >= 0 && pressure <= Math.floor(workingPressure * 1.1);
}

/** Del más grave al más leve: sin confirmar, el aire, y el control. */
function statusOf(calc: EraCalc | null, confirmedAt: string | null, pending: boolean, missing: boolean): Status {
  if (missing) return { label: 'Sin confirmar', icon: 'octagon-alert', tone: 'critical' };
  if (calc && calc.state !== 'OK') {
    const meta = ERA_STATE_META[calc.state];
    return { label: meta.label, icon: meta.icon, tone: meta.tone };
  }
  if (confirmedAt) return { label: `Confirmado ${clockTime(confirmedAt)}`, icon: 'circle-check', tone: 'success' };
  if (pending) return { label: 'Por confirmar', icon: 'clock', tone: 'muted' };
  if (calc) return { label: 'Con ERA', icon: 'gauge', tone: 'info' };
  return { label: 'En zona', icon: 'user', tone: 'muted' };
}
