import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { MILESTONE_TILES } from 'src/app/modules/officer/data-access/officer.labels';
import {
  ButtonComponent,
  CheckboxComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
} from 'src/ui';
import { BoardOrgChartComponent } from './board-org-chart.component';
import { BoardRequestsComponent } from './board-requests.component';
import { BoardUnitsComponent } from './board-units.component';
import {
  BoardBriefing,
  BoardEventInput,
  boardPeople,
  BoardUnit,
  BRIEFING_ITEMS,
  CommandBoard,
  CommandRequestKind,
  reassessmentText,
  REQUEST_SHORTCUTS,
  SECTORS,
  TASK_KINDS,
  UnitTaskKind,
} from './command-board';

export type BoardView = 'board' | 'org' | 'taskForce' | 'logistics' | 'victims' | 'health' | 'support';
type View = BoardView;
interface TaskDraft { unit: BoardUnit; kind: UnitTaskKind | null; label: string; detail: string; sector: string; groupId: string }
interface RequestDraft { kind: CommandRequestKind; agencyCode: string; detail: string }

const EMPTY_BRIEFING: BoardBriefing = { situation: false, objectives: false, resources: false, hazards: false, pending: false };

/**
 * Tablero de mando (T-056, contrato 34; `tablet-comando-01`).
 * - Encabezado: quién manda y desde cuándo, «Reevaluar en N min» y «Transferir mando».
 * - Unidades y tareas.
 * - Al centro, el mapa táctico (contenido proyectado `[boardMap]`).
 * - «Personal en zona» (`[boardPersonnel]`, contrato 35), hitos (solo donde `milestones` está activo: la tablet puesto
 *   de mando), pedidos a la central y la bitácora (`[boardLog]`).
 * - Con SCI completo, o en capacitación con organigrama sugerido, la vista «Organigrama y reporte».
 *
 * Lo que se toca sale por `send`, que la pantalla envía por su cola (oficial o tablet). Sin `editable`, solo se mira.
 * `layout`: `columns` (tablet y escritorio) o `stacked` (celular).
 */
