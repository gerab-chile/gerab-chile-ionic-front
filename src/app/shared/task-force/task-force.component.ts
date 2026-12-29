import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ThemeService } from 'src/app/core/services/theme.service';
import { environment } from 'src/environments/environment';
import type { TacticalMapWriter } from 'src/app/shared/tactical-map/tactical-map.component';
import { TACTICAL_KINDS, TACTICAL_LAYERS, TacticalLayer, TacticalMark, TacticalMarkKind, toMapShapes, WILDFIRE_LAYERS } from 'src/app/shared/tactical-map/tactical-map';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  ChipComponent,
  ChipVariant,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapPoint,
  NoticeComponent,
  QrCodeComponent,
  SectionLabelComponent,
  SelectComponent,
} from 'src/ui';
import { forgetRest, recallRest, rememberRest } from './rest-memory';
import {
  AGENCIES,
  AGENCY_LABELS,
  durationText,
  EXTERNAL_STATUS,
  ExternalAgency,
  ExternalUnit,
  ExternalUnitKind,
  liveRelief,
  memberKey,
  memberOf,
  peopleOfUnit,
  qualificationTexts,
  Sector,
  SECTOR_KIND_LABELS,
  SECTOR_KINDS,
  SECTOR_STATUS,
  SECTOR_STATUSES,
  SectorKind,
  SectorStatus,
  sectorTitle,
  shiftChangeText,
  StagingUnit,
  TaskForce,
  TaskForceEventInput,
  UNIT_KIND_LABELS,
  UNIT_KINDS,
  mapZones,
  MapZone,
  sectorAreaError,
  sectorKindForZone,
  sectorAreaOptions,
  sectorContents,
} from './task-force';

/** Envía un evento por la cola de la pantalla y devuelve su id (para recordar un descanso), o null si no salió. */
export type TaskForceSender = (event: TaskForceEventInput) => Promise<string | null>;

type UnitRef = Readonly<{ dispatchId: string | null; externalUnitId: string | null; firefighterId: string | null; label: string; peopleCount: number }>;
interface SectorDraft { id: string; isNew: boolean; name: string; code: string; kind: SectorKind; leader: string; radioChannel: string; areaMarkId: string; objective: string; needs: string }
interface StatusDraft { sector: Sector; status: SectorStatus; objective: string; needs: string; note: string }
interface MoveDraft { unit: UnitRef; from: string | null; to: string | null }
interface RelieveDraft { unit: UnitRef; sectorId: string; by: string; relievedTo: 'REST' | 'RELEASE' }
interface ExternalDraft { id: string; isNew: boolean; agency: ExternalAgency; agencyName: string; callSign: string; kind: ExternalUnitKind; leaderName: string; leaderPhone: string; radioChannel: string; peopleCount: string; names: string; capabilities: string; arrived: boolean }
interface ConfirmDraft { unit: ExternalUnit; sectorId: string }

const OPERATING_KINDS: readonly SectorKind[] = ['OPERATIONS', 'STRUCTURE_PROTECTION'];
const TONE_VARIANTS: Record<string, ChipVariant> = { success: 'success', warning: 'warning', info: 'info', critical: 'critical', muted: 'neutral' };

/**
 * «Fuerza de tarea» (T-135, contrato 53): sectores con su jefe, canal, estado, objetivo, necesidades y unidades; área de
 * espera con las unidades «Por confirmar»; descanso; unidades externas sin cuenta, con el código de ingreso y la página
 * de cada una; y las horas en terreno de cada persona con el aviso de relevo y de curso o EPP forestal.
 *
 * - `editable`: quien está a cargo, la tablet de mando o el puesto de mando; con `central`, la central (sin relevos ni
 *   cambio de turno, como el backend).
 * - Sin `editable`, el jefe de un sector (`myFirefighterId`) cambia el estado, mueve y releva solo en su sector.
 * - Lo marcado sale por `send` (la cola de la pantalla); el código y la página de una unidad, por `checkIn` y
 *   `unitPage`, que la pantalla manda en línea.
 */
