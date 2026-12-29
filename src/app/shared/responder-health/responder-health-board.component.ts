import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  ProgressBarComponent,
  ProgressTone,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  ToastService,
} from 'src/ui';
import {
  decimal,
  HealthRow,
  HIGH_IMPACT_ORDER,
  HighImpactReason,
  MANUAL_REASONS,
  HIGH_IMPACT_REASON_LABELS,
  localReturnCheck,
  REHAB_ML,
  REHAB_NOTE_MAX,
  REHAB_REJECTION_LABELS,
  RehabOutcome,
  RehabReturnFailure,
  reasonText,
  RETURN_FAILURE_LABELS,
  stateText,
  taskText,
  VITAL_KEYS,
  VITAL_LABELS,
  VITAL_RANGES,
  VitalKey,
  vitalsError,
  vitalsLine,
  WORK_STATE_INFO,
  WorkState,
} from './responder-health';
import { ResponderHealthStore } from './responder-health.store';

type Tab = 'rehab' | 'after';
type VitalsDraft = Readonly<{ row: HealthRow; values: Readonly<Record<VitalKey, string>>; note: string }>;
type ExitDraft = Readonly<{ row: HealthRow; outcome: RehabOutcome | null; override: boolean; note: string }>;

const EMPTY_VITALS: Record<VitalKey, string> = { pulseBpm: '', systolic: '', diastolic: '', temperatureC: '', spo2: '', respiratoryRate: '' };
const STATE_TONES: Record<WorkState, ProgressTone> = { OK: 'success', ROTATE_SOON: 'alarm', ROTATE_NOW: 'accent', IN_REHAB: 'info', CANNOT_RETURN: 'accent' };
const CHIP_VARIANTS = { success: 'success', warning: 'warning', critical: 'critical', info: 'info' } as const;
const VITAL_HINTS: Record<VitalKey, string> = { pulseBpm: 'lpm', systolic: 'mmHg', diastolic: 'mmHg', temperatureC: '°C', spo2: '%', respiratoryRate: 'rpm' };
const ML_CHOICES = [250, 500, 750];

/**
 * «Salud» del tablero de mando (contrato 70, lámina `innovacion/SaludBombero.dc.html`):
 * - «Rehabilitación en terreno»: el trabajo continuo de cada persona en zona con su barra y su estado, «Enviar a
 *   rehabilitación», y para quien descansa sus signos en una línea, «Signos», «Hidratación» y «Salida».
 * - «Después de la emergencia»: el alto impacto y la propuesta de contención (solo quien estuvo a cargo, la tablet de
 *   mando y `wellbeing:manage`; `highImpact` llega `null` para el resto).
 *
 * Escriben quien está a cargo, el puesto de mando y el encargado de rehabilitación; todo sale por la cola sin señal.
 * La pantalla provee `ResponderHealthStore` y lo conecta a la emergencia.
 */