@Component({
  selector: 'app-command-board',
  imports: [
    BoardOrgChartComponent,
    BoardRequestsComponent,
    BoardUnitsComponent,
    ButtonComponent,
    CheckboxComponent,
    ChoiceChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-0 flex-col gap-4' },
  template: `
    @let board = $board();
    <header class="border-border flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b pb-3">
      <div class="flex min-w-0 grow flex-col">
        @if (!$compactHeader()) {
          <h2 app-heading level="card-title" class="truncate">{{ $heading() }}</h2>
        }
        <p class="text-body text-muted-foreground truncate">{{ $subheading() && !$compactHeader() ? $subheading() + ' · ' : '' }}{{ $commanderLine() }}</p>
      </div>

      @if ($reassess(); as reassess) {
        <button
          app-button
          type="button"
          size="lg"
          [variant]="reassess.overdue ? 'alarm' : 'outline'"
          [disabled]="!$editable()"
          (click)="openReassess()">
          <app-icon [name]="reassess.overdue ? 'triangle-alert' : 'clock'" [size]="20" />
          {{ reassess.text }}
        </button>
      }
      @if ($editable() && board.commander) {
        <button app-button type="button" size="lg" variant="tonal" (click)="openTransfer()">
          <app-icon name="arrow-right" [size]="20" />
          Transferir mando
        </button>
      }
      @if ($elapsed() && !$compactHeader()) {
        <span class="text-alarm-title font-mono" role="timer">{{ $elapsed() }}</span>
      }
    </header>

    @if (board.frozen) {
      <app-notice variant="info">La emergencia está cerrada: el tablero ya no cambia.</app-notice>
    }
    @if (board.rescueTeamMissing && !board.frozen) {
      <app-notice variant="warning" icon="life-buoy" title="Sin equipo de rescate designado">
        Hay gente con ERA adentro y ningún carro con la tarea «Equipo de rescate». Asígnala para tenerlo listo si hay un MAYDAY.
      </app-notice>
    }
    @if ($views().length > 1) {
      <app-segmented class="shrink-0" label="Vista del tablero" [options]="$views()" [value]="$view()" (valueChange)="$view.set($event)" />
    }

    <!-- Contrato 53: la fuerza de tarea (sectores, unidades externas y relevos) la proyecta la pantalla. -->
    <div class="flex flex-col" [hidden]="$view() !== 'taskForce' || !$taskForce()">
      <ng-content select="[boardTaskForce]" />
    </div>
    <!-- Contrato 54: la logística (agua, alimentación, combustible, material, donaciones y tareas) la proyecta la pantalla. -->
    <div class="flex flex-col" [hidden]="$view() !== 'logistics' || !$logistics()">
      <ng-content select="[boardLogistics]" />
    </div>
    <!-- Dotación prevista, primeros respondedores y apoyo de otros cuerpos: la pantalla los proyecta en su pestaña. -->
    <div class="flex flex-col gap-4" [hidden]="$view() !== 'support' || !$support()">
      <ng-content select="[boardSupport]" />
    </div>
    <!-- Contrato 68: las víctimas múltiples (conteo, mapa y lista para trasladar) las proyecta la pantalla. -->
    <div class="flex min-h-0 flex-1 flex-col" [hidden]="$view() !== 'victims' || $victims() === null">
      <ng-content select="[boardVictims]" />
    </div>
    <!-- Contrato 70: la salud del bombero (trabajo continuo, rehabilitación y contención) la proyecta la pantalla. -->
    <div class="flex min-h-0 flex-1 flex-col" [hidden]="$view() !== 'health' || $health() === null">
      <ng-content select="[boardHealth]" />
    </div>
    @if (($view() === 'taskForce' && $taskForce()) || ($view() === 'logistics' && $logistics()) || ($view() === 'victims' && $victims() !== null) || ($view() === 'health' && $health() !== null) || ($view() === 'support' && $support())) {
    } @else if ($view() === 'org' && $showOrg()) {
      <app-board-org-chart class="max-w-3xl" [board]="board" [editable]="$editable()" [suggested]="board.command.effectiveSci !== 'FULL'" (send)="$send.emit($event)" />
    } @else {
      <div [class]="$layout() === 'columns' ? 'grid min-h-0 flex-1 gap-5 lg:grid-cols-[22rem_1fr_22rem]' : 'flex flex-col gap-6'">
        <app-board-units [class]="$layout() === 'columns' ? 'min-h-0 lg:overflow-y-auto' : ''" [units]="$units()" [editable]="$editable()" (pick)="openTask($event)" (moreUnits)="openRequest('MORE_UNITS')" />
        @if ($layout() === 'columns') {
          <div class="min-h-96"><ng-content select="[boardMap]" /></div>
        }
        <div class="flex flex-col gap-5" [class]="$layout() === 'columns' ? 'min-h-0 lg:overflow-y-auto' : ''">
          <ng-content select="[boardPersonnel]" />
          @if ($milestones()) {
            <section class="flex flex-col gap-2" aria-labelledby="board-milestones">
              <app-section-label id="board-milestones">Hitos</app-section-label>
              <div class="grid grid-cols-2 gap-2">
                @for (tile of tiles; track tile.type) {
                  @let marked = milestoneAt(tile.type);
                  <button
                    type="button"
                    class="rounded-tile min-h-touch flex flex-col items-start gap-1 border p-3 text-left disabled:cursor-default"
                    [class]="marked ? 'border-success bg-success-muted text-success-muted-foreground' : 'border-border bg-card'"
                    [disabled]="!$editable() || !!marked"
                    [attr.aria-label]="tile.label + (marked ? ', marcado a las ' + marked : '')"
                    (click)="$send.emit({ type: 'MILESTONE', milestone: tile.type })">
                    <span class="flex w-full items-center justify-between gap-2">
                      <app-icon [name]="marked ? 'circle-check' : tile.icon" [size]="20" />
                      @if (marked) {
                        <span class="text-caption font-mono">{{ marked }}</span>
                      }
                    </span>
                    <span class="text-body font-bold">{{ tile.label }}</span>
                  </button>
                }
              </div>
            </section>
          }
          <app-board-requests [requests]="board.requests" [editable]="$editable()" (shortcut)="requestShortcut($event)" (other)="openRequest('OTHER')" />
          <ng-content select="[boardLog]" />
        </div>
      </div>
    }

    <!-- Tarea de un carro -->
    <app-form-sheet [open]="!!$task()" [title]="'Tarea de ' + ($task()?.unit?.vehicleCode ?? '')" (dismiss)="$task.set(null)">
      @if ($task(); as task) {
        <div class="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Tarea">
          @for (item of kinds; track item.kind) {
            <button app-button type="button" class="justify-start!" [variant]="task.kind === item.kind ? 'primary' : 'tonal'" [attr.aria-pressed]="task.kind === item.kind" (click)="patchTask({ kind: item.kind })">
              <app-icon [name]="item.icon" [size]="18" />
              {{ item.label }}
            </button>
          }
        </div>
        @if (task.kind === 'OTHER') {
          <app-field label="Nombre de la tarea" for="task-label">
            <input app-input id="task-label" maxlength="40" [value]="task.label" (input)="patchTask({ label: $any($event.target).value })" />
          </app-field>
        }
        <app-field label="Detalle (opcional)" for="task-detail" hint="Por ejemplo: 1er piso · línea de 45 mm por acceso A.">
          <input app-input id="task-detail" maxlength="120" [value]="task.detail" (input)="patchTask({ detail: $any($event.target).value })" />
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Sector (opcional)</legend>
          <div class="flex flex-wrap gap-2">
            <button app-choice-chip [selected]="!task.sector" (click)="patchTask({ sector: '' })">Sin sector</button>
            @for (sector of sectors; track sector) {
              <button app-choice-chip [selected]="task.sector === sector" (click)="patchTask({ sector })">{{ sector }}</button>
            }
          </div>
        </fieldset>
        @if ($board().orgChart.groups.length) {
          <app-field label="División o grupo (opcional)" for="task-group">
            <select app-select id="task-group" (change)="patchTask({ groupId: $any($event.target).value })">
              <option value="">Ninguno</option>
              @for (group of $board().orgChart.groups; track group.id) {
                <option [value]="group.id" [selected]="task.groupId === group.id">{{ group.name }}</option>
              }
            </select>
          </app-field>
        }
        @if (task.unit.task) {
          <button app-button type="button" variant="text" class="self-start" (click)="clearTask(task.unit)">Dejar sin tarea</button>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$task.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$taskValid()" (click)="saveTask()">
          <app-icon name="check" [size]="20" />
          Asignar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Reevaluación -->
    <app-form-sheet [open]="$reassessOpen()" title="Reevaluar" description="Revisa la situación, las tareas y la seguridad del personal." (dismiss)="$reassessOpen.set(false)">
      <app-field label="Qué cambió (opcional)" for="reassess-note">
        <textarea app-input id="reassess-note" rows="3" maxlength="280" [value]="$note()" (input)="$note.set($any($event.target).value)"></textarea>
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$reassessOpen.set(false)">Cancelar</button>
        <button app-button type="button" (click)="reassess()">
          <app-icon name="check" [size]="20" />
          Reevaluado
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Transferencia -->
    <app-form-sheet [open]="$transferOpen()" title="Transferir mando" description="A quién entregas el mando. El traspaso es cara a cara o por radio." (dismiss)="$transferOpen.set(false)">
      <fieldset class="flex flex-col gap-2">
        <legend class="text-body mb-1 font-bold">Recibe el mando</legend>
        @for (person of $candidates(); track person.firefighterId) {
          <button app-button type="button" size="lg" class="justify-start!" [variant]="$to() === person.firefighterId ? 'primary' : 'tonal'" [attr.aria-pressed]="$to() === person.firefighterId" (click)="$to.set(person.firefighterId)">
            {{ person.name }} <span class="font-mono font-normal">· {{ person.vehicleCode }}</span>
          </button>
        } @empty {
          <p class="text-body text-muted-foreground">No hay otra persona en los carros de esta emergencia.</p>
        }
      </fieldset>
      <fieldset class="flex flex-col">
        <legend class="text-body mb-1 font-bold">Traspaso{{ $guided() ? '' : ' (opcional)' }}</legend>
        @if ($guided()) {
          <p class="text-body text-muted-foreground mb-1">Marca lo que le contaste. Si falta algo, queda «traspaso incompleto».</p>
        }
        @for (item of briefingItems; track item.key) {
          <app-checkbox [checked]="$briefing()[item.key]" (checkedChange)="setBriefing(item.key, $event)">{{ item.label }}</app-checkbox>
        }
      </fieldset>
      <app-field label="Nota (opcional)" for="transfer-note">
        <input app-input id="transfer-note" maxlength="280" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$transferOpen.set(false)">Cancelar</button>
        <button app-button type="button" [disabled]="!$to()" (click)="transfer()">Transferir</button>
      </ng-container>
    </app-form-sheet>

    <!-- Otro pedido / otra unidad -->
    <app-form-sheet [open]="!!$request()" [title]="$request()?.kind === 'MORE_UNITS' ? 'Pedir otra unidad' : 'Otro pedido a la central'" (dismiss)="$request.set(null)">
      @if ($request(); as request) {
        @if (request.kind !== 'MORE_UNITS') {
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de pedido">
            <button app-choice-chip [selected]="request.kind === 'OTHER'" (click)="patchRequest({ kind: 'OTHER' })">Otro</button>
            <button app-choice-chip [selected]="request.kind === 'AGENCY'" (click)="patchRequest({ kind: 'AGENCY' })">Otra institución (1-x)</button>
          </div>
        }
        @if (request.kind === 'AGENCY') {
          <app-field label="Clave 1-x" for="request-code" hint="La clave de la institución en tu cuerpo, por ejemplo 1-4.">
            <input app-input mono id="request-code" maxlength="10" [value]="request.agencyCode" (input)="patchRequest({ agencyCode: $any($event.target).value })" />
          </app-field>
        }
        <app-field [label]="request.kind === 'MORE_UNITS' ? 'Qué unidad hace falta' : 'Qué necesitas'" for="request-detail" [hint]="request.kind === 'MORE_UNITS' ? 'Por ejemplo: una escala, un carro de rescate.' : null">
          <input app-input id="request-detail" maxlength="200" [value]="request.detail" (input)="patchRequest({ detail: $any($event.target).value })" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$request.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$requestValid()" (click)="sendRequest()">Pedir</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CommandBoardComponent {
  readonly $board = input.required<CommandBoard>({ alias: 'board' });
  /** «10-0 Puesto de comando · Incendio estructural». */
  readonly $heading = input.required<string>({ alias: 'heading' });
  /** La dirección. */
  readonly $subheading = input<string | null>(null, { alias: 'subheading' });
  /** El cronómetro de la emergencia, ya formateado. */
  readonly $elapsed = input<string | null>(null, { alias: 'elapsed' });
  readonly $now = input.required<Date>({ alias: 'now' });
  /** Quien está a cargo o el puesto de mando: puede cambiar el tablero. */
  readonly $editable = input(false, { alias: 'editable' });
  /** Los hitos van en el tablero solo en la tablet: el oficial los marca en su panel. */
  readonly $milestones = input(false, { alias: 'milestones' });
  readonly $layout = input<'columns' | 'stacked'>('columns', { alias: 'layout' });
  readonly $send = output<BoardEventInput>({ alias: 'send' });

  protected readonly kinds = TASK_KINDS;
  protected readonly sectors = SECTORS;
  protected readonly tiles = MILESTONE_TILES.filter((tile) => ['PERSON_RESCUED', 'CONTROLLED', 'EXTINGUISHED', 'WITHDRAWAL'].includes(tile.type));
  protected readonly briefingItems = BRIEFING_ITEMS;
  /** La pantalla proyecta la fuerza de tarea (`[boardTaskForce]`, contrato 53). */
  readonly $taskForce = input(false, { alias: 'taskForce' });
  /** La pantalla proyecta la logística (`[boardLogistics]`, contrato 54). */
  readonly $logistics = input(false, { alias: 'logistics' });
  /**
   * Contrato 68: la pantalla proyecta las víctimas múltiples (`[boardVictims]`) con el modo activo o con víctimas. El
   * número son las rojas por trasladar («Víctimas · 3»); `null`, sin la vista.
   */
  readonly $victims = input<number | null>(null, { alias: 'victims' });
  /**
   * Contrato 70: la pantalla proyecta «Salud» (`[boardHealth]`) con la función activa en la emergencia. El número es
   * quien tiene que rotar o no puede volver («Salud · 2»); `null`, sin la vista.
   */
  readonly $health = input<number | null>(null, { alias: 'health' });
  /** La pantalla proyecta «Dotación y apoyo» (`[boardSupport]`): dotación prevista, primeros respondedores y apoyo. */
  readonly $support = input(false, { alias: 'support' });
  /** Sin título, dirección ni cronómetro: la cabecera de la pantalla ya los muestra (la tablet de mando). */
  readonly $compactHeader = input(false, { alias: 'compactHeader' });
  protected readonly $views = computed<SegmentedOption<View>[]>(() => {
    const summary = this.$board().taskForce;
    const alerts = summary ? summary.pendingCheckIns + summary.reliefDue : 0;
    const logistics = this.$board().logistics;
    const supply = logistics ? logistics.openRequests + logistics.foodOverdue + logistics.hydrationOverdue : 0;
    return [
      { value: 'board', label: 'Tablero' },
      ...(this.$taskForce() ? [{ value: 'taskForce' as const, label: alerts ? `Fuerza de tarea · ${alerts}` : 'Fuerza de tarea' }] : []),
      ...(this.$logistics() ? [{ value: 'logistics' as const, label: supply ? `Logística · ${supply}` : 'Logística' }] : []),
      ...(this.$victims() !== null ? [{ value: 'victims' as const, label: this.$victims() ? `Víctimas · ${this.$victims()}` : 'Víctimas' }] : []),
      ...(this.$health() !== null ? [{ value: 'health' as const, label: this.$health() ? `Salud · ${this.$health()}` : 'Salud' }] : []),
      ...(this.$support() ? [{ value: 'support' as const, label: 'Dotación y apoyo' }] : []),
      ...(this.$showOrg() ? [{ value: 'org' as const, label: 'Organigrama y reporte' }] : []),
    ];
  });

  /** La vista abierta; la pantalla la cambia (por ejemplo, «Abrir en la fuerza de tarea» desde el mapa). */
  readonly $view = model<View>('board', { alias: 'view' });
  protected readonly $task = signal<TaskDraft | null>(null);
  protected readonly $reassessOpen = signal(false);
  protected readonly $transferOpen = signal(false);
  protected readonly $request = signal<RequestDraft | null>(null);
  protected readonly $note = signal('');
  protected readonly $to = signal<string | null>(null);
  protected readonly $briefing = signal<BoardBriefing>(EMPTY_BRIEFING);

  /** Los que ya volvieron al cuartel no se muestran. */
  protected readonly $units = computed(() => this.$board().units.filter((unit) => unit.vehicleStatus !== 'IN_STATION' && unit.vehicleStatus !== 'OUT_OF_SERVICE'));
  protected readonly $showOrg = computed(() => this.$board().command.effectiveSci === 'FULL' || this.$board().command.suggestedOrgChart);
  protected readonly $guided = computed(() => this.$board().command.sciLevel === 'TRAINING');
  protected readonly $reassess = computed(() => reassessmentText(this.$board().reassessment.dueAt, this.$now()));
  protected readonly $candidates = computed(() => boardPeople(this.$board()).filter((person) => person.firefighterId !== this.$board().commander?.firefighterId));
  protected readonly $commanderLine = computed(() => {
    const board = this.$board();
    const commander = board.commander;
    if (!commander) return 'Sin oficial a cargo';
    const company = commander.companyNumber ? ` (${commander.companyNumber}ª Cía)` : '';
    const title = board.command.effectiveSci === 'FULL' ? 'CI' : 'Mando';
    // El nombre corto a veces ya trae el grado («Capitán QA»): no se repite.
    const rank = commander.roleName && !commander.name.startsWith(commander.roleName) ? commander.roleName + ' ' : '';
    return `${title}: ${rank}${commander.name}${company} desde ${clockTime(commander.since)}`;
  });
  protected readonly $taskValid = computed(() => {
    const task = this.$task();
    return !!task?.kind && (task.kind !== 'OTHER' || !!task.label.trim());
  });
  protected readonly $requestValid = computed(() => {
    const request = this.$request();
    if (!request) return false;
    if (request.kind === 'AGENCY') return /^1-\d+$/.test(request.agencyCode.trim());
    return request.kind === 'MORE_UNITS' || !!request.detail.trim();
  });

  protected milestoneAt(type: string): string | null {
    const milestone = this.$board().milestones.find((item) => item.type === type);
    return milestone ? clockTime(milestone.occurredAt) : null;
  }

  protected openTask(unit: BoardUnit) {
    this.$task.set({
      unit,
      kind: unit.task?.kind ?? null,
      label: unit.task?.kind === 'OTHER' ? unit.task.label : '',
      detail: unit.task?.detail ?? '',
      sector: unit.task?.sector ?? '',
      groupId: unit.task?.groupId ?? '',
    });
  }

  protected patchTask(changes: Partial<TaskDraft>) {
    this.$task.update((task) => task && { ...task, ...changes });
  }

  protected saveTask() {
    const task = this.$task();
    if (!task?.kind || !this.$taskValid()) return;
    this.$send.emit({
      type: 'TASK_ASSIGNED',
      unitDispatchId: task.unit.dispatchId,
      task: {
        kind: task.kind,
        label: task.kind === 'OTHER' ? task.label.trim() : null,
        detail: task.detail.trim() || null,
        sector: task.sector || null,
        groupId: task.groupId || null,
      },
    });
    this.$task.set(null);
  }

  protected clearTask(unit: BoardUnit) {
    this.$send.emit({ type: 'TASK_CLEARED', unitDispatchId: unit.dispatchId });
    this.$task.set(null);
  }

  protected openReassess() {
    this.$note.set('');
    this.$reassessOpen.set(true);
  }

  protected reassess() {
    const note = this.$note().trim();
    this.$send.emit({ type: 'REASSESSED', ...(note ? { note } : {}) });
    this.$reassessOpen.set(false);
  }

  protected openTransfer() {
    this.$note.set('');
    this.$to.set(null);
    this.$briefing.set(EMPTY_BRIEFING);
    this.$transferOpen.set(true);
  }

  protected setBriefing(key: keyof BoardBriefing, value: boolean) {
    this.$briefing.update((briefing) => ({ ...briefing, [key]: value }));
  }

  protected transfer() {
    const to = this.$to();
    if (!to) return;
    const note = this.$note().trim();
    this.$send.emit({ type: 'COMMAND_TRANSFERRED', toFirefighterId: to, briefing: this.$briefing(), ...(note ? { note } : {}) });
    this.$transferOpen.set(false);
  }

  protected requestShortcut(key: string) {
    const shortcut = REQUEST_SHORTCUTS.find((item) => item.key === key);
    if (shortcut) this.$send.emit({ type: 'COMMAND_REQUESTED', request: { id: crypto.randomUUID(), ...shortcut.request } });
  }

  protected openRequest(kind: CommandRequestKind) {
    this.$request.set({ kind, agencyCode: '', detail: '' });
  }

  protected patchRequest(changes: Partial<RequestDraft>) {
    this.$request.update((request) => request && { ...request, ...changes });
  }

  protected sendRequest() {
    const request = this.$request();
    if (!request || !this.$requestValid()) return;
    const detail = request.detail.trim() || null;
    this.$send.emit({
      type: 'COMMAND_REQUESTED',
      request: { id: crypto.randomUUID(), kind: request.kind, ...(request.kind === 'AGENCY' ? { agencyCode: request.agencyCode.trim() } : {}), detail },
    });
    this.$request.set(null);
  }

}
