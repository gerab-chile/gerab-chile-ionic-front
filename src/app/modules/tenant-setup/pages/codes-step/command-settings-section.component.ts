import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, forkJoin, of } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { COMMANDER_DEVICES, CommanderDeviceValue, SCI_LEVELS, SciLevelValue } from 'src/app/shared/command';
import { MANAGED_BY_LABELS, RESOURCES } from 'src/app/shared/logistics/logistics';
import { ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SelectComponent, OptionCardComponent, RadioComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { CommandSettings, CommandSettingsChange, CommandSettingsService, VEHICLE_TYPE_LABELS, VehicleDto, VehiclesService } from '../../data-access';

type Draft = Readonly<{
  sciLevel: SciLevelValue;
  suggestedOrgChart: boolean;
  fullSciInDrills: boolean;
  commanderDevices: readonly CommanderDeviceValue[];
  commandVehicleIds: readonly string[];
  reassessmentIntervalMinutes: number;
  reliefHours: number;
  minRestMinutes: number;
  logistics: LogisticsDraft;
}>;

type ManagedBy = 'FIRE_DEPARTMENT' | 'MUNICIPALITY' | 'MIXED';
type ResourceDraft = Readonly<{ managedBy: ManagedBy; institutionName: string; institutionPhone: string }>;
type LogisticsDraft = Readonly<{ resources: Readonly<Record<'FOOD' | 'HYDRATION' | 'FUEL' | 'WATER', ResourceDraft>>; foodAlertHours: number; hydrationAlertHours: number }>;

const POLL_MS = 5 * 60_000;

/**
 * «Mando en la emergencia» en la configuración del cuerpo (T-130, contrato 33): nivel de SCI, con qué equipo manda el
 * comandante de incidente y los carros de comandancia, más el historial de cambios. Se guarda todo junto; el cambio
 * rige para las emergencias nuevas. Si otra persona lo cambió (en vivo o al guardar), se carga lo nuevo.
 */
@Component({
  selector: 'app-command-settings-section',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SelectComponent, OptionCardComponent, RadioComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-section-label id="command-title">Mando en la emergencia</app-section-label>
    <p class="text-body text-muted-foreground">
      Cómo manda tu cuerpo. El tablero de mando se adapta a esto. Un cambio rige para las emergencias nuevas: las que están abiertas siguen como empezaron.
    </p>

    @if ($loadError()) {
      <app-notice variant="critical">No pudimos cargar la configuración del mando. Inténtalo de nuevo.</app-notice>
    } @else if ($draft(); as draft) {
      <fieldset class="flex flex-col gap-3" [disabled]="!$canManage()">
        <legend class="text-body mb-1.5 font-bold">¿Usan el Sistema de Comando de Incidentes (SCI)?</legend>
        @for (level of levels; track level.value) {
          <label app-option-card [heading]="level.label" [description]="level.description">
            <input app-radio type="radio" name="sci-level" [value]="level.value" [checked]="draft.sciLevel === level.value" (change)="setLevel(level.value)" />
          </label>
        }
      </fieldset>

      @if (draft.sciLevel === 'TRAINING') {
        <div class="flex flex-col gap-1 pl-1">
          <app-checkbox [checked]="draft.fullSciInDrills" [disabled]="!$canManage()" (checkedChange)="patch({ fullSciInDrills: $event })">
            Ofrecer practicar el SCI completo en los simulacros
          </app-checkbox>
          <app-checkbox [checked]="draft.suggestedOrgChart" [disabled]="!$canManage()" (checkedChange)="patch({ suggestedOrgChart: $event })">
            Mostrar un organigrama sugerido en las emergencias reales
          </app-checkbox>
        </div>
      }

      <fieldset class="flex flex-col gap-1">
        <legend class="text-body mb-1.5 font-bold">¿Desde dónde manda quien está a cargo?</legend>
        <p class="text-body text-muted-foreground mb-1">Puedes marcar más de uno.</p>
        @for (device of devices; track device.value) {
          <app-checkbox [checked]="draft.commanderDevices.includes(device.value)" [disabled]="!$canManage()" (checkedChange)="toggleDevice(device.value, $event)">
            <span class="flex flex-col">
              <span class="font-bold">{{ device.label }}</span>
              <span class="text-muted-foreground">{{ device.description }}</span>
            </span>
          </app-checkbox>
        }
      </fieldset>

      <fieldset class="flex flex-col gap-1">
        <legend class="text-body mb-1.5 font-bold">Carros de comandancia</legend>
        @if ($vehicles().length) {
          <div class="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            @for (vehicle of $vehicles(); track vehicle.id) {
              <app-checkbox [checked]="draft.commandVehicleIds.includes(vehicle.id)" [disabled]="!$canManage()" (checkedChange)="toggleVehicle(vehicle.id, $event)">
                <span class="font-mono">{{ vehicle.code }}</span>
                <span class="text-muted-foreground"> · {{ typeLabels[vehicle.type] ?? vehicle.type }}</span>
              </app-checkbox>
            }
          </div>
        } @else {
          <p class="text-body text-muted-foreground">El cuerpo todavía no tiene carros.</p>
        }
      </fieldset>

      <app-field label="Reevaluar cada" for="reassessment-interval" hint="El tablero de mando avisa a quien está a cargo cuando toca reevaluar la situación.">
        <select app-select id="reassessment-interval" [disabled]="!$canManage()" (change)="patch({ reassessmentIntervalMinutes: +$any($event.target).value })">
          @for (minutes of intervals; track minutes) {
            <option [value]="minutes" [selected]="draft.reassessmentIntervalMinutes === minutes">{{ minutes }} minutos</option>
          }
        </select>
      </app-field>

      <!-- Contrato 53: relevo de la gente en terreno (fuerza de tarea). -->
      <div class="grid gap-4 sm:grid-cols-2">
        <app-field label="Relevo a las" for="relief-hours" hint="Aviso de relevo por horas en terreno. «Relevo pronto» una hora antes.">
          <select app-select id="relief-hours" [disabled]="!$canManage()" (change)="patch({ reliefHours: +$any($event.target).value })">
            @for (hours of reliefHours; track hours) {
              <option [value]="hours" [selected]="draft.reliefHours === hours">{{ hours }} horas</option>
            }
          </select>
        </app-field>
        <app-field label="Descanso que reinicia el turno" for="min-rest" hint="Uno más corto solo pausa las horas en terreno.">
          <select app-select id="min-rest" [disabled]="!$canManage()" (change)="patch({ minRestMinutes: +$any($event.target).value })">
            @for (minutes of restMinutes; track minutes) {
              <option [value]="minutes" [selected]="draft.minRestMinutes === minutes">{{ restLabel(minutes) }}</option>
            }
          </select>
        </app-field>
      </div>

      <!-- Contrato 54: quién gestiona cada recurso de la logística; si es otra institución, GERAB solo registra lo que llega. -->
      <section class="flex flex-col gap-3" aria-labelledby="logistics-title">
        <h3 id="logistics-title" class="text-body-lg font-bold">Logística</h3>
        <p class="text-body text-muted-foreground">Quién pone cada cosa en una emergencia larga. Si es otra institución, aquí solo se registra lo que llega.</p>
        @for (item of resources; track item.resource) {
          @let res = draft.logistics.resources[item.resource];
          <div class="border-border flex flex-col gap-2 border-b pb-3">
            <app-field [label]="item.label" [for]="'logistics-' + item.resource">
              <select app-select [id]="'logistics-' + item.resource" [disabled]="!$canManage()" (change)="patchResource(item.resource, { managedBy: $any($event.target).value })">
                @for (option of managedBy; track option.value) {
                  <option [value]="option.value" [selected]="res.managedBy === option.value">{{ option.label }}</option>
                }
              </select>
            </app-field>
            @if (res.managedBy !== 'FIRE_DEPARTMENT') {
              <div class="grid gap-3 sm:grid-cols-2">
                <app-field label="Institución" [for]="'logistics-name-' + item.resource" hint="Por ejemplo: Municipalidad de Lanco">
                  <input app-input [id]="'logistics-name-' + item.resource" maxlength="80" [disabled]="!$canManage()" [value]="res.institutionName" (input)="patchResource(item.resource, { institutionName: $any($event.target).value })" />
                </app-field>
                <app-field label="Teléfono (opcional)" [for]="'logistics-phone-' + item.resource">
                  <input app-input mono [id]="'logistics-phone-' + item.resource" type="tel" inputmode="tel" maxlength="20" [disabled]="!$canManage()" [value]="res.institutionPhone" (input)="patchResource(item.resource, { institutionPhone: $any($event.target).value })" />
                </app-field>
              </div>
            }
          </div>
        }
        <div class="grid gap-4 sm:grid-cols-2">
          <app-field label="Aviso sin comer" for="food-alert" hint="Horas desde la última entrega o desde que llegó.">
            <select app-select id="food-alert" [disabled]="!$canManage()" (change)="patchLogistics({ foodAlertHours: +$any($event.target).value })">
              @for (hours of foodHours; track hours) {
                <option [value]="hours" [selected]="draft.logistics.foodAlertHours === hours">{{ hours }} horas</option>
              }
            </select>
          </app-field>
          <app-field label="Aviso sin beber" for="hydration-alert">
            <select app-select id="hydration-alert" [disabled]="!$canManage()" (change)="patchLogistics({ hydrationAlertHours: +$any($event.target).value })">
              @for (hours of hydrationHours; track hours) {
                <option [value]="hours" [selected]="draft.logistics.hydrationAlertHours === hours">{{ hours === 1 ? '1 hora' : hours + ' horas' }}</option>
              }
            </select>
          </app-field>
        </div>
      </section>

      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      @if ($canManage()) {
        <div class="flex flex-wrap items-center gap-3">
          <button app-button type="button" [disabled]="!$dirty() || !!$problem()" [loading]="$saving()" (click)="save()">Guardar el mando</button>
          @if ($dirty()) {
            <button app-button type="button" variant="text" (click)="reset()">Deshacer los cambios</button>
          }
        </div>
      }

      @if ($changes().length) {
        <details class="text-body">
          <summary class="min-h-touch flex cursor-pointer items-center font-bold">Historial de cambios · {{ $changes().length }}</summary>
          <ul class="flex flex-col gap-2 pt-2">
            @for (change of $changes(); track change.id) {
              <li class="border-border border-l-2 pl-3">
                <span class="text-muted-foreground font-mono">{{ when(change.changedAt) }}</span>
                · {{ change.changedBy?.name ?? 'Alguien' }}: {{ describe(change) }}
              </li>
            }
          </ul>
        </details>
      }
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }
  `,
})
export class CommandSettingsSectionComponent {
  readonly #service = inject(CommandSettingsService);
  readonly #vehiclesService = inject(VehiclesService);
  readonly #toast = inject(ToastService);

  readonly $canManage = input(false, { alias: 'canManage' });

  protected readonly levels = SCI_LEVELS;
  protected readonly devices = COMMANDER_DEVICES;
  protected readonly intervals = [5, 10, 15, 20, 25, 30];
  /** Contrato 53: relevo de 4 a 24 horas y descanso que reinicia el turno de 30 minutos a 8 horas. */
  protected readonly reliefHours = [4, 6, 8, 10, 12, 14, 16, 18, 20, 24];
  protected readonly restMinutes = [30, 45, 60, 90, 120, 180, 240, 360, 480];
  /** Contrato 54: quién gestiona cada recurso y los avisos de alimentación (comer de 2 a 8 h, beber de 1 a 4 h). */
  protected readonly resources = RESOURCES;
  protected readonly managedBy = (['FIRE_DEPARTMENT', 'MUNICIPALITY', 'MIXED'] as const).map((value) => ({ value, label: MANAGED_BY_LABELS[value] }));
  protected readonly foodHours = [2, 3, 4, 5, 6, 7, 8];
  protected readonly hydrationHours = [1, 2, 3, 4];

  protected restLabel(minutes: number): string {
    if (minutes < 60) return `${minutes} minutos`;
    const hours = minutes / 60;
    return hours === 1 ? '1 hora' : `${hours.toLocaleString('es-CL')} horas`;
  }
  protected readonly typeLabels: Record<string, string> = VEHICLE_TYPE_LABELS;

  readonly #saved = signal<CommandSettings | null>(null);
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $vehicles = signal<readonly VehicleDto[]>([]);
  protected readonly $changes = signal<readonly CommandSettingsChange[]>([]);
  protected readonly $saving = signal(false);
  protected readonly $loadError = signal(false);

  protected readonly $dirty = computed(() => {
    const saved = this.#saved();
    const draft = this.$draft();
    return !!saved && !!draft && JSON.stringify(normalize(draft)) !== JSON.stringify(normalize(toDraft(saved)));
  });
  protected readonly $problem = computed(() => {
    const draft = this.$draft();
    if (!draft) return null;
    if (!draft.commanderDevices.length) return 'Marca al menos un equipo desde donde se manda.';
    if (draft.commanderDevices.includes('COMMAND_VEHICLE_TABLET') && !draft.commandVehicleIds.length) return 'Para usar la tablet del carro de comandancia, marca cuál es ese carro.';
    const missing = RESOURCES.find((item) => draft.logistics.resources[item.resource].managedBy !== 'FIRE_DEPARTMENT' && !draft.logistics.resources[item.resource].institutionName.trim());
    if (missing) return `Escribe qué institución gestiona ${missing.label.toLowerCase()}.`;
    return null;
  });

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['tenant-settings.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() =>
          forkJoin({
            command: this.#service.get(),
            vehicles: this.$vehicles().length ? of(this.$vehicles()) : this.#vehiclesService.list(),
            changes: this.#service.changes().pipe(catchError(() => of([]))),
          }).pipe(
            catchError(() => {
              this.$loadError.set(!this.#saved());
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ command, vehicles, changes }) => {
        this.$vehicles.set(vehicles);
        this.$changes.set(changes);
        this.$loadError.set(false);
        // Lo que llega de otra persona no pisa lo que se está editando aquí.
        if (this.#saved()?.version === command.version && this.$draft()) return;
        const dirty = this.$dirty();
        this.#saved.set(command);
        if (!dirty) this.$draft.set(this.#initial(command, vehicles));
      });
  }

  protected setLevel(sciLevel: SciLevelValue) {
    // Las opciones de capacitación solo valen en capacitación (el backend las rechaza con otro nivel).
    this.patch(sciLevel === 'TRAINING' ? { sciLevel } : { sciLevel, suggestedOrgChart: false, fullSciInDrills: false });
  }

  protected patch(changes: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...changes });
  }

  protected patchLogistics(changes: Partial<LogisticsDraft>) {
    const draft = this.$draft();
    if (draft) this.patch({ logistics: { ...draft.logistics, ...changes } });
  }

  protected patchResource(resource: keyof LogisticsDraft['resources'], changes: Partial<ResourceDraft>) {
    const draft = this.$draft();
    if (draft) this.patchLogistics({ resources: { ...draft.logistics.resources, [resource]: { ...draft.logistics.resources[resource], ...changes } } });
  }

  protected toggleDevice(device: CommanderDeviceValue, checked: boolean) {
    const draft = this.$draft();
    if (draft) this.patch({ commanderDevices: checked ? [...draft.commanderDevices, device] : draft.commanderDevices.filter((item) => item !== device) });
  }

  protected toggleVehicle(id: string, checked: boolean) {
    const draft = this.$draft();
    if (draft) this.patch({ commandVehicleIds: checked ? [...draft.commandVehicleIds, id] : draft.commandVehicleIds.filter((item) => item !== id) });
  }

  protected reset() {
    const saved = this.#saved();
    if (saved) this.$draft.set(toDraft(saved));
  }

  protected save() {
    const saved = this.#saved();
    const draft = this.$draft();
    if (!saved || !draft || this.$problem()) return;
    this.$saving.set(true);
    this.#service.save({ ...normalize(draft), version: saved.version }).subscribe({
      next: (command) => {
        this.$saving.set(false);
        this.#saved.set(command);
        this.$draft.set(toDraft(command));
        this.#toast.show('Guardado. Rige para las emergencias nuevas.', 'success');
        this.#service.changes().subscribe({ next: (changes) => this.$changes.set(changes), error: () => undefined });
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details } = readApiError(error);
        if (code === 'STALE_COMMAND_SETTINGS' && details['command']) {
          const command = details['command'] as CommandSettings;
          this.#saved.set(command);
          this.$draft.set(toDraft(command));
          this.#toast.show('Otra persona cambió el mando recién. Cargamos lo nuevo: revisa y vuelve a guardar.', 'error');
          return;
        }
        this.#toast.show(code === 'VALIDATION_ERROR' ? 'Revisa los datos del mando: hay algo que no calza.' : 'No se pudo guardar. Inténtalo de nuevo.', 'error');
      },
    });
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
  }

  /** «de No usamos SCI a Nos estamos capacitando · equipos: celular, tablet del carro del oficial». */
  protected describe(change: CommandSettingsChange): string {
    const { before, after } = change;
    const parts: string[] = [];
    const level = (value: string) => SCI_LEVELS.find((item) => item.value === value)?.label ?? value;
    const device = (value: string) => COMMANDER_DEVICES.find((item) => item.value === value)?.label.toLowerCase() ?? value;
    if (before.sciLevel !== after.sciLevel) parts.push(`de «${level(before.sciLevel)}» a «${level(after.sciLevel)}»`);
    if (before.fullSciInDrills !== after.fullSciInDrills) parts.push(after.fullSciInDrills ? 'SCI completo en simulacros' : 'sin SCI completo en simulacros');
    if (before.suggestedOrgChart !== after.suggestedOrgChart) parts.push(after.suggestedOrgChart ? 'con organigrama sugerido' : 'sin organigrama sugerido');
    if ([...before.commanderDevices].sort().join() !== [...after.commanderDevices].sort().join()) parts.push(`equipos: ${after.commanderDevices.map(device).join(', ')}`);
    if ([...before.commandVehicleIds].sort().join() !== [...after.commandVehicleIds].sort().join()) {
      const codes = after.commandVehicleIds.map((id) => this.$vehicles().find((vehicle) => vehicle.id === id)?.code ?? 'un carro');
      parts.push(codes.length ? `comandancia: ${codes.join(', ')}` : 'sin carros de comandancia');
    }
    if (before.reassessmentIntervalMinutes !== after.reassessmentIntervalMinutes) parts.push(`reevaluar cada ${after.reassessmentIntervalMinutes} min`);
    if (before.reliefHours !== after.reliefHours) parts.push(`relevo a las ${after.reliefHours} h`);
    if (before.minRestMinutes !== after.minRestMinutes) parts.push(`descanso de ${this.restLabel(after.minRestMinutes)}`);
    const was = before.logistics;
    const now = after.logistics;
    if (was && now) {
      for (const item of RESOURCES) {
        const a = was.resources[item.resource];
        const b = now.resources[item.resource];
        if (a.managedBy !== b.managedBy || (a.institutionName ?? '') !== (b.institutionName ?? '')) parts.push(`${item.label.toLowerCase()}: ${b.managedBy === 'FIRE_DEPARTMENT' ? 'el cuerpo' : (b.institutionName ?? MANAGED_BY_LABELS[b.managedBy].toLowerCase())}${b.managedBy === 'MIXED' ? ' (mixto)' : ''}`);
      }
      if (was.foodAlertHours !== now.foodAlertHours) parts.push(`aviso sin comer a las ${now.foodAlertHours} h`);
      if (was.hydrationAlertHours !== now.hydrationAlertHours) parts.push(`aviso sin beber a las ${now.hydrationAlertHours} h`);
    }
    return parts.join(' · ') || 'sin cambios visibles';
  }

  /** La primera vez (nunca guardado), los carros de tipo comandancia vienen marcados (decisión 2). */
  #initial(command: CommandSettings, vehicles: readonly VehicleDto[]): Draft {
    const draft = toDraft(command);
    if (command.version > 0 || draft.commandVehicleIds.length) return draft;
    return { ...draft, commandVehicleIds: vehicles.filter((vehicle) => vehicle.type === 'COMMAND').map((vehicle) => vehicle.id) };
  }
}

function toDraft(command: CommandSettings): Draft {
  return {
    sciLevel: command.sciLevel,
    suggestedOrgChart: command.suggestedOrgChart,
    fullSciInDrills: command.fullSciInDrills,
    commanderDevices: command.commanderDevices,
    commandVehicleIds: command.commandVehicleIds,
    reassessmentIntervalMinutes: command.reassessmentIntervalMinutes ?? 10,
    reliefHours: command.reliefHours ?? 12,
    minRestMinutes: command.minRestMinutes ?? 60,
    logistics: logisticsDraft(command.logistics),
  };
}

const OWN: ResourceDraft = { managedBy: 'FIRE_DEPARTMENT', institutionName: '', institutionPhone: '' };

function logisticsDraft(value: CommandSettings['logistics'] | null | undefined): LogisticsDraft {
  const resource = (key: 'FOOD' | 'HYDRATION' | 'FUEL' | 'WATER'): ResourceDraft => {
    const item = value?.resources?.[key];
    return item ? { managedBy: item.managedBy, institutionName: item.institutionName ?? '', institutionPhone: item.institutionPhone ?? '' } : OWN;
  };
  return { resources: { FOOD: resource('FOOD'), HYDRATION: resource('HYDRATION'), FUEL: resource('FUEL'), WATER: resource('WATER') }, foodAlertHours: value?.foodAlertHours ?? 4, hydrationAlertHours: value?.hydrationAlertHours ?? 2 };
}

/** Orden estable para comparar y enviar. */
function normalize(draft: Draft) {
  return {
    sciLevel: draft.sciLevel,
    suggestedOrgChart: draft.sciLevel === 'TRAINING' && draft.suggestedOrgChart,
    fullSciInDrills: draft.sciLevel === 'TRAINING' && draft.fullSciInDrills,
    commanderDevices: COMMANDER_DEVICES.map((device) => device.value).filter((value) => draft.commanderDevices.includes(value)),
    commandVehicleIds: [...draft.commandVehicleIds].sort(),
    reassessmentIntervalMinutes: draft.reassessmentIntervalMinutes,
    reliefHours: draft.reliefHours,
    minRestMinutes: draft.minRestMinutes,
    logistics: {
      resources: Object.fromEntries(
        RESOURCES.map(({ resource }) => {
          const item = draft.logistics.resources[resource];
          const own = item.managedBy === 'FIRE_DEPARTMENT';
          return [resource, { managedBy: item.managedBy, institutionName: own ? null : item.institutionName.trim() || null, institutionPhone: own ? null : item.institutionPhone.trim() || null }];
        }),
      ) as Record<'FOOD' | 'HYDRATION' | 'FUEL' | 'WATER', { managedBy: ManagedBy; institutionName: string | null; institutionPhone: string | null }>,
      foodAlertHours: draft.logistics.foodAlertHours,
      hydrationAlertHours: draft.logistics.hydrationAlertHours,
    },
  };
}