@Component({
  selector: 'app-responder-health-board',
  imports: [ButtonComponent, ChipComponent, HeadingComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, ProgressBarComponent, SectionLabelComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: '@container flex min-h-0 flex-col gap-4' },
  template: `
    @if (store.$view(); as data) {
      @if ($tabs().length > 1) {
        <app-segmented class="max-w-2xl" label="Salud del bombero" [options]="$tabs()" [value]="$tab()" (valueChange)="$tab.set($event)" />
      }
      <p class="text-body text-muted-foreground">{{ $headline() }}</p>

      @for (rejection of $rejections(); track rejection.eventId) {
        <app-notice variant="warning" dismissible (dismissed)="store.outbox.dismissRejection(rejection.eventId)">«{{ rejection.label }}» no se registró: {{ rejectionText(rejection.code, rejection.failing) }}</app-notice>
      }
      @if (store.outbox.$offline() && store.outbox.$pendingCount()) {
        <app-notice variant="info" icon="cloud-off">No hay conexión. Lo marcado se guarda y se enviará al recuperarla.</app-notice>
      }

      @if ($tab() === 'rehab' && data.enabled && data.settings) {
        @if (data.frozenAt) {
          <app-notice variant="info">La emergencia tuvo su cierre operativo a las {{ clock(data.frozenAt) }}: el reloj quedó detenido.</app-notice>
        }
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-body"><span class="text-muted-foreground">Encargado de rehabilitación:&nbsp;</span><span class="font-bold">{{ data.rehabLead?.name ?? 'sin designar' }}</span></span>
          @if ($canLead()) {
            <button app-button type="button" variant="text" (click)="$leadOpen.set(true)">{{ data.rehabLead ? 'Cambiar' : 'Designar' }}</button>
          }
        </div>

        <div class="flex flex-col gap-2" role="list" aria-label="Personal en zona">
          <div class="text-caption text-muted-foreground hidden gap-4 px-4 tracking-wide uppercase @3xl:grid @3xl:grid-cols-[12rem_minmax(0,1fr)_11rem_22rem]" aria-hidden="true">
            <span>Bombero</span><span>Trabajo continuo (límite del cuerpo: {{ data.settings.workLimitMinutes }} min)</span><span>Estado</span><span>Rehabilitación</span>
          </div>
          @for (row of store.$rows(); track row.person.firefighterId) {
            @let info = stateInfo(row.state);
            <div
              role="listitem"
              class="bg-card rounded-tile flex flex-col gap-3 border p-4 @3xl:grid @3xl:grid-cols-[12rem_minmax(0,1fr)_11rem_22rem] @3xl:items-center @3xl:gap-4"
              [class]="row.state === 'ROTATE_NOW' || row.state === 'CANNOT_RETURN' ? 'border-accent' : 'border-border'">
              <div class="flex min-w-0 flex-col">
                <span class="text-body-lg truncate font-bold">{{ row.person.name }}</span>
                <span class="text-caption text-muted-foreground truncate">{{ task(row) }}</span>
              </div>
              <div class="flex flex-col gap-1">
                <app-progress-bar class="h-3!" [value]="barValue(row, data.settings.workLimitMinutes)" [tone]="barTone(row.state)" [label]="row.workMinutes + ' de ' + data.settings.workLimitMinutes + ' minutos'" />
                <span class="text-body font-mono">{{ row.workMinutes }} min{{ row.person.cylinders ? ' · ' + cylindersText(row.person.cylinders) : '' }}</span>
              </div>
              <span class="flex items-center gap-2">
                <app-chip [variant]="chip(info.tone)"><app-icon [name]="info.icon" [size]="16" />{{ state(row) }}</app-chip>
                @if (row.pending) {
                  <span class="text-caption text-muted-foreground">Por enviar</span>
                }
              </span>
              <div class="flex flex-wrap items-center gap-2">
                @if (row.person.rehab && !row.person.rehab.exitedAt) {
                  @if ($canWrite()) {
                    <button app-button type="button" variant="tonal" (click)="openVitals(row)"><app-icon name="heart-pulse" [size]="18" />Signos</button>
                    <button app-button type="button" variant="tonal" (click)="$hydrate.set(row)"><app-icon name="cup-soda" [size]="18" />Agua</button>
                    <button app-button type="button" variant="tonal" (click)="openExit(row)"><app-icon name="log-out" [size]="18" />Salida</button>
                  }
                } @else if ($canWrite()) {
                  <button app-button type="button" [variant]="row.state === 'OK' ? 'tonal' : 'alarm'" (click)="enter(row)">Enviar a rehabilitación</button>
                }
              </div>
              @if (row.person.rehab && !row.person.rehab.exitedAt && data.canSeeVitals) {
                <p class="text-body @3xl:col-span-4">
                  <span class="text-info">{{ vitals(row) }}</span>
                  @if (failingText(row); as failing) {
                    <span class="text-muted-foreground"> · {{ failing }}</span>
                  }
                </p>
              }
            </div>
          } @empty {
            <p class="text-body text-muted-foreground">Todavía no hay personal en zona. Aparece con la asistencia, el 6-3 de su carro o su entrada con ERA.</p>
          }
        </div>

        <p class="bg-card border-border rounded-tile text-body border p-3">
          {{ data.settings.returnRuleText }}. Los signos los registra el encargado de rehabilitación con un toque; solo los ven el mando y la persona.
        </p>
      }

      @if ($tab() === 'after') {
        @if (data.highImpact; as impact) {
          <section class="flex max-w-3xl flex-col gap-4" aria-labelledby="high-impact-title">
            @if (impact.window.from) {
              <app-section-label>Al cerrar la emergencia · {{ clock(impact.window.from) }}</app-section-label>
            }
            @if (impact.marked) {
              <h3 app-heading level="screen-title" id="high-impact-title">Esta emergencia fue marcada como de alto impacto</h3>
              <div class="flex flex-wrap gap-2">
                @for (item of impact.reasons; track item.reason) {
                  <app-chip variant="warning">{{ reason(item) }}{{ item.source === 'AUTO' ? ' · automático' : '' }}</app-chip>
                }
              </div>
              @if (impact.offered) {
                <app-notice variant="success" icon="circle-check">Propuesta enviada a {{ impact.offeredCount ?? 0 }} {{ impact.offeredCount === 1 ? 'voluntario' : 'voluntarios' }}{{ impact.offeredAt ? ' a las ' + clock(impact.offeredAt) : '' }}.</app-notice>
              } @else if (!impact.window.from) {
                <p class="text-body-lg">Al cierre operativo podrás ofrecer contención a quienes estuvieron en el lugar.</p>
              } @else if (impact.canOffer) {
                @if (impact.proposalText) {
                  <p class="text-body-lg">{{ impact.proposalText }}</p>
                }
                @if (impact.dismissedAt) {
                  <p class="text-body text-muted-foreground">Quedó en «No por ahora». Todavía puedes ofrecerla{{ impact.window.until ? ' hasta el ' + date(impact.window.until) : '' }}.</p>
                }
                <div class="grid gap-2 sm:grid-cols-2">
                  <button app-button type="button" size="xl" variant="alarm" [disabled]="$busy()" (click)="offer()">Ofrecer contención</button>
                  @if (!impact.dismissedAt) {
                    <button app-button type="button" size="xl" variant="outline" [disabled]="$busy()" (click)="dismiss()">No por ahora</button>
                  }
                </div>
              } @else {
                <p class="text-body text-muted-foreground">El plazo para ofrecer contención terminó{{ impact.window.until ? ' el ' + date(impact.window.until) : '' }}.</p>
              }
              <p class="text-body text-muted-foreground">El aviso llega de forma privada a cada voluntario. Nadie ve quién respondió ni qué respondió; el directorio solo ve cifras agregadas.</p>
              @if ($manualReasons().length) {
                <button app-button type="button" variant="text" class="self-start" [disabled]="$busy()" (click)="unmark()">Quitar lo marcado a mano</button>
              }
            } @else {
              <h3 app-heading level="screen-title" id="high-impact-title">Sin alto impacto</h3>
              <p class="text-body-lg">Si la emergencia fue difícil para el personal, márcala. Al cierre operativo GERAB propone ofrecer contención privada.</p>
            }
            @if (!impact.offered) {
              <button app-button type="button" variant="tonal" class="self-start" (click)="openMark()"><app-icon name="flag" [size]="18" />{{ impact.marked ? 'Agregar un motivo' : 'Marcar como alto impacto' }}</button>
            }
          </section>
        }
      }

      <!-- Signos -->
      <app-form-sheet [open]="!!$vitals()" [title]="'Signos de ' + ($vitals()?.row?.person?.name ?? '')" description="Lo que tomaste. Lo que no tomaste, déjalo en blanco." (dismiss)="$vitals.set(null)">
        @if ($vitals(); as draft) {
          <div class="grid grid-cols-2 gap-3">
            @for (key of vitalKeys; track key) {
              <app-field [label]="vitalLabel(key) + ' (' + vitalHint(key) + ')'" [for]="'vital-' + key" [error]="$vitalsError() === key ? 'Fuera de rango (' + rangeText(key) + ')' : null">
                <input
                  app-input
                  mono
                  [id]="'vital-' + key"
                  [attr.inputmode]="key === 'temperatureC' ? 'decimal' : 'numeric'"
                  enterkeyhint="done"
                  autocomplete="off"
                  [value]="draft.values[key]"
                  (input)="patchVital(key, $any($event.target).value)" />
              </app-field>
            }
          </div>
          <app-field label="Nota (opcional)" for="vital-note" hint="Sin diagnósticos: solo lo que se observó.">
            <input app-input id="vital-note" maxlength="200" enterkeyhint="done" [value]="draft.note" (input)="$vitals.set({ row: draft.row, values: draft.values, note: $any($event.target).value })" />
          </app-field>
          @if ($vitalsError() === 'vitals') {
            <p class="text-body text-muted-foreground">Anota al menos un signo.</p>
          }
        }
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$vitals.set(null)">Cancelar</button>
          <button app-button type="button" [disabled]="!!$vitalsError()" (click)="saveVitals()"><app-icon name="check" [size]="20" />Registrar</button>
        </ng-container>
      </app-form-sheet>

      <!-- Hidratación -->
      <app-form-sheet [open]="!!$hydrate()" [title]="'Hidratación de ' + ($hydrate()?.person?.name ?? '')" [autofocus]="false" (dismiss)="$hydrate.set(null)">
        <div class="grid grid-cols-2 gap-2">
          @for (ml of mlChoices; track ml) {
            <button app-button type="button" size="lg" variant="tonal" (click)="hydrate(ml)">{{ ml }} ml</button>
          }
          <button app-button type="button" size="lg" variant="tonal" (click)="hydrate(null)">Sin medir</button>
        </div>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$hydrate.set(null)">Cancelar</button>
        </ng-container>
      </app-form-sheet>

      <!-- Salida -->
      <app-form-sheet [open]="!!$exit()" [title]="'Salida de ' + ($exit()?.row?.person?.name ?? '')" [autofocus]="false" (dismiss)="$exit.set(null)">
        @if ($exit(); as draft) {
          @if (data.canSeeVitals && $exitFailing().length) {
            <app-notice variant="warning">Todavía no cumple la regla del cuerpo: {{ failureList($exitFailing()) }}.</app-notice>
          }
          <div class="flex flex-col gap-2" role="radiogroup" aria-label="Cómo sale">
            @for (option of outcomes; track option.value) {
              <button
                app-button
                type="button"
                size="lg"
                class="justify-start!"
                [variant]="draft.outcome === option.value ? 'primary' : 'tonal'"
                [attr.aria-pressed]="draft.outcome === option.value"
                (click)="$exit.set({ row: draft.row, outcome: option.value, override: false, note: draft.note })">
                <app-icon [name]="option.icon" [size]="20" />{{ option.label }}
              </button>
            }
          </div>
          @if (draft.outcome === 'RETURNED' && $exitFailing().length && $canOverride()) {
            <app-field label="Nota para forzar el regreso" for="exit-note" hint="Queda en la bitácora. Solo quien está a cargo o el puesto de mando pueden forzarlo.">
              <input app-input id="exit-note" maxlength="200" enterkeyhint="done" [value]="draft.note" (input)="$exit.set({ row: draft.row, outcome: draft.outcome, override: true, note: $any($event.target).value })" />
            </app-field>
          } @else if (draft.outcome === 'RETURNED' && $exitFailing().length) {
            <p class="text-body text-muted-foreground">Solo quien está a cargo puede forzar el regreso.</p>
          }
        }
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$exit.set(null)">Cancelar</button>
          <button app-button type="button" [disabled]="!$exitValid()" (click)="saveExit()">Registrar salida</button>
        </ng-container>
      </app-form-sheet>

      <!-- Lugar de rehabilitación (con más de uno en el mapa) -->
      <app-form-sheet [open]="!!$place()" title="¿A qué lugar de rehabilitación?" [autofocus]="false" (dismiss)="$place.set(null)">
        <div class="flex flex-col gap-2">
          @for (mark of data.rehabMarks; track mark.markId) {
            <button app-button type="button" size="lg" variant="tonal" class="justify-start!" (click)="confirmEnter(mark.markId)"><app-icon name="heart-pulse" [size]="20" />{{ mark.label || 'Rehabilitación' }}</button>
          }
        </div>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$place.set(null)">Cancelar</button>
        </ng-container>
      </app-form-sheet>

      <!-- Encargado de rehabilitación -->
      <app-form-sheet [open]="$leadOpen()" title="Encargado de rehabilitación" description="Registra los signos desde su celular, solo en esta emergencia." [autofocus]="false" (dismiss)="$leadOpen.set(false)">
        <div class="flex flex-col gap-2">
          @for (person of data.people; track person.firefighterId) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="data.rehabLead?.firefighterId === person.firefighterId ? 'primary' : 'tonal'" (click)="setLead(person.firefighterId)">
              {{ person.name }}@if (person.vehicleCode) {<span class="font-mono font-normal">&nbsp;· {{ person.vehicleCode }}</span>}
            </button>
          } @empty {
            <p class="text-body text-muted-foreground">No hay personal en zona.</p>
          }
        </div>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$leadOpen.set(false)">Cancelar</button>
          @if (data.rehabLead) {
            <button app-button type="button" variant="tonal" (click)="setLead(null)">Quitar encargado</button>
          }
        </ng-container>
      </app-form-sheet>

      <!-- Marcar como alto impacto -->
      <app-form-sheet [open]="$markOpen()" title="Marcar como alto impacto" description="Lo automático (MAYDAY, bombero herido, víctima fallecida) ya cuenta solo." [autofocus]="false" (dismiss)="$markOpen.set(false)">
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-1 font-bold">Motivo</legend>
          <div class="flex flex-wrap gap-2">
            @for (item of manualReasons; track item) {
              <button app-choice-chip [selected]="$markReasons().includes(item)" (click)="toggleReason(item)">{{ reasonLabel(item) }}</button>
            }
          </div>
        </fieldset>
        @if ($markReasons().includes('OTHER')) {
          <app-field label="Qué pasó" for="impact-text" hint="Sin nombres ni RUT.">
            <input app-input id="impact-text" maxlength="200" enterkeyhint="done" [value]="$markText()" (input)="$markText.set($any($event.target).value)" />
          </app-field>
        }
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$markOpen.set(false)">Cancelar</button>
          <button app-button type="button" [disabled]="!$markValid() || $busy()" (click)="mark()">Marcar</button>
        </ng-container>
      </app-form-sheet>
    } @else if (store.$failed()) {
      <app-notice variant="critical">No pudimos abrir la salud del personal. Revisa la conexión.</app-notice>
      <button app-button type="button" variant="tonal" class="self-start" (click)="store.refresh()"><app-icon name="rotate-ccw" [size]="20" />Reintentar</button>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }
  `,
})
export class ResponderHealthBoardComponent {
  protected readonly store = inject(ResponderHealthStore);
  readonly #toast = inject(ToastService);

