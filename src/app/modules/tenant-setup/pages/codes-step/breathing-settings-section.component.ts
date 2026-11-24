import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, forkJoin, of } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, RadioComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';
import { BreathingSettings, BreathingSettingsChange, BreathingSettingsService } from '../../data-access';

interface CylinderDraft { id: string; name: string; liters: string; workingPressureBar: string; isDefault: boolean; active: boolean; isNew: boolean }
interface Draft {
  defaultConsumptionLpm: number;
  lowPercent: number;
  lowWarningMinutes: number;
  accountabilityIntervalMinutes: number;
  cylinders: CylinderDraft[];
}

const POLL_MS = 5 * 60_000;

/**
 * «Equipos de respiración» en la configuración del cuerpo (T-057, contrato 35): los cilindros que usa el cuerpo (litros
 * y presión de trabajo, uno por defecto) y los parámetros del cálculo de aire y del control de personal, con historial.
 * Los cilindros no se borran: se archivan, porque las entradas antiguas los nombran. Rige para las emergencias nuevas.
 */
@Component({
  selector: 'app-breathing-settings-section',
  imports: [ButtonComponent, FieldComponent, IconComponent, InputComponent, NoticeComponent, RadioComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-section-label id="breathing-title">Equipos de respiración</app-section-label>
    <p class="text-body text-muted-foreground">
      Con los cilindros y el consumo, el tablero de mando estima el aire que le queda a cada bombero con ERA. La estimación nunca reemplaza la alarma del equipo. Un cambio rige para las emergencias nuevas.
    </p>

    @if ($loadError()) {
      <app-notice variant="critical">No pudimos cargar los equipos de respiración. Inténtalo de nuevo.</app-notice>
    } @else if ($draft(); as draft) {
      <fieldset class="flex flex-col gap-3" [disabled]="!$canManage()">
        <legend class="text-body mb-1.5 font-bold">Cilindros</legend>
        @for (cylinder of $active(); track cylinder.id) {
          <div class="border-border rounded-tile grid gap-3 border p-3 sm:grid-cols-[1fr_7rem_8rem_auto] sm:items-end">
            <app-field label="Nombre" [for]="'cyl-name-' + cylinder.id">
              <input app-input [id]="'cyl-name-' + cylinder.id" maxlength="60" [value]="cylinder.name" (input)="patchCylinder(cylinder.id, { name: $any($event.target).value })" />
            </app-field>
            <app-field label="Litros" [for]="'cyl-liters-' + cylinder.id">
              <input app-input mono [id]="'cyl-liters-' + cylinder.id" inputmode="decimal" maxlength="4" [value]="cylinder.liters" (input)="patchCylinder(cylinder.id, { liters: $any($event.target).value })" />
            </app-field>
            <app-field label="Presión (bar)" [for]="'cyl-bar-' + cylinder.id">
              <input app-input mono [id]="'cyl-bar-' + cylinder.id" inputmode="numeric" maxlength="3" [value]="cylinder.workingPressureBar" (input)="patchCylinder(cylinder.id, { workingPressureBar: $any($event.target).value })" />
            </app-field>
            <div class="flex flex-wrap items-center gap-2">
              <label class="text-body min-h-touch inline-flex items-center gap-2">
                <input app-radio type="radio" name="cyl-default" [checked]="cylinder.isDefault" (change)="setDefault(cylinder.id)" />
                Por defecto
              </label>
              @if ($canManage()) {
                <button app-button type="button" variant="text" (click)="archive(cylinder)">{{ cylinder.isNew ? 'Quitar' : 'Archivar' }}</button>
              }
            </div>
          </div>
        } @empty {
          <p class="text-body text-muted-foreground">Todavía no hay cilindros. Sin ellos no se pueden anotar entradas con ERA.</p>
        }
        @if ($canManage()) {
          <button app-button type="button" variant="tonal" class="self-start" (click)="addCylinder()">
            <app-icon name="plus" [size]="20" />
            Agregar cilindro
          </button>
        }
        @if ($archived().length) {
          <p class="text-body text-muted-foreground">Archivados: {{ archivedNames() }}.</p>
          @if ($canManage()) {
            <div class="flex flex-wrap gap-2">
              @for (cylinder of $archived(); track cylinder.id) {
                <button app-button type="button" variant="text" (click)="patchCylinder(cylinder.id, { active: true })">Volver a usar {{ cylinder.name }}</button>
              }
            </div>
          }
        }
      </fieldset>

      <div class="grid gap-4 sm:grid-cols-2">
        <app-field label="Consumo promedio (L/min)" for="breathing-consumption" hint="Se usa con quien todavía no tiene entradas anteriores. Entre 20 y 100.">
          <input app-input mono id="breathing-consumption" inputmode="numeric" maxlength="3" [disabled]="!$canManage()" [value]="draft.defaultConsumptionLpm" (input)="patch({ defaultConsumptionLpm: +$any($event.target).value })" />
        </app-field>
        <app-field label="Alarma del equipo" for="breathing-low" hint="El porcentaje de la presión donde suena la alarma de baja presión.">
          <select app-select id="breathing-low" [disabled]="!$canManage()" (change)="patch({ lowPercent: +$any($event.target).value })">
            @for (value of lowPercents; track value) {
              <option [value]="value" [selected]="draft.lowPercent === value">{{ value }} %</option>
            }
          </select>
        </app-field>
        <app-field label="Avisar antes de la alarma" for="breathing-warning" hint="«Autonomía baja» en el tablero y aviso a quien está a cargo.">
          <select app-select id="breathing-warning" [disabled]="!$canManage()" (change)="patch({ lowWarningMinutes: +$any($event.target).value })">
            @for (value of warningMinutes; track value) {
              <option [value]="value" [selected]="draft.lowWarningMinutes === value">{{ value }} minutos</option>
            }
          </select>
        </app-field>
        <app-field label="Control de personal cada" for="breathing-accountability" hint="El tablero avisa cuando toca un nuevo control.">
          <select app-select id="breathing-accountability" [disabled]="!$canManage()" (change)="patch({ accountabilityIntervalMinutes: +$any($event.target).value })">
            @for (value of intervals; track value) {
              <option [value]="value" [selected]="draft.accountabilityIntervalMinutes === value">{{ value }} minutos</option>
            }
          </select>
        </app-field>
      </div>
      <p class="text-body text-muted-foreground">Regreso: al usar la mitad del aire útil, desde la presión de entrada hasta la alarma.</p>

      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      @if ($canManage()) {
        <div class="flex flex-wrap items-center gap-3">
          <button app-button type="button" [disabled]="!$dirty() || !!$problem()" [loading]="$saving()" (click)="save()">Guardar los equipos</button>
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
export class BreathingSettingsSectionComponent {
  readonly #service = inject(BreathingSettingsService);
  readonly #toast = inject(ToastService);

  readonly $canManage = input(false, { alias: 'canManage' });

  protected readonly lowPercents = [20, 25, 30, 35];
  protected readonly warningMinutes = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly intervals = [5, 10, 15, 20, 25, 30];

  readonly #saved = signal<BreathingSettings | null>(null);
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $changes = signal<readonly BreathingSettingsChange[]>([]);
  protected readonly $saving = signal(false);
  protected readonly $loadError = signal(false);

  protected readonly $active = computed(() => this.$draft()?.cylinders.filter((cylinder) => cylinder.active) ?? []);
  protected readonly $archived = computed(() => this.$draft()?.cylinders.filter((cylinder) => !cylinder.active && !cylinder.isNew) ?? []);
  protected readonly $dirty = computed(() => {
    const saved = this.#saved();
    const draft = this.$draft();
    return !!saved && !!draft && JSON.stringify(toInput(draft)) !== JSON.stringify(toInput(toDraft(saved)));
  });
  protected readonly $problem = computed(() => {
    const draft = this.$draft();
    if (!draft) return null;
    const active = draft.cylinders.filter((cylinder) => cylinder.active);
    for (const cylinder of active) {
      const liters = Number(cylinder.liters.replace(',', '.'));
      const bar = Number(cylinder.workingPressureBar);
      if (!cylinder.name.trim()) return 'Cada cilindro necesita un nombre.';
      if (!(liters >= 3 && liters <= 12)) return `«${cylinder.name}»: los litros van de 3 a 12.`;
      if (!Number.isInteger(bar) || bar < 150 || bar > 350) return `«${cylinder.name}»: la presión va de 150 a 350 bar.`;
    }
    const names = active.map((cylinder) => cylinder.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) return 'Dos cilindros tienen el mismo nombre.';
    if (active.length && active.filter((cylinder) => cylinder.isDefault).length !== 1) return 'Marca un cilindro por defecto.';
    if (draft.cylinders.length > 20) return 'Hasta 20 cilindros.';
    if (!(draft.defaultConsumptionLpm >= 20 && draft.defaultConsumptionLpm <= 100)) return 'El consumo promedio va de 20 a 100 L/min.';
    return null;
  });

  constructor() {
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['tenant-settings.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() =>
          forkJoin({ breathing: this.#service.get(), changes: this.#service.changes().pipe(catchError(() => of([]))) }).pipe(
            catchError(() => {
              this.$loadError.set(!this.#saved());
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ breathing, changes }) => {
        this.$changes.set(changes);
        this.$loadError.set(false);
        if (this.#saved()?.version === breathing.version && this.$draft()) return;
        const dirty = this.$dirty();
        this.#saved.set(breathing);
        if (!dirty) this.$draft.set(toDraft(breathing));
      });
  }

  protected archivedNames(): string {
    return this.$archived()
      .map((cylinder) => cylinder.name)
      .join(', ');
  }

  protected patch(changes: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...changes });
  }

  protected patchCylinder(id: string, changes: Partial<CylinderDraft>) {
    this.$draft.update((draft) => {
      if (!draft) return draft;
      let cylinders = draft.cylinders.map((cylinder) => (cylinder.id === id ? { ...cylinder, ...changes } : cylinder));
      // Un cilindro que vuelve a usarse sin otro por defecto queda por defecto.
      if (changes.active && !cylinders.some((cylinder) => cylinder.active && cylinder.isDefault)) cylinders = cylinders.map((cylinder) => ({ ...cylinder, isDefault: cylinder.id === id }));
      return { ...draft, cylinders };
    });
  }

  protected setDefault(id: string) {
    this.$draft.update((draft) => draft && { ...draft, cylinders: draft.cylinders.map((cylinder) => ({ ...cylinder, isDefault: cylinder.id === id })) });
  }

  protected addCylinder() {
    this.$draft.update((draft) => {
      if (!draft) return draft;
      const first = !draft.cylinders.some((cylinder) => cylinder.active);
      return { ...draft, cylinders: [...draft.cylinders, { id: crypto.randomUUID(), name: first ? '6,8 L · 300 bar' : '', liters: '6.8', workingPressureBar: '300', isDefault: first, active: true, isNew: true }] };
    });
  }

  /** Un cilindro nuevo se quita; uno guardado se archiva. Si era el por defecto, pasa al primero que queda. */
  protected archive(target: CylinderDraft) {
    this.$draft.update((draft) => {
      if (!draft) return draft;
      let cylinders = target.isNew ? draft.cylinders.filter((cylinder) => cylinder.id !== target.id) : draft.cylinders.map((cylinder) => (cylinder.id === target.id ? { ...cylinder, active: false, isDefault: false } : cylinder));
      const active = cylinders.filter((cylinder) => cylinder.active);
      if (active.length && !active.some((cylinder) => cylinder.isDefault)) cylinders = cylinders.map((cylinder) => ({ ...cylinder, isDefault: cylinder.id === active[0]!.id }));
      return { ...draft, cylinders };
    });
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
    this.#service.save({ ...toInput(draft), returnRule: 'HALF_USABLE', version: saved.version }).subscribe({
      next: (breathing) => {
        this.$saving.set(false);
        this.#saved.set(breathing);
        this.$draft.set(toDraft(breathing));
        this.#toast.show('Guardado. Rige para las emergencias nuevas.', 'success');
        this.#service.changes().subscribe({ next: (changes) => this.$changes.set(changes), error: () => undefined });
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details } = readApiError(error);
        if (code === 'STALE_BREATHING_SETTINGS' && details['breathing']) {
          const breathing = details['breathing'] as BreathingSettings;
          this.#saved.set(breathing);
          this.$draft.set(toDraft(breathing));
          this.#toast.show('Otra persona cambió los equipos recién. Cargamos lo nuevo: revisa y vuelve a guardar.', 'error');
          return;
        }
        this.#toast.show(code === 'VALIDATION_ERROR' ? 'Revisa los cilindros: hay algo que no calza.' : 'No se pudo guardar. Inténtalo de nuevo.', 'error');
      },
    });
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
  }

  /** «agregó 9 L · 300 bar · consumo 45 L/min · control cada 15 min». */
  protected describe(change: BreathingSettingsChange): string {
    const { before, after } = change;
    const parts: string[] = [];
    const beforeById = new Map(before.cylinders.map((cylinder) => [cylinder.id, cylinder]));
    for (const cylinder of after.cylinders) {
      const old = beforeById.get(cylinder.id);
      if (!old) parts.push(`agregó «${cylinder.name}»`);
      else if (old.active && !cylinder.active) parts.push(`archivó «${cylinder.name}»`);
      else if (!old.active && cylinder.active) parts.push(`volvió a usar «${cylinder.name}»`);
      else if (old.name !== cylinder.name || old.liters !== cylinder.liters || old.workingPressureBar !== cylinder.workingPressureBar) parts.push(`cambió «${cylinder.name}»`);
      if (cylinder.isDefault && !old?.isDefault) parts.push(`por defecto «${cylinder.name}»`);
    }
    if (before.defaultConsumptionLpm !== after.defaultConsumptionLpm) parts.push(`consumo ${after.defaultConsumptionLpm} L/min`);
    if (before.lowPercent !== after.lowPercent) parts.push(`alarma al ${after.lowPercent} %`);
    if (before.lowWarningMinutes !== after.lowWarningMinutes) parts.push(`avisar ${after.lowWarningMinutes} min antes`);
    if (before.accountabilityIntervalMinutes !== after.accountabilityIntervalMinutes) parts.push(`control cada ${after.accountabilityIntervalMinutes} min`);
    return parts.join(' · ') || 'sin cambios visibles';
  }
}

function toDraft(settings: BreathingSettings): Draft {
  return {
    defaultConsumptionLpm: settings.defaultConsumptionLpm,
    lowPercent: settings.lowPercent,
    lowWarningMinutes: settings.lowWarningMinutes,
    accountabilityIntervalMinutes: settings.accountabilityIntervalMinutes,
    cylinders: settings.cylinders.map((cylinder) => ({
      id: cylinder.id,
      name: cylinder.name,
      liters: String(cylinder.liters),
      workingPressureBar: String(cylinder.workingPressureBar),
      isDefault: cylinder.isDefault,
      active: cylinder.active,
      isNew: false,
    })),
  };
}

/** Lo que se envía (y lo que se compara para saber si hay cambios). */
function toInput(draft: Draft) {
  return {
    defaultConsumptionLpm: draft.defaultConsumptionLpm,
    lowPercent: draft.lowPercent,
    lowWarningMinutes: draft.lowWarningMinutes,
    accountabilityIntervalMinutes: draft.accountabilityIntervalMinutes,
    cylinders: draft.cylinders.map((cylinder) => ({
      id: cylinder.id,
      name: cylinder.name.trim(),
      liters: Math.round(Number(cylinder.liters.replace(',', '.')) * 10) / 10,
      workingPressureBar: Number(cylinder.workingPressureBar),
      isDefault: cylinder.active && cylinder.isDefault,
      active: cylinder.active,
    })),
  };
}
