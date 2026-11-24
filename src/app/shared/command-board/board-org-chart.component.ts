import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent } from 'src/ui';
import { BoardEventInput, boardPeople, CommandBoard, GROUP_KIND_LABELS, OrgGroupKind, SCI_POSITIONS, SciPosition } from './command-board';

interface GroupDraft { id: string; kind: OrgGroupKind; name: string; leaderFirefighterId: string; dispatchIds: string[] }

/**
 * Con SCI completo (contrato 34): el organigrama (los cargos SCI, cada uno con una persona de la emergencia; el CI es
 * quien está a cargo), las divisiones y grupos con su jefe y sus carros, y el reporte inicial (situación, acciones,
 * necesidades, riesgos). Sin `editable`, solo se lee. En capacitación con organigrama sugerido se muestra igual, como
 * ayuda.
 */
@Component({
  selector: 'app-board-org-chart',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  template: `
    @let board = $board();
    <section class="flex flex-col gap-2" aria-labelledby="org-title">
      <app-section-label id="org-title">Organigrama</app-section-label>
      @if ($suggested()) {
        <p class="text-body text-muted-foreground">Sugerido: complétalo si ayuda a ordenar la emergencia.</p>
      }
      <dl class="text-body grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
        <dt class="text-muted-foreground">Comandante de incidente</dt>
        <dd class="font-bold">{{ board.commander?.name ?? 'Sin oficial a cargo' }}</dd>
        @for (item of positions; track item.position) {
          <dt class="text-muted-foreground"><label [for]="'org-' + item.position">{{ item.label }}</label></dt>
          <dd>
            @if ($editable()) {
              <select app-select [id]="'org-' + item.position" (change)="setPosition(item.position, $any($event.target).value)">
                <option value="">Sin asignar</option>
                <!-- Quien tiene el cargo puede no ir en un carro (un enlace, por ejemplo). -->
                @if (outsider(item.position); as current) {
                  <option [value]="current.firefighterId" selected>{{ current.name }} · sin carro</option>
                }
                @for (person of $people(); track person.firefighterId) {
                  <option [value]="person.firefighterId" [selected]="holder(item.position) === person.firefighterId">{{ person.name }} · {{ person.vehicleCode }}</option>
                }
              </select>
            } @else {
              {{ holderName(item.position) ?? 'Sin asignar' }}
            }
          </dd>
        }
      </dl>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="groups-title">
      <div class="flex items-center justify-between gap-2">
        <app-section-label id="groups-title">Divisiones y grupos</app-section-label>
        @if ($editable()) {
          <button app-button type="button" variant="text" (click)="editGroup(null)">
            <app-icon name="plus" [size]="18" />
            Agregar
          </button>
        }
      </div>
      @for (group of board.orgChart.groups; track group.id) {
        <button type="button" class="bg-card border-border rounded-tile flex flex-col items-start gap-0.5 border p-3 text-left disabled:cursor-default" [disabled]="!$editable()" (click)="editGroup(group.id)">
          <span class="text-body font-bold">{{ kinds[group.kind] }} · {{ group.name }}</span>
          <span class="text-caption text-muted-foreground">Jefe: {{ group.leaderName ?? 'sin asignar' }} · {{ unitCodes(group.dispatchIds) || 'sin carros' }}</span>
        </button>
      } @empty {
        <p class="text-body text-muted-foreground">Sin divisiones ni grupos.</p>
      }
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="report-title">
      <app-section-label id="report-title">Reporte inicial</app-section-label>
      @if ($editable()) {
        @for (field of reportFields; track field.key) {
          <app-field [label]="field.label" [for]="'report-' + field.key">
            <textarea app-input rows="2" maxlength="500" [id]="'report-' + field.key" [value]="$report()[field.key]" (input)="setReport(field.key, $any($event.target).value)"></textarea>
          </app-field>
        }
        <div class="flex items-center gap-3">
          <button app-button type="button" [disabled]="!$reportDirty()" (click)="saveReport()">Guardar el reporte</button>
          @if (board.initialReport; as report) {
            <span class="text-caption text-muted-foreground">Guardado por {{ report.updatedBy ?? 'el mando' }}</span>
          }
        </div>
      } @else if (board.initialReport; as report) {
        <dl class="text-body flex flex-col gap-1">
          @for (field of reportFields; track field.key) {
            @if (report[field.key]) {
              <dt class="text-muted-foreground">{{ field.label }}</dt>
              <dd>{{ report[field.key] }}</dd>
            }
          }
        </dl>
      } @else {
        <p class="text-body text-muted-foreground">Todavía no hay reporte inicial.</p>
      }
    </section>

    <app-form-sheet [open]="!!$group()" [title]="$group()?.name ? 'Grupo · ' + $group()!.name : 'Nueva división o grupo'" (dismiss)="$group.set(null)">
      @if ($group(); as group) {
        <div class="flex gap-2" role="radiogroup" aria-label="Tipo">
          @for (kind of groupKinds; track kind) {
            <button app-button type="button" [variant]="group.kind === kind ? 'primary' : 'tonal'" [attr.aria-pressed]="group.kind === kind" (click)="patchGroup({ kind })">{{ kinds[kind] }}</button>
          }
        </div>
        <app-field label="Nombre" for="group-name" hint="Por ejemplo: A, Ventilación, Sector norte.">
          <input app-input id="group-name" maxlength="40" [value]="group.name" (input)="patchGroup({ name: $any($event.target).value })" />
        </app-field>
        <app-field label="Jefe" for="group-leader">
          <select app-select id="group-leader" (change)="patchGroup({ leaderFirefighterId: $any($event.target).value })">
            <option value="">Sin asignar</option>
            @for (person of $people(); track person.firefighterId) {
              <option [value]="person.firefighterId" [selected]="group.leaderFirefighterId === person.firefighterId">{{ person.name }} · {{ person.vehicleCode }}</option>
            }
          </select>
        </app-field>
        <fieldset class="flex flex-col">
          <legend class="text-body mb-1 font-bold">Carros</legend>
          @for (unit of board.units; track unit.dispatchId) {
            <app-checkbox [checked]="group.dispatchIds.includes(unit.dispatchId)" (checkedChange)="toggleUnit(unit.dispatchId, $event)"><span class="font-mono">{{ unit.vehicleCode }}</span></app-checkbox>
          }
        </fieldset>
        @if (isSaved(group.id)) {
          <button app-button type="button" variant="text" class="text-destructive self-start" (click)="removeGroup(group.id)">
            <app-icon name="trash-2" [size]="18" />
            Quitar
          </button>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$group.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!$group()?.name?.trim()" (click)="saveGroup()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class BoardOrgChartComponent {
  readonly $board = input.required<CommandBoard>({ alias: 'board' });
  readonly $editable = input(false, { alias: 'editable' });
  /** En capacitación: el organigrama es una sugerencia. */
  readonly $suggested = input(false, { alias: 'suggested' });
  readonly $send = output<BoardEventInput>({ alias: 'send' });

  protected readonly positions = SCI_POSITIONS;
  protected readonly kinds = GROUP_KIND_LABELS;
  protected readonly groupKinds: OrgGroupKind[] = ['DIVISION', 'GROUP'];
  protected readonly reportFields = [
    { key: 'situation', label: 'Situación (qué hay)' },
    { key: 'actions', label: 'Acciones (qué se está haciendo)' },
    { key: 'needs', label: 'Necesidades (qué falta)' },
    { key: 'hazards', label: 'Riesgos' },
  ] as const;

  protected readonly $people = computed(() => boardPeople(this.$board()));
  protected readonly $group = signal<GroupDraft | null>(null);
  protected readonly $report = signal({ situation: '', actions: '', needs: '', hazards: '' });
  readonly #savedReport = computed(() => {
    const report = this.$board().initialReport;
    return { situation: report?.situation ?? '', actions: report?.actions ?? '', needs: report?.needs ?? '', hazards: report?.hazards ?? '' };
  });
  protected readonly $reportDirty = computed(() => JSON.stringify(this.$report()) !== JSON.stringify(this.#savedReport()));

  constructor() {
    // El reporte guardado (de otro equipo o al recargar) entra al formulario si no se está escribiendo.
    let last = '';
    effect(() => {
      const saved = this.#savedReport();
      const key = JSON.stringify(saved);
      if (key === last) return;
      if (!last || !this.$reportDirty()) this.$report.set(saved);
      last = key;
    });
  }

  protected holder(position: SciPosition): string | null {
    return this.$board().orgChart.positions.find((item) => item.position === position)?.firefighterId ?? null;
  }

  protected outsider(position: SciPosition): Readonly<{ firefighterId: string; name: string }> | null {
    const holder = this.$board().orgChart.positions.find((item) => item.position === position);
    if (!holder?.firefighterId || this.$people().some((person) => person.firefighterId === holder.firefighterId)) return null;
    return { firefighterId: holder.firefighterId, name: holder.name ?? 'Sin nombre' };
  }

  protected holderName(position: SciPosition): string | null {
    return this.$board().orgChart.positions.find((item) => item.position === position)?.name ?? null;
  }

  protected setPosition(position: SciPosition, firefighterId: string) {
    this.$send.emit({ type: 'ORG_POSITION_SET', orgPosition: { position, firefighterId: firefighterId || null } });
  }

  protected unitCodes(ids: readonly string[]): string {
    return ids.map((id) => this.$board().units.find((unit) => unit.dispatchId === id)?.vehicleCode).filter(Boolean).join(', ');
  }

  protected isSaved(id: string): boolean {
    return this.$board().orgChart.groups.some((group) => group.id === id);
  }

  protected editGroup(id: string | null) {
    const group = id ? this.$board().orgChart.groups.find((item) => item.id === id) : null;
    this.$group.set(
      group
        ? { id: group.id, kind: group.kind, name: group.name, leaderFirefighterId: group.leaderFirefighterId ?? '', dispatchIds: [...group.dispatchIds] }
        : { id: crypto.randomUUID(), kind: 'GROUP', name: '', leaderFirefighterId: '', dispatchIds: [] },
    );
  }

  protected patchGroup(changes: Partial<GroupDraft>) {
    this.$group.update((group) => group && { ...group, ...changes });
  }

  protected toggleUnit(dispatchId: string, checked: boolean) {
    const group = this.$group();
    if (group) this.patchGroup({ dispatchIds: checked ? [...group.dispatchIds, dispatchId] : group.dispatchIds.filter((id) => id !== dispatchId) });
  }

  protected saveGroup() {
    const group = this.$group();
    if (!group?.name.trim()) return;
    this.$send.emit({ type: 'ORG_GROUP_SAVED', group: { id: group.id, kind: group.kind, name: group.name.trim(), leaderFirefighterId: group.leaderFirefighterId || null, dispatchIds: group.dispatchIds } });
    this.$group.set(null);
  }

  protected removeGroup(groupId: string) {
    this.$send.emit({ type: 'ORG_GROUP_REMOVED', groupId });
    this.$group.set(null);
  }

  protected setReport(key: 'situation' | 'actions' | 'needs' | 'hazards', value: string) {
    this.$report.update((report) => ({ ...report, [key]: value }));
  }

  protected saveReport() {
    const report = this.$report();
    const clean = (value: string) => value.trim() || null;
    this.$send.emit({ type: 'INITIAL_REPORT_SAVED', report: { situation: clean(report.situation), actions: clean(report.actions), needs: clean(report.needs), hazards: clean(report.hazards) } });
  }
}