  /** La emergencia sigue abierta (sin cierre total): se registra. */
  readonly $open = input(true, { alias: 'open' });
  /** El voluntario que usa la pantalla (para saber si es el encargado); `null` en la tablet de mando. */
  readonly $myFirefighterId = input<string | null>(null, { alias: 'myFirefighterId' });
  /** «Después de la emergencia» abierta de entrada (desde la tarjeta del panel). */
  readonly $startAfter = input(false, { alias: 'startAfter' });

  protected readonly vitalKeys = VITAL_KEYS;
  protected readonly mlChoices = ML_CHOICES;
  protected readonly noteMax = REHAB_NOTE_MAX;
  protected readonly manualReasons = MANUAL_REASONS;
  protected readonly outcomes: readonly Readonly<{ value: RehabOutcome; label: string; icon: string }>[] = [
    { value: 'RETURNED', label: 'Vuelve a la línea', icon: 'undo-2' },
    { value: 'RELEASED', label: 'Se retira por hoy', icon: 'house' },
    { value: 'TO_EMS', label: 'A atención (SAMU)', icon: 'ambulance' },
  ];

  readonly #tab = signal<Tab | null>(null);
  protected readonly $tabs = computed<SegmentedOption<Tab>[]>(() => {
    const data = this.store.$view();
    return [...(data?.enabled ? [{ value: 'rehab' as const, label: 'Rehabilitación en terreno' }] : []), ...(data?.highImpact ? [{ value: 'after' as const, label: 'Después de la emergencia' }] : [])];
  });
  protected readonly $tab = Object.assign(
    computed<Tab>(() => {
      const tabs = this.$tabs().map((tab) => tab.value);
      const chosen = this.#tab() ?? (this.$startAfter() || this.store.$view()?.frozenAt ? 'after' : 'rehab');
      return tabs.includes(chosen) ? chosen : (tabs[0] ?? 'rehab');
    }),
    { set: (tab: Tab) => this.#tab.set(tab) },
  );
  protected readonly $headline = computed(() => {
    const data = this.store.$view();
    if (!data) return '';
    const marks = data.rehabMarks;
    const place = marks.length === 1 ? `Rehabilitación en ${marks[0]!.label || 'el lugar marcado'}` : marks.length > 1 ? `${marks.length} lugares de rehabilitación` : 'Sin lugar de rehabilitación en el mapa';
    return data.enabled ? `${place} · ${this.store.$rows().length} en zona` : 'La rehabilitación no está activa en esta emergencia.';
  });
  /**
   * El encargado: su id calza con `rehabLead`, o el backend le deja ver los signos sin estar a cargo con la emergencia
   * abierta (durante la emergencia los signos los ven solo el mando, el puesto de mando y el encargado).
   */
  protected readonly $isLead = computed(() => {
    const data = this.store.$view();
    const me = this.$myFirefighterId();
    return (!!me && data?.rehabLead?.firefighterId === me) || (!!data?.canSeeVitals && !data.canCommand && !data.frozenAt);
  });
  protected readonly $canWrite = computed(() => {
    const data = this.store.$view();
    return !!data?.enabled && this.$open() && !data.frozenAt && (data.canCommand || this.$isLead());
  });
  protected readonly $canOverride = computed(() => !!this.store.$view()?.canCommand);
  protected readonly $canLead = computed(() => this.$canWrite() && !!this.store.$view()?.canCommand && !!this.store.$view()?.settings?.rehabLeadEnabled);
  protected readonly $rejections = computed(() => this.store.outbox.$rejections().filter((item) => item.incidentId === this.store.incidentId()));
  protected readonly $busy = signal(false);

  protected readonly $vitals = signal<VitalsDraft | null>(null);
  protected readonly $hydrate = signal<HealthRow | null>(null);
  protected readonly $exit = signal<ExitDraft | null>(null);
  protected readonly $place = signal<HealthRow | null>(null);
  protected readonly $leadOpen = signal(false);
  protected readonly $markOpen = signal(false);
  protected readonly $markReasons = signal<readonly HighImpactReason[]>([]);
  protected readonly $markText = signal('');

  protected readonly $parsedVitals = computed(() => {
    const draft = this.$vitals();
    if (!draft) return {};
    const out: Partial<Record<VitalKey, number>> = {};
    for (const key of VITAL_KEYS) {
      const raw = draft.values[key].trim().replace(',', '.');
      if (raw) out[key] = Number(raw);
    }
    return out;
  });
  protected readonly $vitalsError = computed(() => (this.$vitals() ? vitalsError(this.$parsedVitals()) : null));
  protected readonly $exitFailing = computed<readonly RehabReturnFailure[]>(() => {
    const draft = this.$exit();
    const settings = this.store.$view()?.settings;
    if (!draft?.row.person.rehab || !settings || !draft.row.person.rehab.returnCheck) return [];
    return localReturnCheck(draft.row.person.rehab, settings, Date.now()).failing;
  });
  protected readonly $exitValid = computed(() => {
    const draft = this.$exit();
    if (!draft?.outcome) return false;
    if (draft.outcome !== 'RETURNED' || !this.$exitFailing().length) return true;
    return this.$canOverride() && !!draft.note.trim();
  });
  protected readonly $manualReasons = computed(() => this.store.$view()?.highImpact?.reasons.filter((item) => item.source === 'MANUAL') ?? []);
  protected readonly $markValid = computed(() => !!this.$markReasons().length && (!this.$markReasons().includes('OTHER') || !!this.$markText().trim()));

  protected stateInfo(state: WorkState) {
    return WORK_STATE_INFO[state];
  }
  protected chip(tone: 'success' | 'warning' | 'critical' | 'info') {
    return CHIP_VARIANTS[tone];
  }
  protected state(row: HealthRow) {
    return stateText(row);
  }
  protected task(row: HealthRow) {
    return taskText(row.person);
  }
  protected vitals(row: HealthRow) {
    return row.person.rehab ? vitalsLine(row.person.rehab, clockTime) : '';
  }
  protected clock(iso: string) {
    return clockTime(iso);
  }
  protected date(iso: string) {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
  }
  protected reason(item: Readonly<{ reason: HighImpactReason; text: string | null }>) {
    return reasonText(item);
  }
  protected reasonLabel(reason: HighImpactReason) {
    return HIGH_IMPACT_REASON_LABELS[reason];
  }
  protected vitalLabel(key: VitalKey) {
    return VITAL_LABELS[key];
  }
  protected vitalHint(key: VitalKey) {
    return VITAL_HINTS[key];
  }
  protected rangeText(key: VitalKey) {
    const [min, max] = VITAL_RANGES[key];
    return key === 'temperatureC' ? `${decimal(min)} a ${decimal(max)}` : `${min} a ${max}`;
  }
  protected cylindersText(count: number) {
    return count === 1 ? '1 cilindro' : `${count} cilindros`;
  }
  /** La barra llena al 125 % del límite, como la lámina (40 de 50). */
  protected barValue(row: HealthRow, limit: number) {
    return Math.min(100, Math.round((row.workMinutes / (limit * 1.25)) * 100));
  }
  protected barTone(state: WorkState) {
    return STATE_TONES[state];
  }
  protected failingText(row: HealthRow): string | null {
    const failing = row.person.rehab?.returnCheck?.failing ?? [];
    if (!failing.length) return row.person.rehab?.returnCheck?.ok ? 'Cumple la regla para volver.' : null;
    return `Para volver: ${this.failureList(failing)}.`;
  }
  protected failureList(failing: readonly RehabReturnFailure[]) {
    return failing.map((item) => RETURN_FAILURE_LABELS[item]).join(', ');
  }
  protected rejectionText(code: string, failing: readonly RehabReturnFailure[]) {
    const text = REHAB_REJECTION_LABELS[code] ?? 'el backend lo rechazó.';
    return failing.length ? `${text.replace(/\.$/, '')} (${this.failureList(failing)}).` : text;
  }

  // ---------- acciones ----------

  protected enter(row: HealthRow) {
    const marks = this.store.$view()?.rehabMarks ?? [];
    if (marks.length > 1) {
      this.$place.set(row);
      return;
    }
    void this.store.send({ type: 'REHAB_ENTERED', rehab: { id: crypto.randomUUID(), firefighterId: row.person.firefighterId, markId: marks[0]?.markId ?? null } }, row.person.firefighterId);
  }

  protected confirmEnter(markId: string) {
    const row = this.$place();
    this.$place.set(null);
    if (row) void this.store.send({ type: 'REHAB_ENTERED', rehab: { id: crypto.randomUUID(), firefighterId: row.person.firefighterId, markId } }, row.person.firefighterId);
  }

  protected openVitals(row: HealthRow) {
    this.$vitals.set({ row, values: { ...EMPTY_VITALS }, note: '' });
  }

  protected patchVital(key: VitalKey, value: string) {
    const draft = this.$vitals();
    if (draft) this.$vitals.set({ ...draft, values: { ...draft.values, [key]: value } });
  }

  protected saveVitals() {
    const draft = this.$vitals();
    const rehabId = draft?.row.person.rehab?.id;
    if (!draft || !rehabId || this.$vitalsError()) return;
    const vitals = { ...this.$parsedVitals() };
    if (vitals.temperatureC !== undefined) vitals.temperatureC = Math.round(vitals.temperatureC * 10) / 10;
    void this.store.send({ type: 'REHAB_VITALS', rehab: { rehabId, vitals, ...(draft.note.trim() ? { note: draft.note.trim() } : {}) } }, draft.row.person.firefighterId);
    this.$vitals.set(null);
  }

  protected hydrate(ml: number | null) {
    const row = this.$hydrate();
    const rehabId = row?.person.rehab?.id;
    this.$hydrate.set(null);
    if (!row || !rehabId) return;
    const valid = ml !== null && ml >= REHAB_ML[0] && ml <= REHAB_ML[1];
    void this.store.send({ type: 'REHAB_HYDRATED', rehab: { rehabId, ...(valid ? { ml } : {}) } }, row.person.firefighterId);
  }

  protected openExit(row: HealthRow) {
    this.$exit.set({ row, outcome: null, override: false, note: '' });
  }

  protected saveExit() {
    const draft = this.$exit();
    const rehabId = draft?.row.person.rehab?.id;
    if (!draft?.outcome || !rehabId || !this.$exitValid()) return;
    const override = draft.outcome === 'RETURNED' && this.$exitFailing().length > 0;
    void this.store.send(
      { type: 'REHAB_EXITED', rehab: { rehabId, outcome: draft.outcome, ...(override ? { override: true, note: draft.note.trim() } : draft.note.trim() ? { note: draft.note.trim() } : {}) } },
      draft.row.person.firefighterId,
    );
    this.$exit.set(null);
  }

  protected setLead(firefighterId: string | null) {
    this.$leadOpen.set(false);
    void this.store.send({ type: 'REHAB_LEAD_SET', rehab: { firefighterId } }, firefighterId);
  }

  protected openMark() {
    this.$markReasons.set([]);
    this.$markText.set('');
    this.$markOpen.set(true);
  }

  protected toggleReason(reason: HighImpactReason) {
    this.$markReasons.update((list) => (list.includes(reason) ? list.filter((item) => item !== reason) : [...list, reason]));
  }

  protected mark() {
    const current = this.$manualReasons().map((item) => item.reason);
    const reasons = HIGH_IMPACT_ORDER.filter((reason) => current.includes(reason) || this.$markReasons().includes(reason));
    const text = this.$markReasons().includes('OTHER') ? this.$markText().trim() : (this.$manualReasons().find((item) => item.reason === 'OTHER')?.text ?? null);
    this.#run(this.store.setHighImpact(true, reasons, text), () => this.$markOpen.set(false));
  }

  protected unmark() {
    this.#run(this.store.setHighImpact(false, []), () => this.#toast.show('Se quitó lo marcado a mano. Lo automático sigue contando.', 'success'));
  }

  protected offer() {
    this.#run(this.store.offer(), (offer) => this.#toast.show(`Propuesta enviada a ${offer.offeredCount} ${offer.offeredCount === 1 ? 'voluntario' : 'voluntarios'}.`, 'success'));
  }

  protected dismiss() {
    this.#run(this.store.dismissOffer(), () => undefined);
  }

  #run<T>(request: Observable<T>, done: (value: T) => void) {
    this.$busy.set(true);
    request.subscribe({
      next: (value) => {
        this.$busy.set(false);
        done(value);
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        this.#toast.show(highImpactErrorText(error), 'error');
      },
    });
  }
}

export function highImpactErrorText(error: unknown): string {
  const { status, code, details } = readApiError(error);
  if (status === 0) return 'No hay conexión. Intenta de nuevo al recuperarla.';
  if (code === 'NOT_HIGH_IMPACT') return 'La emergencia ya no está marcada como de alto impacto.';
  if (code === 'OFFER_WINDOW_CLOSED') return details['reason'] === 'NOT_CLOSED' ? 'Se puede ofrecer después del cierre operativo.' : 'El plazo para ofrecer contención terminó.';
  if (status === 403) return 'No tienes permiso para esto.';
  if (code === 'VALIDATION_ERROR' || status === 400) return 'Revisa el motivo: «Otro motivo» necesita un texto.';
  return 'No se pudo guardar. Intenta de nuevo.';
}
