import { bannerDetail, ContingencyBanner } from 'src/app/shared/contingency';
import { UnitMutualAidComponent } from '../../ui/unit-mutual-aid.component';
import { ContingencyBannerComponent } from 'src/ui';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonComponent, ChipVariant, ConfirmService, ToastService, HeadingComponent, IconComponent, MapAed, MapHydrant, MapMarker, MapPoint, NoticeComponent, TplTabletUnitComponent, UnitHeaderComponent, SKELETONS } from 'src/ui';
import {
  CannotDepartReason,
  clockTime,
  CrewSelection,
  duration,
  EVENT_REJECTION_LABELS,
  EventInput,
  localEventText,
  TabletRadioAction,
  UnitDeviceStore,
  UnitAeds,
  UnitHydrants,
  UnitStore,
  UnitTacticalMap,
  UnitWildfire,
  UnitCommandBoard,
  UnitTaskForce,
  UnitLogisticsStore,
  UnitPersonnel,
  TabletDispatch,
  VEHICLE_TYPE_LABELS,
} from '../../data-access';
import { incidentTitle } from 'src/app/shared/drills';
import { nearbyIds, toMapHydrants } from 'src/app/shared/hydrants';
import { nearbyAedIds, toMapAeds } from 'src/app/shared/aeds';
import { TacticalMapComponent } from 'src/app/shared/tactical-map';
import { UnitWildfireAlertComponent } from '../../ui/unit-wildfire-alert.component';
import { commandModeLabel } from 'src/app/shared/command';
import { BoardView, CommandBoardComponent, taskText } from 'src/app/shared/command-board';
import { durationText, labelSectorAreas, liveRelief, qualificationTexts, TaskForceComponent, taskForceMarkInfo } from 'src/app/shared/task-force';
import { PersonnelBoardComponent, personnelSummary, PersonnelSummaryComponent } from 'src/app/shared/personnel';
import { VehicleLogComponent } from '../../ui/vehicle-log.component';
import { UnitAlarmComponent } from '../../ui/unit-alarm.component';
import { UnitEnRouteComponent } from '../../ui/unit-en-route.component';
import { UnitEventSheetComponent, UnitSheetKind } from '../../ui/unit-event-sheet.component';
import { UnitDamageSheetComponent } from '../../ui/unit-damage-sheet.component';
import { HydrantStatusReport, HydrantStatusSheetComponent, HydrantStatusView } from 'src/app/shared/hydrants';
import { AedStatusReport, AedStatusSheetComponent, AedStatusView, aedOpenNow, hoursText } from 'src/app/shared/aeds';
import { UnitOnSceneComponent } from '../../ui/unit-on-scene.component';
import { UnitRestComponent } from '../../ui/unit-rest.component';
import { UnitMaydayComponent } from '../../ui/unit-mayday.component';

type View = 'loading' | 'error' | 'rest' | 'alarm' | 'en-route' | 'on-scene';

/**
 * Tablet del carro (`/unit`, M6 · T-044/T-045): una sola pantalla que cambia con el despacho en curso. En reposo pide
 * quién conduce; con una alarma muestra la alarma a pantalla completa; en ruta y en el lugar, sus pantallas. Al marcar
 * 6-10 lleva al cierre de la bitácora. Todo toque es un evento de la cola sin señal: se ve al instante y sale en lote.
 */