@Component({
  selector: 'app-task-force',
  imports: [MapComponent, 
    ButtonComponent,
    ChipComponent,
    ChoiceChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    NgTemplateOutlet,
    NoticeComponent,
    QrCodeComponent,
    SectionLabelComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  template: `
    @let tf = $taskForce();
    <header class="flex flex-wrap items-center gap-2">
      <h2 app-heading level="card-title" class="grow">Fuerza de tarea</h2>
      @if ($canExternal()) {
        <button app-button type="button" variant="tonal" (click)="openCheckIn()">
          <app-icon name="qr-code" [size]="20" />
          Código de ingreso
        </button>
        <button app-button type="button" variant="tonal" (click)="openExternal(null)">
          <app-icon name="user-plus" [size]="20" />
          Registrar unidad externa
        </button>
      }
      @if ($editable()) {
        <button app-button type="button" (click)="openSector(null)">
          <app-icon name="plus" [size]="20" />
          Nuevo sector
        </button>
      }
    </header>

    <div class="flex flex-wrap items-center gap-2" role="status">
      <app-chip>{{ $operating().length }} {{ $operating().length === 1 ? 'sector' : 'sectores' }}</app-chip>
      <app-chip>{{ $activeExternal().length }} {{ $activeExternal().length === 1 ? 'unidad externa' : 'unidades externas' }}</app-chip>
      @if ($relief().due) {
        <app-chip variant="critical" dot>Relevo · {{ $relief().due }}</app-chip>
      }
      @if ($relief().soon) {
        <app-chip variant="warning" dot>Relevo pronto · {{ $relief().soon }}</app-chip>
      }
      @if ($shift(); as shift) {
        <app-chip variant="info">{{ shift }}</app-chip>
      }
      @if ($canPeriod()) {
        <button app-button type="button" variant="text" (click)="openPeriod()">
          <app-icon name="clock" [size]="18" />
          {{ tf.operationalPeriod ? 'Cambiar turno' : 'Fijar cambio de turno' }}
        </button>
      }
    </div>

    @if (tf.frozen) {
      <app-notice variant="info">La emergencia está cerrada: la fuerza de tarea ya no cambia.</app-notice>
    }

    @for (unit of $pendingConfirmation(); track unit.id) {
      <app-notice variant="warning" icon="user-plus" title="Unidad por confirmar">
        <span class="flex flex-wrap items-center justify-between gap-3">
          <span>{{ unit.callSign }} · {{ unit.agencyName }} · {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}{{ unit.leaderName ? ' · ' + unit.leaderName : '' }}</span>
          @if ($canExternal()) {
            <span class="flex flex-wrap gap-2">
              <button app-button type="button" variant="outline" (click)="decline(unit)">
                <app-icon name="x" [size]="20" />
                Descartar
              </button>
              <button app-button type="button" (click)="openConfirm(unit)">
                <app-icon name="check" [size]="20" />
                Confirmar
              </button>
            </span>
          }
        </span>
      </app-notice>
    }

    <section class="flex flex-col gap-3" aria-labelledby="tf-sectors">
      <app-section-label id="tf-sectors">Sectores</app-section-label>
      <ul [class]="$layout() === 'columns' ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3' : 'flex flex-col gap-4'">
        @for (sector of $operating(); track sector.id) {
          @let status = sectorStatus(sector.status);
          @let stats = sectorStats(sector);
          <li class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" [class.border-warning]="!!stats.due">
            <div class="flex flex-wrap items-start gap-2">
              <div class="flex min-w-0 grow flex-col">
                <span class="text-body-lg font-bold">{{ title(sector) }}</span>
                <span class="text-body text-muted-foreground">{{ kindLabel(sector.kind) }}{{ sector.radioChannel ? ' · ' + sector.radioChannel : '' }}</span>
              </div>
              <app-chip [variant]="status.variant"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
            </div>
            <dl class="text-body grid gap-1">
              <div class="flex gap-2"><dt class="text-muted-foreground">Jefe:</dt><dd>{{ sector.leader?.name ?? 'Sin jefe' }}</dd></div>
              @if (sector.objective) {
                <div class="flex gap-2"><dt class="text-muted-foreground">Objetivo:</dt><dd>{{ sector.objective }}</dd></div>
              }
              @if (sector.needs) {
                <div class="text-warning flex gap-2 font-bold"><dt>Necesita:</dt><dd>{{ sector.needs }}</dd></div>
              }
            </dl>
            <div class="flex flex-wrap gap-2">
              <app-chip><app-icon name="users" [size]="14" />{{ stats.people }} en terreno</app-chip>
              @if (stats.maxMinutes) {
                <app-chip><app-icon name="clock" [size]="14" />Máx. {{ duration(stats.maxMinutes) }}</app-chip>
              }
              @if (stats.due) {
                <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Relevo · {{ stats.due }}</app-chip>
              }
              @if (stats.soon) {
                <app-chip variant="warning"><app-icon name="clock" [size]="14" />Relevo pronto · {{ stats.soon }}</app-chip>
              }
              @if (sector.qualificationWarnings) {
                <app-chip variant="warning"><app-icon name="triangle-alert" [size]="14" />{{ sector.qualificationWarnings }} sin curso o EPP forestal</app-chip>
              }
            </div>
            <!-- Lo que hay dentro de su área en el mapa táctico (focos, riesgos, zonas seguras…). -->
            @if ($contents().get(sector.id); as contents) {
              @if (contents.text) {
                <p class="text-body"><span class="text-muted-foreground">En su área:</span> {{ contents.text }}</p>
              }
              @if (contents.hazards.length) {
                <app-notice variant="warning" icon="triangle-alert">Riesgo en el sector: {{ contents.hazards.join(', ') }}</app-notice>
              }
            }
            <ul class="flex flex-col gap-2">
              @for (unit of sector.units; track key(unit)) {
                <ng-container [ngTemplateOutlet]="unitRow" [ngTemplateOutletContext]="{ $implicit: unit, sector }" />
              } @empty {
                <li class="text-body text-muted-foreground">Sin unidades.</li>
              }
            </ul>
            @if (canSector(sector)) {
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="tonal" (click)="openStatus(sector)">
                  <app-icon name="pencil" [size]="18" />
                  Estado y objetivo
                </button>
                @if ($editable()) {
                  <button app-button type="button" variant="text" (click)="openSector(sector)">Editar sector</button>
                }
              </div>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Todavía no hay sectores.{{ $editable() ? ' Crea uno con «Nuevo sector».' : '' }}</li>
        }
      </ul>
    </section>

    @if ($zones().length) {
      <section class="flex flex-col gap-3" aria-labelledby="tf-zones">
        <app-section-label id="tf-zones">Zonas del mapa</app-section-label>
        <ul class="flex flex-col gap-2">
          @for (zone of $zones(); track zone.id) {
            <li class="bg-card border-border rounded-card flex flex-wrap items-center gap-2 border p-3">
              <span class="flex min-w-0 grow flex-col">
                <span class="text-body font-bold">{{ zone.name ?? zoneKind(zone.kind) }}</span>
                @if (zoneDetail(zone); as detail) {
                  <span class="text-body text-muted-foreground">{{ detail }}</span>
                }
              </span>
              @if (zone.relation === 'AREA') {
                <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Es un sector</app-chip>
              } @else if (zone.relation === 'INSIDE') {
                <app-chip variant="info"><app-icon name="map-pin" [size]="14" />En un sector</app-chip>
              } @else {
                <app-chip><app-icon name="circle-dashed" [size]="14" />Sin sector</app-chip>
              }
              @if ($editable()) {
                @if (zone.canBeArea) {
                  <button app-button type="button" variant="tonal" (click)="sectorFromZone(zone)"><app-icon name="plus" [size]="18" />Crear sector</button>
                } @else if (zone.relation === 'AREA') {
                  <button app-button type="button" variant="text" (click)="openSector(zone.sector)">Editar sector</button>
                }
              }
            </li>
          }
        </ul>
      </section>
    }

    <section class="flex flex-col gap-3" aria-labelledby="tf-staging">
      <app-section-label id="tf-staging">Área de espera</app-section-label>
      <ul class="flex flex-col gap-2">
        @for (unit of $staging(); track key(unit)) {
          <ng-container [ngTemplateOutlet]="unitRow" [ngTemplateOutletContext]="{ $implicit: unit, sector: null }" />
        } @empty {
          <li class="text-body text-muted-foreground">Nadie esperando sector.</li>
        }
      </ul>
    </section>

    @if ($rehab().length) {
      <section class="flex flex-col gap-3" aria-labelledby="tf-rehab">
        <app-section-label id="tf-rehab">Descanso e hidratación</app-section-label>
        @for (sector of $rehab(); track sector.id) {
          <div class="bg-card border-border rounded-card flex flex-col gap-2 border p-4">
            <span class="text-body-lg font-bold">{{ title(sector) }}{{ sector.leader?.name ? ' · ' + sector.leader?.name : '' }}</span>
            <ul class="flex flex-col gap-2">
              @for (unit of sector.units; track key(unit)) {
                <ng-container [ngTemplateOutlet]="unitRow" [ngTemplateOutletContext]="{ $implicit: unit, sector }" />
              } @empty {
                <li class="text-body text-muted-foreground">Nadie descansando aquí.</li>
              }
            </ul>
          </div>
        }
      </section>
    }

    <section class="flex flex-col gap-3" aria-labelledby="tf-external">
      <app-section-label id="tf-external">Unidades externas</app-section-label>
      <ul class="flex flex-col gap-2">
        @for (unit of $external(); track unit.id) {
          @let meta = externalStatus(unit);
          <li class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" [class.text-muted-foreground]="unit.status === 'RELEASED' || unit.status === 'DECLINED'">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-body-lg grow font-mono font-bold">{{ unit.callSign }}</span>
              <app-chip [variant]="meta.variant"><app-icon [name]="meta.icon" [size]="14" />{{ meta.label }}</app-chip>
            </div>
            <span class="text-body">{{ unit.agencyName }} · {{ unitKind(unit.kind) }} · {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}</span>
            @if (unit.origin === 'MUTUAL_AID') {
              <!-- Contrato 61: viene de otro cuerpo; su estado y su gente llegan desde allá. -->
              <span class="text-caption text-muted-foreground flex items-center gap-1"><app-icon name="handshake" [size]="14" />Apoyo de otro cuerpo · su estado llega desde su tablet</span>
            }
            @if (unit.leaderName || unit.leaderPhone || unit.radioChannel) {
              <span class="text-body text-muted-foreground">
                {{ unit.leaderName ?? '' }}
                @if (unit.leaderPhone) {
                  · <a class="text-accent underline" [href]="'tel:' + unit.leaderPhone">{{ unit.leaderPhone }}</a>
                }
                {{ unit.radioChannel ? ' · ' + unit.radioChannel : '' }}
              </span>
            }
            @if (unit.people.length) {
              <span class="text-caption text-muted-foreground">{{ names(unit) }}</span>
            }
            @if ($canExternal() && unit.status !== 'RELEASED' && unit.status !== 'DECLINED') {
              <div class="flex flex-wrap gap-2">
                @if (unit.origin !== 'MUTUAL_AID') {
                  <button app-button type="button" variant="tonal" (click)="openPage(unit)">
                    <app-icon name="qr-code" [size]="18" />
                    Página de la unidad
                  </button>
                  <button app-button type="button" variant="text" (click)="openExternal(unit)">Editar</button>
                }
                @if (unit.status === 'EN_ROUTE' && unit.origin !== 'MUTUAL_AID') {
                  <button app-button type="button" variant="text" (click)="setExternalStatus(unit, 'STAGING')">Llegó</button>
                }
                <button app-button type="button" variant="text" (click)="setExternalStatus(unit, 'RELEASED')">{{ unit.origin === 'MUTUAL_AID' ? 'Liberar' : 'Se retiró' }}</button>
              </div>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Ninguna unidad externa en esta emergencia.</li>
        }
      </ul>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="tf-people">
      <app-section-label id="tf-people">Horas en terreno</app-section-label>
      <p class="text-caption text-muted-foreground">Relevo a las {{ tf.settings.reliefHours }} h. Un descanso de {{ tf.settings.minRestMinutes }} min o más reinicia el turno.</p>
      <ul class="flex flex-col gap-1">
        @for (row of $people(); track row.person.key) {
          <li class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2">
            <span class="text-body min-w-0 grow">
              <b>{{ row.person.name }}</b>{{ row.person.count > 1 ? ' (' + row.person.count + ')' : '' }}
              <span class="text-muted-foreground">{{ row.person.unitLabel && row.person.unitLabel !== row.person.name ? ' · ' + row.person.unitLabel : '' }}{{ row.sector ? ' · ' + row.sector : '' }}</span>
            </span>
            <span class="text-body font-mono">{{ duration(row.live.fieldMinutes) }}</span>
            @if (row.live.resting) {
              <app-chip variant="info"><app-icon name="coffee" [size]="14" />Descansando</app-chip>
            } @else if (row.live.due) {
              <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Relevo</app-chip>
            } @else if (row.live.soon) {
              <app-chip variant="warning"><app-icon name="clock" [size]="14" />Relevo pronto</app-chip>
            }
            @for (warning of row.warnings; track warning) {
              <app-chip variant="warning"><app-icon name="triangle-alert" [size]="14" />{{ warning }}</app-chip>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Nadie en terreno todavía.</li>
        }
      </ul>
    </section>

    <!-- Una unidad dentro de un sector o del área de espera -->
    <ng-template #unitRow let-unit let-sector="sector">
      @let stats = unitStats(unit);
      <li class="bg-background rounded-tile flex flex-col gap-2 p-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-body font-mono font-bold">{{ unit.label }}</span>
          <span class="text-body text-muted-foreground">· {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}{{ unit.since ? ' · desde ' + clock(unit.since) : '' }}</span>
          @if (unit.pendingConfirmation) {
            <app-chip variant="warning">Por confirmar</app-chip>
          }
          <span class="grow"></span>
          @if (stats.resting) {
            <app-chip variant="info"><app-icon name="coffee" [size]="14" />Descansando</app-chip>
          } @else if (stats.due) {
            <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Relevo · {{ duration(stats.maxMinutes) }}</app-chip>
          } @else if (stats.soon) {
            <app-chip variant="warning"><app-icon name="clock" [size]="14" />Relevo pronto · {{ duration(stats.maxMinutes) }}</app-chip>
          } @else if (stats.maxMinutes) {
            <span class="text-body font-mono">{{ duration(stats.maxMinutes) }}</span>
          }
        </div>
        <!-- Contrato 54: cuándo comió y bebió la unidad (la logística lo registra). -->
        @if (unit.lastFoodAt !== undefined || unit.foodOverdue) {
          <p class="text-caption text-muted-foreground flex flex-wrap items-center gap-2">
            <span>{{ unit.lastFoodAt ? 'Comió ' + clock(unit.lastFoodAt) : 'Sin comida registrada' }} · {{ unit.lastHydrationAt ? 'bebió ' + clock(unit.lastHydrationAt) : 'sin hidratación registrada' }}</span>
            @if (unit.foodOverdue) {
              <app-chip variant="critical"><app-icon name="utensils" [size]="14" />Sin comer</app-chip>
            }
            @if (unit.hydrationOverdue) {
              <app-chip variant="critical"><app-icon name="cup-soda" [size]="14" />Sin beber</app-chip>
            }
          </p>
        }
        @if (!unit.pendingConfirmation && (canMove(sector) || canRelief(sector))) {
          <div class="flex flex-wrap gap-2">
            @if (canMove(sector)) {
              <button app-button type="button" variant="tonal" (click)="openMove(unit, sector)">
                <app-icon name="arrow-right-left" [size]="18" />
                Mover a…
              </button>
            }
            @if (canRelief(sector)) {
              @if (stats.resting) {
                <button app-button type="button" variant="text" (click)="endRest(unit, sector)">Volvió a trabajar</button>
              } @else {
                <button app-button type="button" variant="text" (click)="startRest(unit)">Descanso</button>
                @if (sector && sector.kind !== 'REHAB') {
                  <button app-button type="button" variant="text" (click)="openRelieve(unit, sector)">Relevar</button>
                }
              }
            }
          </div>
        }
      </li>
    </ng-template>

    <!-- Nuevo sector / editar -->
    <app-form-sheet [open]="!!$sectorDraft()" [title]="$sectorDraft()?.isNew ? 'Nuevo sector' : 'Editar sector'" (dismiss)="$sectorDraft.set(null)">
      @if ($sectorDraft(); as draft) {
        <div class="grid gap-3 sm:grid-cols-3">
          <app-field label="Código" for="tf-sector-code" hint="Por ejemplo: A">
            <input app-input id="tf-sector-code" maxlength="10" autocapitalize="characters" enterkeyhint="next" [value]="draft.code" (input)="patchSector({ code: $any($event.target).value })" />
          </app-field>
          <app-field class="sm:col-span-2" label="Nombre" for="tf-sector-name" hint="Por ejemplo: Flanco derecho">
            <input app-input id="tf-sector-name" maxlength="80" enterkeyhint="next" [value]="draft.name" (input)="patchSector({ name: $any($event.target).value })" />
          </app-field>
        </div>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Tipo</legend>
          <div class="flex flex-wrap gap-2">
            @for (item of sectorKinds; track item.kind) {
              <button app-choice-chip [selected]="draft.kind === item.kind" (click)="patchSector({ kind: item.kind })">{{ item.label }}</button>
            }
          </div>
        </fieldset>
        <app-field label="Jefe del sector" for="tf-sector-leader">
          <select app-select id="tf-sector-leader" (change)="patchSector({ leader: $any($event.target).value })">
            <option value="">Sin jefe</option>
            @for (option of $leaderOptions(); track option.value) {
              <option [value]="option.value" [selected]="draft.leader === option.value">{{ option.label }}</option>
            }
          </select>
        </app-field>
        <app-field label="Canal de radio (opcional)" for="tf-sector-radio" hint="Por ejemplo: Canal 2">
          <input app-input id="tf-sector-radio" maxlength="40" enterkeyhint="next" [value]="draft.radioChannel" (input)="patchSector({ radioChannel: $any($event.target).value })" />
        </app-field>
        @if ($areas().length && !$drawing()) {
          <app-field label="Área en el mapa (opcional)" for="tf-sector-area" [hint]="areaHint($sectorDraft()?.kind)">
            <select app-select id="tf-sector-area" (change)="patchSector({ areaMarkId: $any($event.target).value })">
              <option value="">Sin área</option>
              @for (area of $areas(); track area.id) {
                <option [value]="area.id" [selected]="draft.areaMarkId === area.id">{{ area.label }}</option>
              }
            </select>
          </app-field>
        }
        <!-- Dibujar el área del sector aquí mismo: queda como «Zona» en el mapa táctico y unida al sector. -->
        @if ($areaWriter() && $center(); as center) {
          @if ($drawing()) {
            <div class="flex flex-col gap-2">
              <p class="text-body font-bold">Toca el mapa en cada esquina del área ({{ $points().length }} {{ $points().length === 1 ? 'punto' : 'puntos' }}; mínimo 3).</p>
              <app-map [fullscreen]="false" class="rounded-card border-border h-64 border" label="Dibujar el área del sector" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="center" [zoom]="15" [fit]="false" [shapes]="$mapShapes()" [pickable]="true" [draft]="$points()" (pick)="addPoint($event)" />
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="tonal" [disabled]="!$points().length" (click)="undoPoint()"><app-icon name="undo-2" [size]="18" />Deshacer punto</button>
                <button app-button type="button" variant="text" (click)="cancelDrawing()">No dibujar</button>
              </div>
            </div>
          } @else {
            <button app-button type="button" variant="tonal" class="self-start" (click)="$drawing.set(true)"><app-icon name="pencil" [size]="18" />{{ draft.areaMarkId ? 'Dibujar otra área' : 'Dibujar área en el mapa' }}</button>
          }
        }
        @if ($drawError(); as error) {
          <app-notice variant="critical">{{ error }}</app-notice>
        }
        <app-field label="Objetivo (opcional)" for="tf-sector-objective">
          <input app-input id="tf-sector-objective" maxlength="200" enterkeyhint="next" [value]="draft.objective" (input)="patchSector({ objective: $any($event.target).value })" />
        </app-field>
        <app-field label="Necesidades (opcional)" for="tf-sector-needs" hint="La central las ve. Por ejemplo: 2 carros más, agua.">
          <input app-input id="tf-sector-needs" maxlength="200" enterkeyhint="done" [value]="draft.needs" (input)="patchSector({ needs: $any($event.target).value })" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sectorDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$sectorValid() || $savingArea() || ($drawing() && $points().length > 0 && $points().length < 3)" (click)="saveSector()">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Estado, objetivo y necesidades -->
    <app-form-sheet [open]="!!$statusDraft()" [title]="$statusDraft() ? title($statusDraft()!.sector) : ''" (dismiss)="$statusDraft.set(null)">
      @if ($statusDraft(); as draft) {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Estado</legend>
          <div class="flex flex-wrap gap-2">
            @for (item of statuses; track item) {
              <button app-choice-chip [selected]="draft.status === item" (click)="patchStatus({ status: item })">{{ sectorStatus(item).label }}</button>
            }
          </div>
          @if (draft.status === 'CLOSED' && draft.sector.units.length) {
            <app-notice variant="warning">El sector tiene unidades: muévelas antes de cerrarlo.</app-notice>
          }
        </fieldset>
        <app-field label="Objetivo" for="tf-status-objective">
          <input app-input id="tf-status-objective" maxlength="200" enterkeyhint="next" [value]="draft.objective" (input)="patchStatus({ objective: $any($event.target).value })" />
        </app-field>
        <app-field label="Necesidades" for="tf-status-needs">
          <input app-input id="tf-status-needs" maxlength="200" enterkeyhint="next" [value]="draft.needs" (input)="patchStatus({ needs: $any($event.target).value })" />
        </app-field>
        <app-field label="Nota para la bitácora (opcional)" for="tf-status-note">
          <input app-input id="tf-status-note" maxlength="200" enterkeyhint="done" [value]="draft.note" (input)="patchStatus({ note: $any($event.target).value })" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$statusDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="$statusDraft()?.status === 'CLOSED' && !!$statusDraft()?.sector?.units?.length" (click)="saveStatus()">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Mover a… -->
    <app-form-sheet [open]="!!$moveDraft()" [title]="'Mover ' + ($moveDraft()?.unit?.label ?? '')" (dismiss)="$moveDraft.set(null)">
      @if ($moveDraft(); as draft) {
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Destino">
          <button app-button type="button" size="lg" class="justify-start!" [variant]="draft.to === null ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.to === null" [disabled]="draft.from === null" (click)="patchMove(null)">
            <app-icon name="clock" [size]="18" />
            Área de espera
          </button>
          @for (sector of $moveTargets(); track sector.id) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="draft.to === sector.id ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.to === sector.id" [disabled]="draft.from === sector.id" (click)="patchMove(sector.id)">
              {{ title(sector) }} <span class="font-normal">· {{ kindLabel(sector.kind) }}</span>
            </button>
          }
        </div>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$moveDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="$moveDraft()?.to === $moveDraft()?.from" (click)="saveMove()">
          <app-icon name="check" [size]="20" />
          Mover
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Relevar una unidad con otra -->
    <app-form-sheet [open]="!!$relieveDraft()" [title]="'Relevar ' + ($relieveDraft()?.unit?.label ?? '')" description="La unidad que llega queda en el sector con la misma tarea." (dismiss)="$relieveDraft.set(null)">
      @if ($relieveDraft(); as draft) {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Releva</legend>
          @for (unit of $relievers(); track key(unit)) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="draft.by === key(unit) ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.by === key(unit)" (click)="patchRelieve({ by: key(unit) })">
              <span class="font-mono">{{ unit.label }}</span> <span class="font-normal">· {{ unit.peopleCount }} {{ unit.peopleCount === 1 ? 'persona' : 'personas' }}</span>
            </button>
          } @empty {
            <p class="text-body text-muted-foreground">No hay unidades en el área de espera para relevar.</p>
          }
        </fieldset>
        @if (draft.unit.externalUnitId) {
          <fieldset class="flex flex-col gap-2">
            <legend class="text-body mb-1 font-bold">La unidad relevada</legend>
            <div class="flex flex-wrap gap-2">
              <button app-choice-chip [selected]="draft.relievedTo === 'REST'" (click)="patchRelieve({ relievedTo: 'REST' })">Descansa</button>
              <button app-choice-chip [selected]="draft.relievedTo === 'RELEASE'" (click)="patchRelieve({ relievedTo: 'RELEASE' })">Se retira</button>
            </div>
          </fieldset>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$relieveDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$relieveDraft()?.by" (click)="saveRelieve()">
          <app-icon name="check" [size]="20" />
          Relevar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Unidad externa a mano -->
    <app-form-sheet [open]="!!$externalDraft()" [title]="$externalDraft()?.isNew ? 'Registrar unidad externa' : 'Editar unidad externa'" (dismiss)="$externalDraft.set(null)">
      @if ($externalDraft(); as draft) {
        <app-field label="Sigla por radio" for="tf-ext-callsign" hint="Por ejemplo: B-3 Quilpué o Brigada Halcón 3">
          <input app-input id="tf-ext-callsign" maxlength="40" enterkeyhint="next" [value]="draft.callSign" (input)="patchExternal({ callSign: $any($event.target).value })" />
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Institución</legend>
          <div class="flex flex-wrap gap-2">
            @for (agency of agencies; track agency) {
              <button app-choice-chip [selected]="draft.agency === agency" (click)="patchExternal({ agency })">{{ agencyLabel(agency) }}</button>
            }
          </div>
        </fieldset>
        <app-field label="Nombre de la institución" for="tf-ext-agency" hint="Por ejemplo: Cuerpo de Bomberos de Quilpué">
          <input app-input id="tf-ext-agency" maxlength="120" enterkeyhint="next" [value]="draft.agencyName" (input)="patchExternal({ agencyName: $any($event.target).value })" />
        </app-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Tipo de unidad</legend>
          <div class="flex flex-wrap gap-2">
            @for (kind of unitKinds; track kind) {
              <button app-choice-chip [selected]="draft.kind === kind" (click)="patchExternal({ kind })">{{ unitKind(kind) }}</button>
            }
          </div>
        </fieldset>
        <div class="grid gap-3 sm:grid-cols-2">
          <app-field label="Personas" for="tf-ext-people">
            <input app-input id="tf-ext-people" type="number" inputmode="numeric" min="1" max="200" enterkeyhint="next" [value]="draft.peopleCount" (input)="patchExternal({ peopleCount: $any($event.target).value })" />
          </app-field>
          <app-field label="Canal de radio (opcional)" for="tf-ext-radio">
            <input app-input id="tf-ext-radio" maxlength="40" enterkeyhint="next" [value]="draft.radioChannel" (input)="patchExternal({ radioChannel: $any($event.target).value })" />
          </app-field>
          <app-field label="Jefe (opcional)" for="tf-ext-leader">
            <input app-input id="tf-ext-leader" maxlength="120" autocomplete="off" enterkeyhint="next" [value]="draft.leaderName" (input)="patchExternal({ leaderName: $any($event.target).value })" />
          </app-field>
          <app-field label="Teléfono del jefe (opcional)" for="tf-ext-phone">
            <input app-input id="tf-ext-phone" type="tel" inputmode="tel" maxlength="20" autocomplete="off" enterkeyhint="next" [value]="draft.leaderPhone" (input)="patchExternal({ leaderPhone: $any($event.target).value })" />
          </app-field>
        </div>
        <app-field label="Nombres (opcional, uno por línea)" for="tf-ext-names" hint="Sin RUT. Pueden ser menos que las personas.">
          <textarea app-input id="tf-ext-names" rows="3" [value]="draft.names" (input)="patchExternal({ names: $any($event.target).value })"></textarea>
        </app-field>
        <app-field label="Capacidades (opcional)" for="tf-ext-capabilities" hint="Por ejemplo: 4.000 L, motosierras">
          <input app-input id="tf-ext-capabilities" maxlength="200" enterkeyhint="done" [value]="draft.capabilities" (input)="patchExternal({ capabilities: $any($event.target).value })" />
        </app-field>
        @if (draft.isNew) {
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Dónde está">
            <button app-choice-chip [selected]="draft.arrived" (click)="patchExternal({ arrived: true })">Ya llegó</button>
            <button app-choice-chip [selected]="!draft.arrived" (click)="patchExternal({ arrived: false })">Viene en camino</button>
          </div>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$externalDraft.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$externalValid()" (click)="saveExternal()">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Confirmar una unidad anunciada con el código -->
    <app-form-sheet [open]="!!$confirmDraft()" [title]="'Confirmar ' + ($confirmDraft()?.unit?.callSign ?? '')" description="La unidad ve su sector, su tarea y las alertas recién al confirmarla." (dismiss)="$confirmDraft.set(null)">
      @if ($confirmDraft(); as draft) {
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Sector">
          <button app-button type="button" size="lg" class="justify-start!" [variant]="!draft.sectorId ? 'primary' : 'tonal'" [attr.aria-pressed]="!draft.sectorId" (click)="patchConfirm('')">Dejar en el área de espera</button>
          @for (sector of $moveTargets(); track sector.id) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="draft.sectorId === sector.id ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.sectorId === sector.id" (click)="patchConfirm(sector.id)">{{ title(sector) }}</button>
          }
        </div>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$confirmDraft.set(null)">Cancelar</button>
        <button app-button type="button" (click)="saveConfirm()">
          <app-icon name="check" [size]="20" />
          Confirmar
        </button>
      </ng-container>
    </app-form-sheet>

    <!-- Código de ingreso -->
    <app-form-sheet [open]="$checkInOpen()" title="Código de ingreso" description="El jefe de una unidad externa lo abre en su celular, sin cuenta, y anuncia su unidad. Tú la confirmas." (dismiss)="$checkInOpen.set(false)">
      @if (tf.checkIn?.open) {
        <div class="flex flex-col items-center gap-3">
          <app-qr-code [value]="tf.checkIn!.url" [label]="'Código QR para anunciar una unidad: ' + tf.checkIn!.code" [size]="220" />
          <span class="text-status-code font-mono tracking-widest">{{ tf.checkIn!.code }}</span>
          <span class="text-caption text-muted-foreground break-all">{{ tf.checkIn!.url }}</span>
        </div>
      } @else {
        <p class="text-body text-muted-foreground">No hay un código abierto. Crea uno para que las unidades externas se anuncien solas.</p>
      }
      <ng-container sheetActions>
        @if (tf.checkIn?.open) {
          <button app-button type="button" variant="outline" (click)="$checkIn.emit('close')">Cerrar código</button>
          <button app-button type="button" variant="tonal" (click)="$checkIn.emit('create')">
            <app-icon name="rotate-ccw" [size]="20" />
            Cambiar código
          </button>
        } @else {
          <button app-button type="button" variant="outline" (click)="$checkInOpen.set(false)">Cancelar</button>
          <button app-button type="button" (click)="$checkIn.emit('create')">
            <app-icon name="qr-code" [size]="20" />
            Crear código
          </button>
        }
      </ng-container>
    </app-form-sheet>

    <!-- Página de una unidad externa -->
    <app-form-sheet [open]="!!$pageUnit()" [title]="'Página de ' + ($pageUnitLive()?.callSign ?? '')" description="El jefe de la unidad ve su sector, su tarea, las alertas forestales y sus horas, sin cuenta." (dismiss)="$pageUnit.set(null)">
      @if ($pageUnitLive(); as unit) {
        @if (unit.pageUrl) {
          <div class="flex flex-col items-center gap-3">
            <app-qr-code [value]="unit.pageUrl" [label]="'Código QR de la página de ' + unit.callSign" [size]="220" />
            <span class="text-caption text-muted-foreground break-all">{{ unit.pageUrl }}</span>
          </div>
        } @else {
          <p class="text-body text-muted-foreground">La unidad no tiene un enlace abierto.</p>
        }
      }
      <ng-container sheetActions>
        @if ($pageUnitLive()?.pageUrl) {
          <button app-button type="button" variant="outline" (click)="emitPage(false)">Cerrar enlace</button>
          <button app-button type="button" variant="tonal" (click)="emitPage(true)">Cambiar enlace</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="$pageUnit.set(null)">Cancelar</button>
          <button app-button type="button" (click)="emitPage(true)">Crear enlace</button>
        }
      </ng-container>
    </app-form-sheet>

    <!-- Cambio de turno -->
    <app-form-sheet [open]="$periodOpen()" title="Cambio de turno" description="Solo informativo: se ve en el tablero con su cuenta regresiva." (dismiss)="$periodOpen.set(false)">
      <app-field label="Hora del próximo cambio" for="tf-period-time">
        <input app-input id="tf-period-time" type="time" enterkeyhint="done" [value]="$periodTime()" (input)="$periodTime.set($any($event.target).value)" />
      </app-field>
      <ng-container sheetActions>
        @if (tf.operationalPeriod) {
          <button app-button type="button" variant="outline" (click)="savePeriod(true)">Quitar</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="$periodOpen.set(false)">Cancelar</button>
        }
        <button app-button type="button" [disabled]="!$periodTime()" (click)="savePeriod(false)">
          <app-icon name="check" [size]="20" />
          Guardar
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TaskForceComponent {
  readonly $taskForce = input.required<TaskForce>({ alias: 'taskForce' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $fetchedAt = input(Date.now(), { alias: 'fetchedAt' });
  readonly $now = input(new Date(), { alias: 'now' });
  readonly $editable = input(false, { alias: 'editable' });
  readonly $central = input(false, { alias: 'central' });
  readonly $myFirefighterId = input<string | null>(null, { alias: 'myFirefighterId' });
  /** Las marcas del mapa táctico: lo que hay dentro del área de cada sector y el fondo del dibujo. */
  readonly $marks = input<readonly TacticalMark[]>([], { alias: 'marks' });
  /** Con ellos, el área de un sector se dibuja en su hoja y queda como «Zona» del mapa táctico. */
  readonly $center = input<MapPoint | null>(null, { alias: 'center' });
  readonly $areaWriter = input<TacticalMapWriter | null>(null, { alias: 'areaWriter' });
  readonly $layout = input<'columns' | 'stacked'>('columns', { alias: 'layout' });
  readonly $send = input.required<TaskForceSender>({ alias: 'send' });

  readonly #theme = inject(ThemeService);
  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $drawing = signal(false);
  protected readonly $points = signal<readonly MapPoint[]>([]);
  protected readonly $savingArea = signal(false);
  protected readonly $drawError = signal<string | null>(null);
  protected readonly $contents = computed(() => new Map(this.$taskForce().sectors.map((sector) => [sector.id, sectorContents(sector, this.$marks())])));
  protected readonly $mapShapes = computed(() => toMapShapes(this.$marks(), new Set<TacticalLayer>([...TACTICAL_LAYERS, ...WILDFIRE_LAYERS].map((layer) => layer.key))));
  readonly $checkIn = output<'create' | 'close'>({ alias: 'checkIn' });
  readonly $unitPage = output<Readonly<{ unitId: string; open: boolean }>>({ alias: 'unitPage' });

  protected readonly sectorKinds = SECTOR_KINDS;
  protected readonly statuses = SECTOR_STATUSES;
  protected readonly agencies = AGENCIES;
  protected readonly unitKinds = UNIT_KINDS;
  protected readonly title = sectorTitle;
  protected readonly duration = durationText;
  protected readonly clock = clockTime;
  protected readonly key = memberKey;

  protected readonly $sectorDraft = signal<SectorDraft | null>(null);
  /** Las zonas del mapa que sirven de área al sector de la hoja (adenda 1): un área, o la zona de espera o la segura según su tipo. */
  protected readonly $areas = computed(() => {
    const draft = this.$sectorDraft();
    return draft ? sectorAreaOptions(draft.kind, draft.id, this.$marks(), this.$taskForce().sectors) : [];
  });
  protected readonly $statusDraft = signal<StatusDraft | null>(null);
  protected readonly $moveDraft = signal<MoveDraft | null>(null);
  protected readonly $relieveDraft = signal<RelieveDraft | null>(null);
  protected readonly $externalDraft = signal<ExternalDraft | null>(null);
  protected readonly $confirmDraft = signal<ConfirmDraft | null>(null);
  protected readonly $checkInOpen = signal(false);
  protected readonly $pageUnit = signal<string | null>(null);
  protected readonly $periodOpen = signal(false);
  protected readonly $periodTime = signal('');

  protected readonly $frozen = computed(() => this.$taskForce().frozen);
  protected readonly $canExternal = computed(() => this.$editable() && !this.$frozen());
  protected readonly $canPeriod = computed(() => this.$editable() && !this.$central() && !this.$frozen());
  /** Las áreas dibujadas en el mapa táctico con su sector (o «Sin sector»). */
  protected readonly $zones = computed(() => mapZones(this.$taskForce().sectors, this.$marks()));
  protected readonly $operating = computed(() => this.$taskForce().sectors.filter((sector) => OPERATING_KINDS.includes(sector.kind)));
  protected readonly $rehab = computed(() => this.$taskForce().sectors.filter((sector) => sector.kind === 'REHAB'));
  /** El área de espera: lo que llegó sin sector y lo que está en un sector de tipo «Área de espera». */
  protected readonly $staging = computed<readonly (StagingUnit | (UnitRef & { since?: string; pendingConfirmation?: boolean }))[]>(() => {
    const tf = this.$taskForce();
    const stagingSectors = tf.sectors.filter((sector) => sector.kind === 'STAGING').flatMap((sector) => sector.units);
    return [...tf.staging, ...stagingSectors];
  });
  protected readonly $external = computed(() => {
    const order: Record<string, number> = { STAGING: 0, EN_ROUTE: 1, ASSIGNED: 2, RESTING: 3, RELEASED: 4, DECLINED: 5 };
    return [...this.$taskForce().externalUnits].filter((unit) => unit.confirmed).sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.callSign.localeCompare(b.callSign));
  });
  protected readonly $activeExternal = computed(() => this.$external().filter((unit) => unit.status !== 'RELEASED' && unit.status !== 'DECLINED'));
  protected readonly $pendingConfirmation = computed(() => this.$taskForce().externalUnits.filter((unit) => !unit.confirmed && unit.status !== 'DECLINED' && unit.status !== 'RELEASED'));
  protected readonly $shift = computed(() => shiftChangeText(this.$taskForce().operationalPeriod?.nextChangeAt, this.$now()));

  /** Las personas con sus horas al día, la que más lleva primero. */
  protected readonly $people = computed(() => {
    const tf = this.$taskForce();
    const sectors = new Map(tf.sectors.map((sector) => [sector.id, sector.code ? `Sector ${sector.code}` : sector.name]));
    return tf.people
      .filter((person) => person.inField)
      .map((person) => ({ person, live: liveRelief(person, this.$fetchedAt(), this.$now()), warnings: qualificationTexts(person.qualification), sector: person.sectorId ? (sectors.get(person.sectorId) ?? null) : null }))
      .sort((a, b) => b.live.fieldMinutes - a.live.fieldMinutes);
  });
  protected readonly $relief = computed(() => ({
    due: this.$people().filter((row) => row.live.due).reduce((sum, row) => sum + row.person.count, 0),
    soon: this.$people().filter((row) => row.live.soon).reduce((sum, row) => sum + row.person.count, 0),
  }));

  protected readonly $leaderOptions = computed(() => {
    const tf = this.$taskForce();
    const seen = new Set<string>();
    const options: { value: string; label: string }[] = [];
    for (const person of tf.people) {
      if (!person.firefighterId || seen.has(person.firefighterId)) continue;
      seen.add(person.firefighterId);
      options.push({ value: `F:${person.firefighterId}`, label: person.name + (person.unitLabel ? ` · ${person.unitLabel}` : '') });
    }
    for (const unit of this.$activeExternal()) options.push({ value: `E:${unit.id}`, label: `${unit.leaderName ?? 'Jefe'} · ${unit.callSign}` });
    return options;
  });
  protected readonly $moveTargets = computed(() => this.$taskForce().sectors.filter((sector) => sector.status !== 'CLOSED'));
  /** Quienes pueden relevar: lo que está en el área de espera. */
  protected readonly $relievers = computed(() => this.$staging().filter((unit) => !unit.pendingConfirmation && memberKey(unit) !== (this.$relieveDraft() ? memberKey(this.$relieveDraft()!.unit) : '')));
  protected readonly $pageUnitLive = computed(() => this.$taskForce().externalUnits.find((unit) => unit.id === this.$pageUnit()) ?? null);

  protected readonly $sectorValid = computed(() => !!this.$sectorDraft()?.name.trim());
  protected readonly $externalValid = computed(() => {
    const draft = this.$externalDraft();
    const people = Number(draft?.peopleCount);
    return !!draft && !!draft.callSign.trim() && !!draft.agencyName.trim() && Number.isInteger(people) && people >= 1 && people <= 200;
  });

  // -------------------------------------------------------------------------------------------------------------------
  // Permisos (como el backend; el backend igual decide).
  // -------------------------------------------------------------------------------------------------------------------

  protected canSector(sector: Sector): boolean {
    if (this.$frozen()) return false;
    return this.$editable() || this.#isLeader(sector);
  }

  protected canMove(sector: Sector | null): boolean {
    if (this.$frozen()) return false;
    return this.$editable() || (!!sector && this.#isLeader(sector));
  }

  protected canRelief(sector: Sector | null): boolean {
    if (this.$frozen()) return false;
    return (this.$editable() && !this.$central()) || (!!sector && this.#isLeader(sector));
  }

  #isLeader(sector: Sector): boolean {
    const me = this.$myFirefighterId();
    return !!me && sector.leader?.firefighterId === me;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Textos y cálculos de la vista.
  // -------------------------------------------------------------------------------------------------------------------

  protected kindLabel(kind: SectorKind): string {
    return SECTOR_KIND_LABELS[kind];
  }

  protected agencyLabel(agency: ExternalAgency): string {
    return AGENCY_LABELS[agency];
  }

  protected unitKind(kind: ExternalUnitKind): string {
    return UNIT_KIND_LABELS[kind];
  }

  protected sectorStatus(status: SectorStatus) {
    const meta = SECTOR_STATUS[status];
    return { ...meta, variant: TONE_VARIANTS[meta.tone] };
  }

  protected externalStatus(unit: ExternalUnit) {
    const meta = EXTERNAL_STATUS[unit.status];
    return { ...meta, variant: TONE_VARIANTS[meta.tone] };
  }

  protected names(unit: ExternalUnit): string {
    return unit.people.map((person) => person.name).join(', ');
  }

  protected sectorStats(sector: Sector) {
    let people = 0;
    let due = 0;
    let soon = 0;
    let maxMinutes = 0;
    for (const unit of sector.units) {
      const stats = this.unitStats(unit);
      people += unit.peopleCount;
      due += stats.dueCount;
      soon += stats.soonCount;
      maxMinutes = Math.max(maxMinutes, stats.maxMinutes);
    }
    return { people, due, soon, maxMinutes };
  }

  protected unitStats(unit: UnitRef) {
    const people = peopleOfUnit(this.$taskForce(), unit).map((person) => ({ person, live: liveRelief(person, this.$fetchedAt(), this.$now()) }));
    const dueCount = people.filter((row) => row.live.due).reduce((sum, row) => sum + row.person.count, 0);
    const soonCount = people.filter((row) => row.live.soon).reduce((sum, row) => sum + row.person.count, 0);
    return {
      maxMinutes: Math.max(0, ...people.map((row) => row.live.fieldMinutes)),
      due: dueCount > 0,
      soon: soonCount > 0,
      dueCount,
      soonCount,
      resting: people.length > 0 && people.every((row) => row.live.resting),
    };
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Sectores.
  // -------------------------------------------------------------------------------------------------------------------

  protected addPoint(point: MapPoint) {
    if (this.$points().length < 100) this.$points.update((points) => [...points, point]);
  }

  protected undoPoint() {
    this.$points.update((points) => points.slice(0, -1));
  }

  protected cancelDrawing() {
    this.$drawing.set(false);
    this.$points.set([]);
  }

  protected openSector(sector: Sector | null) {
    this.cancelDrawing();
    this.$drawError.set(null);
    this.$sectorDraft.set(
      sector
        ? {
            id: sector.id,
            isNew: false,
            name: sector.name,
            code: sector.code ?? '',
            kind: sector.kind,
            leader: sector.leader?.firefighterId ? `F:${sector.leader.firefighterId}` : sector.leader?.externalUnitId ? `E:${sector.leader.externalUnitId}` : '',
            radioChannel: sector.radioChannel ?? '',
            areaMarkId: sector.areaMarkId ?? '',
            objective: sector.objective ?? '',
            needs: sector.needs ?? '',
          }
        : { id: crypto.randomUUID(), isNew: true, name: '', code: this.#nextCode(), kind: 'OPERATIONS', leader: '', radioChannel: '', areaMarkId: '', objective: '', needs: '' },
    );
  }

  protected patchSector(patch: Partial<SectorDraft>) {
    this.$sectorDraft.update((draft) => {
      if (!draft) return draft;
      const next = { ...draft, ...patch };
      // Al cambiar el tipo, una zona de espera o una zona segura que ya no le corresponde se suelta (el backend la rechaza).
      const mark = next.areaMarkId ? this.$marks().find((item) => item.id === next.areaMarkId) : null;
      return mark && sectorAreaError(next.kind, mark.kind, mark.geometry.type) ? { ...next, areaMarkId: '' } : next;
    });
  }

  protected zoneDetail(zone: MapZone): string | null {
    const where = zone.sector ? `${zone.relation === 'AREA' ? 'Área del' : 'Dentro del'} ${this.title(zone.sector)}` : null;
    return [zone.name ? this.zoneKind(zone.kind) : null, where].filter(Boolean).join(' · ') || null;
  }

  protected zoneKind(kind: string): string {
    return kind === 'AREA' ? 'Zona de trabajo' : (TACTICAL_KINDS[kind as TacticalMarkKind]?.label ?? 'Zona');
  }

  /** «Crear sector» desde una zona libre: la hoja queda con su nombre, su tipo y la zona como área. */
  protected sectorFromZone(zone: MapZone) {
    this.openSector(null);
    this.$sectorDraft.update((draft) => draft && { ...draft, name: zone.name ?? '', kind: sectorKindForZone(zone.kind), areaMarkId: zone.id });
  }

  protected areaHint(kind: SectorKind | undefined): string {
    if (kind === 'STAGING') return 'Una zona de trabajo o la zona de espera del mapa táctico.';
    if (kind === 'REHAB') return 'Una zona de trabajo o una zona segura del mapa táctico.';
    return 'Una zona de trabajo marcada en el mapa táctico.';
  }

  protected async saveSector() {
    const draft = this.$sectorDraft();
    if (!draft || !this.$sectorValid()) return;
    let areaMarkId = draft.areaMarkId;
    // El área dibujada se guarda primero como «Zona» del mapa táctico; si falla, el sector no se guarda.
    const writer = this.$areaWriter();
    if (this.$drawing() && this.$points().length >= 3 && writer) {
      const id = crypto.randomUUID();
      const name = draft.name.trim();
      this.$savingArea.set(true);
      this.$drawError.set(null);
      try {
        await firstValueFrom(
          writer.save({ id, kind: 'AREA', geometry: { type: 'Polygon', ring: this.$points() }, label: draft.code.trim() ? `Sector ${draft.code.trim()} · ${name}` : name, detail: null, floor: null, victimStatus: null, bearingDegrees: null }),
          { defaultValue: null },
        );
        areaMarkId = id;
      } catch {
        this.$drawError.set('No se pudo guardar el área en el mapa. Revisa la conexión e intenta de nuevo.');
        return;
      } finally {
        this.$savingArea.set(false);
      }
    }
    this.cancelDrawing();
    void this.#emit({
      type: 'SECTOR_SAVED',
      taskForce: {
        sector: {
          id: draft.id,
          name: draft.name.trim(),
          code: draft.code.trim() || null,
          kind: draft.kind,
          leaderFirefighterId: draft.leader.startsWith('F:') ? draft.leader.slice(2) : null,
          leaderExternalUnitId: draft.leader.startsWith('E:') ? draft.leader.slice(2) : null,
          radioChannel: draft.radioChannel.trim() || null,
          areaMarkId: areaMarkId || null,
          objective: draft.objective.trim() || null,
          needs: draft.needs.trim() || null,
        },
      },
    });
    this.$sectorDraft.set(null);
  }

  /** «A», «B», «C»… el siguiente libre. */
  #nextCode(): string {
    const used = new Set(this.$taskForce().sectors.map((sector) => sector.code));
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(letter)) return letter;
    return '';
  }

  protected openStatus(sector: Sector) {
    this.$statusDraft.set({ sector, status: sector.status, objective: sector.objective ?? '', needs: sector.needs ?? '', note: '' });
  }

  protected patchStatus(patch: Partial<StatusDraft>) {
    this.$statusDraft.update((draft) => draft && { ...draft, ...patch });
  }

  protected saveStatus() {
    const draft = this.$statusDraft();
    if (!draft) return;
    const { sector } = draft;
    const objective = draft.objective.trim() || null;
    const needs = draft.needs.trim() || null;
    void this.#emit({
      type: 'SECTOR_STATUS_SET',
      taskForce: {
        sectorId: sector.id,
        ...(draft.status !== sector.status ? { status: draft.status } : {}),
        ...(objective !== sector.objective ? { objective } : {}),
        ...(needs !== sector.needs ? { needs } : {}),
        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
        // Al menos un cambio: si no tocó nada, se manda el estado igual.
        ...(draft.status === sector.status && objective === sector.objective && needs === sector.needs ? { status: draft.status } : {}),
      },
    });
    this.$statusDraft.set(null);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Mover, descanso y relevo.
  // -------------------------------------------------------------------------------------------------------------------

  protected openMove(unit: UnitRef, sector: Sector | null) {
    this.$moveDraft.set({ unit, from: sector?.id ?? null, to: sector ? null : (this.$moveTargets()[0]?.id ?? null) });
  }

  protected patchMove(to: string | null) {
    this.$moveDraft.update((draft) => draft && { ...draft, to });
  }

  protected saveMove() {
    const draft = this.$moveDraft();
    if (!draft || draft.to === draft.from) return;
    // Salir de un sector de descanso termina el descanso.
    if (draft.from && this.$taskForce().sectors.find((sector) => sector.id === draft.from)?.kind === 'REHAB') forgetRest(this.$incidentId(), memberKey(draft.unit));
    void this.#emit({ type: 'SECTOR_MEMBER_SET', taskForce: { sectorId: draft.to, member: memberOf(draft.unit) } });
    this.$moveDraft.set(null);
  }

  protected async startRest(unit: UnitRef) {
    const target = memberOf(unit);
    const id = await this.#emit({ type: 'RELIEF_STARTED', taskForce: { target } });
    if (id) rememberRest(this.$incidentId(), memberKey(unit), id);
  }

  protected endRest(unit: UnitRef, sector: Sector | null) {
    const key = memberKey(unit);
    const reliefId = recallRest(this.$incidentId(), key);
    if (reliefId) {
      void this.#emit({ type: 'RELIEF_ENDED', taskForce: { reliefId } });
      forgetRest(this.$incidentId(), key);
      return;
    }
    // Un descanso abierto desde otro equipo: si está en un sector de descanso, se saca de ahí.
    if (sector?.kind === 'REHAB') this.openMove(unit, sector);
  }

  protected openRelieve(unit: UnitRef, sector: Sector) {
    this.$relieveDraft.set({ unit, sectorId: sector.id, by: '', relievedTo: 'REST' });
  }

  protected patchRelieve(patch: Partial<RelieveDraft>) {
    this.$relieveDraft.update((draft) => draft && { ...draft, ...patch });
  }

  protected async saveRelieve() {
    const draft = this.$relieveDraft();
    const by = draft ? this.$relievers().find((unit) => memberKey(unit) === draft.by) : undefined;
    if (!draft || !by) return;
    const external = !!draft.unit.externalUnitId;
    const relievedTo = external ? draft.relievedTo : 'REST';
    const id = await this.#emit({
      type: 'UNIT_RELIEVED',
      taskForce: { relievedUnit: memberOf(draft.unit), byUnit: memberOf(by), ...(external ? { relievedTo } : {}) },
    });
    if (id && relievedTo === 'REST') rememberRest(this.$incidentId(), memberKey(draft.unit), id);
    this.$relieveDraft.set(null);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Unidades externas.
  // -------------------------------------------------------------------------------------------------------------------

  protected openExternal(unit: ExternalUnit | null) {
    this.$externalDraft.set(
      unit
        ? {
            id: unit.id,
            isNew: false,
            agency: unit.agency,
            agencyName: unit.agencyName,
            callSign: unit.callSign,
            kind: unit.kind,
            leaderName: unit.leaderName ?? '',
            leaderPhone: unit.leaderPhone ?? '',
            radioChannel: unit.radioChannel ?? '',
            peopleCount: String(unit.peopleCount),
            names: unit.people.map((person) => person.name).join('\n'),
            capabilities: unit.capabilities ?? '',
            arrived: unit.status !== 'EN_ROUTE',
          }
        : { id: crypto.randomUUID(), isNew: true, agency: 'FIRE_DEPARTMENT', agencyName: '', callSign: '', kind: 'ENGINE', leaderName: '', leaderPhone: '', radioChannel: '', peopleCount: '4', names: '', capabilities: '', arrived: true },
    );
  }

  protected patchExternal(patch: Partial<ExternalDraft>) {
    this.$externalDraft.update((draft) => draft && { ...draft, ...patch });
  }

  protected saveExternal() {
    const draft = this.$externalDraft();
    if (!draft || !this.$externalValid()) return;
    const current = this.$taskForce().externalUnits.find((unit) => unit.id === draft.id);
    const names = draft.names
      .split('\n')
      .map((name) => name.trim())
      .filter(Boolean);
    // Los nombres que ya estaban conservan su id.
    const people = names.map((name) => ({ id: current?.people.find((person) => person.name === name)?.id ?? crypto.randomUUID(), name }));
    void this.#emit({
      type: 'EXTERNAL_UNIT_SAVED',
      taskForce: {
        unit: {
          id: draft.id,
          agency: draft.agency,
          agencyName: draft.agencyName.trim(),
          callSign: draft.callSign.trim(),
          kind: draft.kind,
          leaderName: draft.leaderName.trim() || null,
          leaderPhone: draft.leaderPhone.trim() || null,
          radioChannel: draft.radioChannel.trim() || null,
          peopleCount: Number(draft.peopleCount),
          people,
          capabilities: draft.capabilities.trim() || null,
          ...(draft.isNew ? { status: draft.arrived ? 'STAGING' : 'EN_ROUTE' } : {}),
        },
      },
    });
    this.$externalDraft.set(null);
  }

  protected setExternalStatus(unit: ExternalUnit, status: 'STAGING' | 'RELEASED') {
    void this.#emit({ type: 'EXTERNAL_UNIT_STATUS_SET', taskForce: { externalUnitId: unit.id, status } });
  }

  protected openConfirm(unit: ExternalUnit) {
    this.$confirmDraft.set({ unit, sectorId: '' });
  }

  protected patchConfirm(sectorId: string) {
    this.$confirmDraft.update((draft) => draft && { ...draft, sectorId });
  }

  protected saveConfirm() {
    const draft = this.$confirmDraft();
    if (!draft) return;
    void this.#emit({ type: 'EXTERNAL_UNIT_CONFIRMED', taskForce: { externalUnitId: draft.unit.id, ...(draft.sectorId ? { sectorId: draft.sectorId } : {}) } });
    this.$confirmDraft.set(null);
  }

  protected decline(unit: ExternalUnit) {
    void this.#emit({ type: 'EXTERNAL_UNIT_DECLINED', taskForce: { externalUnitId: unit.id } });
  }

  protected openCheckIn() {
    this.$checkInOpen.set(true);
  }

  protected openPage(unit: ExternalUnit) {
    this.$pageUnit.set(unit.id);
  }

  protected emitPage(open: boolean) {
    const unitId = this.$pageUnit();
    if (unitId) this.$unitPage.emit({ unitId, open });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Cambio de turno.
  // -------------------------------------------------------------------------------------------------------------------

  protected openPeriod() {
    const at = this.$taskForce().operationalPeriod?.nextChangeAt;
    this.$periodTime.set(at ? new Date(at).toTimeString().slice(0, 5) : '20:00');
    this.$periodOpen.set(true);
  }

  /** La hora elegida, hoy; si ya pasó, mañana. */
  protected savePeriod(clear: boolean) {
    let nextChangeAt: string | null = null;
    if (!clear) {
      const [hours, minutes] = this.$periodTime().split(':').map(Number);
      const at = new Date(this.$now());
      at.setHours(hours, minutes, 0, 0);
      if (at.getTime() <= this.$now().getTime()) at.setDate(at.getDate() + 1);
      nextChangeAt = at.toISOString();
    }
    void this.#emit({ type: 'OPERATIONAL_PERIOD_SET', taskForce: { nextChangeAt } });
    this.$periodOpen.set(false);
  }

  #emit(event: TaskForceEventInput): Promise<string | null> {
    return this.$send()(event);
  }
}

