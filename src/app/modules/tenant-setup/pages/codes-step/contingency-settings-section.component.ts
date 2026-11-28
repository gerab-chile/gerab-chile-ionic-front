import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ContingencyApi, contingencyErrorText, ContingencyLevel } from 'src/app/shared/contingency';
import { ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';

type Priority = 'HIGH' | 'MEDIUM' | 'LOW';
interface LevelDraft {
  level: number;
  name: string;
  reducedDispatch: Record<Priority, number | null>;
  stationReserve: number;
  suggestGeneralCall: boolean;
}

/**
 * «Contingencia» en la configuración del cuerpo (T-065, contrato 40): los tres grados con su nombre, cuántos carros se
 * sugieren como máximo por prioridad, la reserva por cuartel y si se sugiere el llamado general. Riesgo vital nunca se
 * limita. Se guarda todo junto, con su versión.
 */
@Component({
  selector: 'app-contingency-settings-section',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-section-label id="contingency-title">Contingencia</app-section-label>
    <p class="text-body text-muted-foreground">
      Los grados que declara la central en un temporal o con incendios forestales. Cambian cuántos carros se sugieren al despachar; nunca bloquean. Riesgo vital no se limita.
    </p>
    @if (settings.error()) {
      <app-notice variant="critical">No pudimos cargar la configuración de la contingencia.</app-notice>
    } @else if ($draft(); as draft) {
      @for (level of draft; track level.level; let index = $index) {
        <fieldset class="border-border rounded-card flex flex-col gap-3 border p-4" [disabled]="!$canManage()">
          <legend class="text-body px-1 font-bold">Grado {{ level.level }}</legend>
          <app-field label="Nombre" [for]="'level-name-' + level.level">
            <input app-input [id]="'level-name-' + level.level" maxlength="40" [value]="level.name" (input)="patch(index, { name: $any($event.target).value })" />
          </app-field>
          <div class="grid gap-3 sm:grid-cols-3">
            @for (priority of priorities; track priority.value) {
              <app-field [label]="'Carros en prioridad ' + priority.label" [for]="'level-' + level.level + '-' + priority.value" hint="Vacío: sin límite.">
                <input app-input mono type="number" inputmode="numeric" min="1" max="9" [id]="'level-' + level.level + '-' + priority.value" [value]="level.reducedDispatch[priority.value] ?? ''" (change)="setLimit(index, priority.value, $any($event.target).value)" />
              </app-field>
            }
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <app-field label="Reserva por cuartel" [for]="'level-reserve-' + level.level">
              <select app-select [id]="'level-reserve-' + level.level" [value]="level.stationReserve" (change)="patch(index, { stationReserve: +$any($event.target).value })">
                <option [value]="0">No dejar carros</option>
                <option [value]="1">Dejar 1 carro en cada cuartel</option>
              </select>
            </app-field>
            <app-checkbox class="self-end" [checked]="level.suggestGeneralCall" (checkedChange)="patch(index, { suggestGeneralCall: $event })">Sugerir el llamado general</app-checkbox>
          </div>
        </fieldset>
      }
      @if ($canManage()) {
        <button app-button type="button" class="self-start" [loading]="$saving()" (click)="save()">Guardar contingencia</button>
      }
    }
  `,
})
export class ContingencySettingsSectionComponent {
  readonly #api = inject(ContingencyApi);
  readonly #toast = inject(ToastService);
  readonly $canManage = input(false, { alias: 'canManage' });

  protected readonly priorities = [
    { value: 'HIGH' as const, label: 'alta' },
    { value: 'MEDIUM' as const, label: 'media' },
    { value: 'LOW' as const, label: 'baja' },
  ];
  protected readonly settings = rxResource({ stream: () => this.#api.state(false) });
  protected readonly $saving = signal(false);
  readonly #edited = signal<LevelDraft[] | null>(null);
  protected readonly $draft = () => this.#edited() ?? toDraft(this.settings.value()?.settings.levels ?? null);

  protected patch(index: number, change: Partial<LevelDraft>) {
    const draft = this.$draft();
    if (!draft) return;
    this.#edited.set(draft.map((level, i) => (i === index ? { ...level, ...change } : level)));
  }

  protected setLimit(index: number, priority: Priority, value: string) {
    const draft = this.$draft();
    if (!draft) return;
    const limit = value.trim() === '' ? null : Math.max(1, Math.min(9, Math.round(Number(value))));
    this.patch(index, { reducedDispatch: { ...draft[index]!.reducedDispatch, [priority]: Number.isFinite(limit) ? limit : null } });
  }

  protected save() {
    const draft = this.$draft();
    const version = this.settings.value()?.settings.version;
    if (!draft || version === undefined || this.$saving()) return;
    if (draft.some((level) => !level.name.trim())) return this.#toast.show('Cada grado necesita un nombre.', 'warning');
    this.$saving.set(true);
    this.#api
      .saveSettings({ version, levels: draft.map((level) => ({ ...level, name: level.name.trim(), reducedDispatch: { LIFE_THREAT: null, ...level.reducedDispatch } })) })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.#edited.set(null);
          this.settings.reload();
          this.#toast.show('Guardado. Rige desde la próxima vez que se declare o cambie de grado.', 'success');
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.#toast.show(contingencyErrorText(code, status), 'error');
          if (code === 'STALE_CONTINGENCY_SETTINGS') {
            this.#edited.set(null);
            this.settings.reload();
          }
        },
      });
  }
}

function toDraft(levels: readonly ContingencyLevel[] | null): LevelDraft[] | null {
  return levels ? levels.map((level) => ({ level: level.level, name: level.name, reducedDispatch: { ...level.reducedDispatch }, stationReserve: level.stationReserve, suggestGeneralCall: level.suggestGeneralCall })) : null;
}
