import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, forkJoin, of } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { COMMANDER_DEVICES, CommanderDeviceValue, SCI_LEVELS, SciLevelValue } from 'src/app/shared/command';
import { ButtonComponent, CheckboxComponent, FieldComponent, NoticeComponent, SelectComponent, OptionCardComponent, RadioComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { CommandSettings, CommandSettingsChange, CommandSettingsService, VEHICLE_TYPE_LABELS, VehicleDto, VehiclesService } from '../../data-access';

type Draft = Readonly<{
  sciLevel: SciLevelValue;
  suggestedOrgChart: boolean;
  fullSciInDrills: boolean;
  commanderDevices: readonly CommanderDeviceValue[];
  commandVehicleIds: readonly string[];
  reassessmentIntervalMinutes: number;
}>;

const POLL_MS = 5 * 60_000;

/**
 * «Mando en la emergencia» en la configuración del cuerpo (T-130, contrato 33): nivel de SCI, con qué equipo manda el
 * comandante de incidente y los carros de comandancia, más el historial de cambios. Se guarda todo junto; el cambio
 * rige para las emergencias nuevas. Si otra persona lo cambió (en vivo o al guardar), se carga lo nuevo.
 */
@Component({
  selector: 'app-command-settings-section',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, NoticeComponent, SelectComponent, OptionCardComponent, RadioComponent, SectionLabelComponent],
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
  };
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
  };
}