import { LogisticsComponent, logisticsPeople, logisticsSectors, UnitLogisticsComponent } from 'src/app/shared/logistics';
@Component({
  selector: 'app-unit-home',
  imports: [UnitMutualAidComponent, ContingencyBannerComponent, ...SKELETONS,
    ButtonComponent,
    HeadingComponent,
    IconComponent,
    TacticalMapComponent,
    UnitWildfireAlertComponent,
    UnitDamageSheetComponent,
    CommandBoardComponent,
    TaskForceComponent,
    LogisticsComponent,
    UnitLogisticsComponent,
    PersonnelBoardComponent,
    PersonnelSummaryComponent,
    VehicleLogComponent,
    NoticeComponent,
    TplTabletUnitComponent,
    UnitAlarmComponent,
    UnitEnRouteComponent,
    UnitEventSheetComponent,
    UnitHeaderComponent,
    UnitMaydayComponent,
    AedStatusSheetComponent,
    HydrantStatusSheetComponent,
    UnitOnSceneComponent,
    UnitRestComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = $state();
    @let dispatch = $dispatch();
    @if ($view() === 'alarm' && state && dispatch) {
      <app-unit-alarm
        [vehicleCode]="state.vehicle.code"
        [incident]="dispatch.incident"
        [dispatch]="dispatch"
        [distanceMeters]="dispatch.distanceMeters"
        [otherVehicles]="dispatch.otherVehicles"
        [candidates]="dispatch.crewCandidates"
        [alertedAt]="dispatch.alertedAt"
        [now]="$now()"
        [vehiclePosition]="$position()"
        [declined]="$declined()"
        ring
        (depart)="depart($event)"
        (cannotDepart)="cannotDepart($event.reason, $event.note)" />
      <app-unit-mayday rescue rescueOnly [sound]="false" [button]="false" />
    } @else {
      <app-tpl-tablet-unit>
        <app-unit-header
          tplHeader
          [tenantName]="$tenantName()"
          [code]="state?.vehicle?.code ?? $pairingCode()"
          [title]="$title()"
          [detail]="$detail()"
          [status]="$status().label"
          [statusVariant]="$status().variant">
          <ng-container unitHeaderEnd>
            @if (dispatch?.incident?.type; as type) {
              <span class="text-body-lg text-muted-foreground font-mono whitespace-nowrap">{{ type.code }} · {{ $elapsed() }}</span>
            }
            @if ($outbox.$pendingCount() || $outbox.$offline()) {
              <span class="text-body text-warning flex items-center gap-1.5 whitespace-nowrap" role="status">
                <app-icon [name]="$outbox.$offline() ? 'wifi-off' : 'clock'" [size]="18" />
                {{ $outbox.$offline() ? 'Sin señal' : 'Enviando' }}{{ $outbox.$pendingCount() ? ' · ' + $outbox.$pendingCount() + ' por enviar' : '' }}
              </span>
            }
            @if (dispatch && dispatch.crew.length) {
              <button type="button" class="text-body text-muted-foreground min-h-touch truncate rounded-lg px-2 underline-offset-4 hover:underline" (click)="$sheet.set('operator')">
                Opera: {{ $operatorName() }}
              </button>
            }
          </ng-container>
        </app-unit-header>

        @for (rejection of $outbox.$rejections(); track rejection.event.id) {
          <app-notice variant="warning" dismissible (dismissed)="$outbox.dismissRejections()">
            «{{ text(rejection.event) }}» no se registró: {{ rejectionLabel(rejection.code) }}.
          </app-notice>
        }

        <!-- Contrato 40: la franja de contingencia del cuerpo. -->
        @if (state?.contingency; as contingency) {
          <app-contingency-banner compact [level]="contingency.level" [name]="contingency.name" [detail]="contingencyDetail(contingency)" [drill]="contingency.isDrill" />
        }

        <!-- Contrato 36: la franja roja del MAYDAY y «Bombero en peligro» (en el lugar); el carro enviado ve «Ir al rescate». -->
        @if (dispatch && ($view() === 'en-route' || $view() === 'on-scene')) {
          <app-unit-mayday rescue [button]="$view() === 'on-scene'" />
        }

        @if (dispatch && ($view() === 'en-route' || $view() === 'on-scene')) {
          @if ($showBoard()) {
            <div class="flex flex-wrap items-center gap-3">
              <p class="text-body text-muted-foreground grow">Esta tablet es el puesto de mando{{ $sciLabel() ? ' · ' + $sciLabel() : '' }}.</p>
              <button app-button type="button" variant="outline" (click)="board.$open.set(false)">
                <app-icon name="truck" [size]="20" />
                Pantalla del carro
              </button>
            </div>
          } @else {
            @if (dispatch.commandPost) {
              <app-notice variant="info" icon="flag">
                <span class="flex flex-wrap items-center justify-between gap-3">
                  Esta tablet es el puesto de mando de la emergencia{{ $sciLabel() ? ' · ' + $sciLabel() : '' }}.
                  <button app-button type="button" (click)="board.$open.set(true)">
                    <app-icon name="layout-grid" [size]="20" />
                    Tablero de mando
                  </button>
                </span>
              </app-notice>
            }
            <!-- Contrato 61: el carro va de apoyo a otro cuerpo (su sector, su tarea y lo que comparte ese cuerpo). -->
            @if (dispatch.mutualAid; as aid) {
              <app-unit-mutual-aid [aid]="aid" />
            }
            <!-- Contrato 34: la tarea de este carro y quién está a cargo, en toda tablet despachada. -->
            <p class="text-body flex flex-wrap items-center gap-x-4 gap-y-1">
              <span class="inline-flex items-center gap-1.5">
                <app-icon name="flag" [size]="18" class="text-muted-foreground" />
                <b>Tarea:</b> {{ taskLine(dispatch.task) }}
              </span>
              <span class="text-muted-foreground">{{ commanderLine(dispatch.incident.commander) }}</span>
              <!-- Contrato 53: el sector de este carro, su jefe y su canal. -->
              @if (dispatch.sector; as sector) {
                <span class="inline-flex items-center gap-1.5">
                  <app-icon name="layers" [size]="18" class="text-muted-foreground" />
                  <b>Sector:</b> {{ sector.code ? sector.code + ' · ' : '' }}{{ sector.name }}{{ sector.radioChannel ? ' · ' + sector.radioChannel : '' }}{{ sector.leaderName ? ' · jefe ' + sector.leaderName : '' }}
                </span>
              }
              @if ($crewRelief(); as relief) {
                <span class="inline-flex items-center gap-1.5 font-bold" [class.text-destructive]="relief.due" [class.text-warning]="!relief.due">
                  <app-icon [name]="relief.due ? 'triangle-alert' : 'clock'" [size]="18" />
                  {{ relief.text }}
                </span>
              }
              <!-- Contrato 40: parte de un evento mayor. -->
              @if (state?.majorEvent; as event) {
                <span class="inline-flex items-center gap-1.5"><app-icon name="layers" [size]="18" class="text-muted-foreground" /><b>Evento:</b> {{ event.name }}{{ event.coordinator?.name ? ' · coordina ' + event.coordinator!.name : '' }}</span>
              }
              <!-- Contrato 35: la ERA de la tripulación (el control de personal es del puesto de mando). -->
              @if ($view() === 'on-scene') {
                <button app-button type="button" variant="tonal" class="ml-auto" (click)="personnel.$open.set(true)">
                  <app-icon name="gauge" [size]="20" />
                  {{ dispatch.commandPost ? 'Control de personal' : 'ERA de la tripulación' }}
                </button>
              }
            </p>
          }
        }

        <!-- Contrato 54: la logística de este carro (cisterna, pedidos y combustible); en reposo, solo combustible. -->
        @if (state && !$showBoard() && ($view() === 'on-scene' || $view() === 'en-route' || $view() === 'rest')) {
          <app-unit-logistics class="bg-card border-border rounded-card border p-4" [unit]="$view() === 'rest' ? null : logistics.$unit()" [vehicleId]="state.vehicle.id" [send]="logistics.send" />
        }

        @if ($showBoard()) {
          @if (board.$board(); as commandBoard) {
            <!-- Con un MAYDAY arriba, el tablero conserva su alto y la pantalla baja (no se aplasta). -->
            <app-command-board
              class="flex-1"
              [class.min-h-svh]="!!dispatch?.incident?.maydays?.length"
              [board]="commandBoard"
              [heading]="$boardHeading()"
              [subheading]="dispatch?.incident?.address ?? null"
              [elapsed]="$elapsed()"
              [now]="$now()"
              [editable]="!commandBoard.frozen"
              [milestones]="true"
              [taskForce]="!!taskForce.$taskForce()"
              [logistics]="!!logistics.$panel()"
              [(view)]="$boardView"
              (send)="board.send($event)">
              <app-personnel-summary boardPersonnel [summary]="$personnelSummary() ?? commandBoard.personnel" [now]="$now()" (open)="personnel.$open.set(true)" />
              <!-- Contrato 53: la fuerza de tarea desde el puesto de mando, por la cola sin señal. -->
              @if (taskForce.$taskForce(); as tf) {
                <app-task-force
                  boardTaskForce
                  [taskForce]="tf"
                  [incidentId]="dispatch!.incident.id"
                  [fetchedAt]="taskForce.$fetchedAt()"
                  [now]="$now()"
                  [editable]="!commandBoard.frozen"
                  [marks]="tactical.$map()?.marks ?? []"
                  [center]="dispatch!.incident.location"
                  [areaWriter]="$view() === 'on-scene' ? tactical.writer : null"
                  [send]="taskForce.send" />
              }
              <!-- Contrato 54: la logística entera desde el puesto de mando, por la cola de la tablet. -->
              @if (logistics.$panel(); as lg) {
                <app-logistics
                  boardLogistics
                  [logistics]="lg"
                  [incidentId]="dispatch!.incident.id"
                  [now]="$now().getTime()"
                  [editable]="!lg.frozen"
                  [canAppoint]="true"
                  [send]="logistics.send"
                  [sectors]="$logisticsSectors()"
                  [people]="$logisticsPeople()"
                  [center]="dispatch!.incident.location" />
              }
              <app-tactical-map
                boardMap
                class="rounded-card border-border h-full min-h-96 border"
                [label]="'Mapa táctico de la ' + $incidentTitle()"
                [center]="dispatch!.incident.location!"
                [map]="$map()"
                [markers]="$tacticalMarkers()"
                [hydrants]="$tacticalHydrants()"
                [aeds]="$tacticalAeds()"
                [vehiclePoints]="$vehiclePoints()"
                [wildfire]="wildfire.$wildfire()"
                [writer]="$view() === 'on-scene' ? tactical.writer : null"
                [markInfo]="$markInfo()"
                (markInfoAction)="$boardView.set('taskForce')"
                (hydrantClick)="catalog.select($event)"
                (aedClick)="aedCatalog.select($event)" />
              <app-vehicle-log boardLog [dispatchId]="dispatch!.dispatchId" [vehicleCode]="state!.vehicle.code" />
            </app-command-board>
          } @else {
            <div class="flex flex-col gap-4" role="status">
              <span class="sr-only">Cargando el tablero de mando…</span>
              <app-skeleton size="3xl" shape="card" />
            </div>
          }
        } @else {
        @switch ($view()) {
          @case ('rest') {
            <app-unit-rest [state]="state!" />
          }
          @case ('en-route') {
            <app-unit-en-route [dispatch]="dispatch!" [vehicleCode]="state!.vehicle.code" [vehiclePosition]="$position()" (openSheet)="$sheet.set($event)" (arrived)="radio('MARK_ON_SCENE')" />
          }
          @case ('on-scene') {
            <app-unit-on-scene
              [dispatch]="dispatch!"
              [vehicleCode]="state!.vehicle.code"
              [pumpHours]="state!.vehicle.pumpHours"
              [tankLiters]="state!.vehicle.waterTankLiters"
              [vehiclePosition]="$position()"
              [now]="$now()"
              (openSheet)="$sheet.set($event)"
              [wildfire]="wildfire.$active()"
              (damage)="$damageOpen.set(true)"
              (radio)="radio($event)"
              (pump)="event({ type: $event })"
              (disconnectHydrant)="disconnectHydrant()" />
          }
          @case ('error') {
            <app-notice variant="critical">No hay conexión. La tablet sigue intentando; lo que marques se guarda y se enviará al recuperarla.</app-notice>
          }
          @default {
            <div class="flex flex-col gap-4" role="status">
              <span class="sr-only">Cargando el carro…</span>
              <app-skeleton size="2xl" shape="card" />
              <div class="grid grid-cols-3 gap-3">
                @for (tile of [1, 2, 3]; track tile) {
                  <app-skeleton size="lg" shape="tile" />
                }
              </div>
            </div>
          }
        }
        }
      </app-tpl-tablet-unit>
    }

    <!-- Contrato 52: la alerta forestal encima de todo, con su tono, hasta «Visto». -->
    <app-unit-wildfire-alert />

    <app-unit-damage-sheet [open]="$damageOpen()" [vehiclePosition]="$position()" (dismiss)="$damageOpen.set(false)" />

    <app-unit-event-sheet
      [kind]="$sheet()"
      [crew]="dispatch?.crew ?? []"
      [operatorId]="$operatorId()"
      [hydrants]="dispatch?.incident?.nearbyHydrants?.hydrants ?? []"
      (submitted)="event($event); $sheet.set(null)"
      (radio)="radio($event); $sheet.set(null)"
      (operatorChosen)="setOperator($event)"
      (dismiss)="$sheet.set(null)" />

    <app-hydrant-status-sheet [hydrant]="$selectedHydrant()" [connectable]="$view() === 'on-scene'"
      [connected]="!!$selectedHydrant() && dispatch?.water?.hydrantId === $selectedHydrant()!.id"
      (submitted)="reportHydrant($event)"
      (connect)="connectHydrant($event)"
      (disconnect)="disconnectHydrant()" (dismiss)="catalog.select(null)" />

    @if (tactical.$open() && dispatch?.incident?.location; as location) {
      <div class="bg-background fixed inset-0 z-40 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="unit-tactical-title">
        <header class="border-border flex items-center gap-3 border-b px-4 py-2">
          <h2 id="unit-tactical-title" app-heading level="card-title" class="grow">Mapa táctico · {{ $incidentTitle() }}</h2>
          @if ($view() !== 'on-scene') {
            <span class="text-body text-muted-foreground">Se marca al llegar al lugar.</span>
          }
          <button app-button type="button" variant="outline" (click)="tactical.$open.set(false)">
            <app-icon name="x" [size]="20" />
            Cerrar
          </button>
        </header>
        <app-tactical-map
          class="min-h-0 flex-1"
          [label]="'Mapa táctico de la ' + $incidentTitle()"
          [center]="location"
          [map]="$map()"
          [markers]="$tacticalMarkers()"
          [hydrants]="$tacticalHydrants()"
          [aeds]="$tacticalAeds()"
          [vehiclePoints]="$vehiclePoints()"
          [wildfire]="wildfire.$wildfire()"
          [writer]="$view() === 'on-scene' ? tactical.writer : null"
          (hydrantClick)="catalog.select($event)"
          (aedClick)="aedCatalog.select($event)" />
        <div class="absolute inset-x-4 top-16 z-10"><app-unit-mayday compact [sound]="false" [button]="false" /></div>
      </div>
    }

    @if (personnel.$open() && dispatch) {
      <div class="bg-background fixed inset-0 z-40 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="unit-personnel-title">
        <header class="border-border flex items-center gap-3 border-b px-4 py-2">
          <h2 id="unit-personnel-title" app-heading level="card-title" class="grow">{{ personnel.$commandPost() ? 'Personal y ERA' : 'ERA de la tripulación' }} · {{ $incidentTitle() }}</h2>
          <button app-button type="button" variant="outline" (click)="personnel.$open.set(false)">
            <app-icon name="x" [size]="20" />
            Cerrar
          </button>
        </header>
        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <app-unit-mayday #personnelMayday compact [sound]="false" [button]="false" />
          @for (rejection of $outbox.$rejections(); track rejection.event.id) {
            <app-notice variant="warning" dismissible (dismissed)="$outbox.dismissRejections()">
              «{{ text(rejection.event) }}» no se registró: {{ rejectionLabel(rejection.code) }}.
            </app-notice>
          }
          @if (personnel.$personnel(); as data) {
            <app-personnel-board
              [personnel]="data"
              [now]="$now()"
              [tasks]="personnel.$tasks()"
              [canAccount]="personnel.$commandPost()"
              [canEra]="true"
              [mayday]="$view() === 'on-scene'"
              [inMayday]="personnelMayday.$inMayday()"
              (send)="personnel.send($event)"
              (declareMayday)="personnelMayday.declare([$event])" />
          } @else {
            <div role="status"><span class="sr-only">Cargando el control de personal…</span><app-skeleton size="3xl" shape="card" /></div>
          }
        </div>
      </div>
    }

    <app-aed-status-sheet [aed]="$selectedAed()" (submitted)="reportAed($event)" (dismiss)="aedCatalog.select(null)" />
  `,
})
export class UnitHomeComponent {
  protected contingencyDetail(contingency: ContingencyBanner): string {
    return bannerDetail(contingency);
  }

  readonly #store = inject(UnitStore);
  readonly #device = inject(UnitDeviceStore);
  readonly #router = inject(Router);
  readonly #confirm = inject(ConfirmService);
  readonly #toast = inject(ToastService);

  protected readonly $outbox = this.#store.outbox;
  protected readonly $state = this.#store.$state;
  protected readonly $dispatch = this.#store.$dispatch;
  protected readonly $now = this.#store.$now;
  protected readonly $position = this.#store.$position;
  protected readonly $sheet = signal<UnitSheetKind | null>(null);
  protected readonly $damageOpen = signal(false);
  protected readonly catalog = inject(UnitHydrants);
  /** El grifo tocado: del catastro guardado o, si todavía no llega, de los cercanos de la emergencia. */
  protected readonly $selectedHydrant = computed<HydrantStatusView | null>(() => {
    const id = this.catalog.$selectedId();
    if (!id) return null;
    const nearby = this.$dispatch()?.incident.nearbyHydrants;
    const fromNearby = [...(nearby?.hydrants ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((hydrant) => hydrant.id === id);
    return this.catalog.find(id) ?? fromNearby ?? null;
  });
  protected readonly aedCatalog = inject(UnitAeds);
  /** El DEA tocado: del catastro guardado o, si todavía no llega, de los cercanos de la emergencia. */
  protected readonly $selectedAed = computed<AedStatusView | null>(() => {
    const id = this.aedCatalog.$selectedId();
    if (!id) return null;
    const saved = this.aedCatalog.$selected();
    if (saved) return { ...saved, openNow: aedOpenNow(saved, this.aedCatalog.$timeZone()), hoursText: saved.alwaysOpen ? 'A toda hora' : hoursText(saved.hours) || null };
    const nearby = this.$dispatch()?.incident.nearbyAeds;
    return [...(nearby?.aeds ?? []), ...(nearby?.nearestOutside ? [nearby.nearestOutside] : [])].find((aed) => aed.id === id) ?? null;
  });
  protected readonly text = localEventText;
  /** Contrato 34: la tablet puesto de mando muestra el tablero (con el mapa táctico al centro) o la pantalla del carro. */
  protected readonly board = inject(UnitCommandBoard);
  /** Contrato 35: control de personal y ERA, sobre la pantalla del carro o el tablero. */
  protected readonly personnel = inject(UnitPersonnel);
  protected readonly $personnelSummary = computed(() => {
    const data = this.personnel.$personnel();
    return data ? personnelSummary(data, this.$now()) : null;
  });
  protected readonly $showBoard = computed(() => !!this.$dispatch()?.commandPost && !!this.$dispatch()?.incident.location && this.board.$open() && (this.$view() === 'en-route' || this.$view() === 'on-scene'));
  protected readonly $boardHeading = computed(() => {
    const incident = this.$dispatch()?.incident;
    if (!incident) return '';
    return `${incident.type ? incident.type.code + ' · ' : ''}Puesto de mando · ${incident.type?.name ?? this.$incidentTitle()}`;
  });
  protected taskLine(task: TabletDispatch['task']): string {
    return task ? `${taskText(task)} · desde ${clockTime(task.assignedAt)}` : 'sin tarea';
  }
  protected commanderLine(commander: TabletDispatch['incident']['commander']): string {
    if (!commander) return 'Sin oficial a cargo';
    const rank = commander.roleName && !commander.name.startsWith(commander.roleName) ? commander.roleName + ' ' : '';
    return `A cargo: ${rank}${commander.name}`;
  }
  /** «SCI completo · simulacro» (contrato 33), solo con SCI completo. */
  protected readonly $sciLabel = computed(() => {
    const incident = this.$dispatch()?.incident;
    return incident ? commandModeLabel(incident.command?.effectiveSci, incident.isDrill) : null;
  });

  /** Contrato 32: el mapa táctico a pantalla completa; en ruta solo se mira (decisión 1). */
  protected readonly tactical = inject(UnitTacticalMap);
  /** Contrato 53: la fuerza de tarea (el puesto de mando, todo; otro carro, su sector y su tripulación). */
  protected readonly taskForce = inject(UnitTaskForce);
  /** Contrato 53: la ficha de las zonas de la fuerza de tarea al tocarlas; «Abrir en la fuerza de tarea» cambia la vista. */
  protected readonly $markInfo = computed(() => taskForceMarkInfo(this.taskForce.$taskForce(), this.tactical.$map()?.marks ?? []));
  protected readonly $boardView = signal<BoardView>('board');
  protected readonly logistics = inject(UnitLogisticsStore);
  protected readonly $logisticsSectors = computed(() => logisticsSectors(this.taskForce.$taskForce()?.sectors));
  protected readonly $logisticsPeople = computed(() => logisticsPeople(this.taskForce.$taskForce()?.people));
  protected readonly $map = computed(() => labelSectorAreas(this.tactical.$map(), this.taskForce.$taskForce()));
  /** «Relevo · 12 h 05 min en terreno», «Relevo pronto» o el aviso de curso o EPP forestal de la tripulación. */
  protected readonly $crewRelief = computed(() => {
    const tf = this.taskForce.$taskForce();
    const dispatchId = this.$dispatch()?.dispatchId;
    if (!tf || !dispatchId) return null;
    const crew = tf.people.filter((person) => person.dispatchId === dispatchId && person.inField);
    const rows = crew.map((person) => liveRelief(person, this.taskForce.$fetchedAt(), this.$now()));
    const max = Math.max(0, ...rows.map((row) => row.fieldMinutes));
    if (rows.some((row) => row.due)) return { due: true, text: `Relevo · ${durationText(max)} en terreno` };
    if (rows.some((row) => row.soon)) return { due: false, text: `Relevo pronto · ${durationText(max)} en terreno` };
    const warnings = crew.filter((person) => qualificationTexts(person.qualification).length).length;
    return warnings ? { due: false, text: `${warnings} sin curso o EPP forestal` } : null;
  });
  protected readonly wildfire = inject(UnitWildfire);
  protected readonly $incidentTitle = computed(() => {
    const incident = this.$dispatch()?.incident;
    return incident ? incidentTitle(incident.number, incident.isDrill) : '';
  });
  protected readonly $tacticalMarkers = computed<MapMarker[]>(() => {
    const dispatch = this.$dispatch();
    const markers: MapMarker[] = [];
    if (dispatch?.incident.location) markers.push({ id: 'incident', kind: 'incident', point: dispatch.incident.location, label: '!', title: this.$incidentTitle(), tone: 'alarm' });
    const position = this.$position();
    const code = this.$state()?.vehicle.code ?? '';
    if (position) markers.push({ id: 'vehicle', kind: 'vehicle', point: position, label: code, title: `${code}, este carro`, tone: 'warning' });
    return markers;
  });
  protected readonly $tacticalHydrants = computed<MapHydrant[]>(() => toMapHydrants(this.catalog.$hydrants(), nearbyIds(this.$dispatch()?.incident.nearbyHydrants)));
  protected readonly $tacticalAeds = computed<MapAed[]>(() => toMapAeds(this.aedCatalog.$aeds(), this.aedCatalog.$timeZone(), nearbyAedIds(this.$dispatch()?.incident.nearbyAeds), this.$now()));
  protected readonly $vehiclePoints = computed(() => {
    const vehicleId = this.$state()?.vehicle.id;
    const position = this.$position();
    return new Map<string, MapPoint>(vehicleId && position ? [[vehicleId, position]] : []);
  });

  protected readonly $declined = computed<CannotDepartReason | null>(() => {
    const dispatch = this.$dispatch();
    return dispatch ? (this.#store.$declined()[dispatch.dispatchId] ?? null) : null;
  });
  protected readonly $view = computed<View>(() => {
    const state = this.$state();
    if (!state) return this.#store.$loadError() ? 'error' : 'loading';
    const status = state.dispatch?.status;
    if (status === 'ALERTED') return 'alarm';
    if (status === 'EN_ROUTE') return 'en-route';
    if (status === 'ON_SCENE' || status === 'LEAVING_SCENE') return 'on-scene';
    return 'rest';
  });

  protected readonly $tenantName = computed(() => this.#device.$pairing()?.tenantName ?? '');
  protected readonly $pairingCode = computed(() => this.#device.$pairing()?.vehicle.code ?? '');
  protected readonly $title = computed(() => {
    const vehicle = this.$state()?.vehicle ?? this.#device.$pairing()?.vehicle;
    return vehicle ? `${VEHICLE_TYPE_LABELS[vehicle.type]}${vehicle.companyNumber ? ` · ${vehicle.companyNumber}ª Compañía` : ''}` : '';
  });
  protected readonly $detail = computed(() => {
    const state = this.$state();
    if (!state) return null;
    const dispatch = state.dispatch;
    if (!dispatch?.crew.length) return state.vehicle.station.name;
    const driver = dispatch.crew.find((member) => member.role === 'DRIVER');
    return `${driver ? `Maquinista: ${driver.name} · ` : ''}${dispatch.crew.length} a bordo`;
  });
  protected readonly $status = computed<{ label: string; variant: ChipVariant }>(() => {
    const state = this.$state();
    const dispatch = state?.dispatch;
    if (!state) return { label: '', variant: 'neutral' };
    switch (dispatch?.status) {
      case 'EN_ROUTE':
        return { label: `En ruta · salió ${clockTime(dispatch.departedAt ?? dispatch.statusAt)}`, variant: 'warning' };
      case 'ON_SCENE':
        return { label: `En el lugar · desde ${clockTime(dispatch.arrivedAt ?? dispatch.statusAt)}`, variant: 'critical' };
      case 'LEAVING_SCENE':
        return { label: `Retirándose · ${clockTime(dispatch.statusAt)}`, variant: 'info' };
    }
    return state.vehicle.status === 'OUT_OF_SERVICE' ? { label: 'Fuera de servicio', variant: 'neutral' } : { label: 'Disponible en el cuartel', variant: 'success' };
  });
  protected readonly $elapsed = computed(() => {
    const createdAt = this.$dispatch()?.incident.createdAt;
    return createdAt ? duration(createdAt, this.$now()) : '';
  });
  protected readonly $operatorId = computed(() => {
    const dispatch = this.$dispatch();
    const operator = this.#store.$operator();
    return operator && operator.dispatchId === dispatch?.dispatchId ? operator.firefighterId : (dispatch?.crew.find((member) => member.role === 'DRIVER')?.firefighterId ?? null);
  });
  protected readonly $operatorName = computed(() => this.$dispatch()?.crew.find((member) => member.firefighterId === this.$operatorId())?.name ?? 'elige');

  protected depart(crew: CrewSelection[]) {
    const dispatch = this.$dispatch();
    if (dispatch) this.#store.undoDecline(dispatch.dispatchId);
    this.#store.depart(crew);
  }

  protected cannotDepart(reason: CannotDepartReason, note: string | undefined) {
    this.#store.cannotDepart(reason, note);
  }

  protected radio(action: TabletRadioAction) {
    const dispatchId = this.$dispatch()?.dispatchId;
    this.#store.radio(action);
    // 6-10: la salida terminó; se cierra la bitácora cuando el maquinista quiera, pero se le ofrece de inmediato.
    if (action === 'MARK_IN_STATION' && dispatchId) void this.#router.navigate(['/unit/close', dispatchId]);
  }

  protected event(input: EventInput) {
    this.#store.event(input);
    // Contrato 33: la tablet no ve quién está a cargo; el aviso confirma que el 7-0 quedó marcado.
    if (input.type === 'TAKE_COMMAND') {
      const name = this.$dispatch()?.crew.find((member) => member.firefighterId === input.firefighterId)?.name ?? 'La persona elegida';
      this.#toast.show(`${name} queda a cargo (7-0). Si ya lo estaba, no cambia nada.`, 'success');
    }
  }

  /** «Conectado a grifo» desde el mapa o los cercanos: con el id del catastro, el backend pone su código. */
  protected connectHydrant(hydrant: HydrantStatusView) {
    this.#store.event({ type: 'HYDRANT_CONNECTED', hydrant: hydrant.code, hydrantId: hydrant.id });
    this.catalog.select(null);
  }

  /** Contrato 21: con confirmación, porque un toque por error corta el registro del agua (decisión 2). */
  protected async disconnectHydrant() {
    const hydrant = this.$dispatch()?.water.hydrant;
    if (!hydrant) return;
    const accepted = await this.#confirm.ask({
      title: `Desconectar de ${hydrant}`,
      message: `${this.$state()?.vehicle.code ?? 'El carro'} deja de tomar agua de ${hydrant}. Queda en la bitácora.`,
      confirmText: 'Desconectar',
    });
    if (!accepted) return;
    this.#store.event({ type: 'HYDRANT_DISCONNECTED' });
    this.catalog.select(null);
  }

  protected reportHydrant(report: HydrantStatusReport) {
    this.#store.event({ type: 'HYDRANT_STATUS_REPORTED', ...report });
    this.catalog.select(null);
  }

  protected reportAed(report: AedStatusReport) {
    this.#store.event({ type: 'AED_STATUS_REPORTED', ...report });
    this.aedCatalog.select(null);
  }

  protected setOperator(firefighterId: string) {
    this.#store.setOperator(firefighterId);
    this.$sheet.set(null);
  }

  protected rejectionLabel(code: string): string {
    return EVENT_REJECTION_LABELS[code] ?? 'el backend lo rechazó';
  }
}
