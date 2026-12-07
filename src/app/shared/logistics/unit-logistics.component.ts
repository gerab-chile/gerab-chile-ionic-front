import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent, ToastService } from 'src/ui';
import {
  FUEL_SOURCES,
  FUEL_TYPES,
  FuelSource,
  FuelType,
  hoursText,
  litersText,
  LogisticsRequestKind,
  LogisticsSender,
  NEXT_STEP,
  REQUEST_KIND_LABELS,
  REQUEST_KINDS,
  REQUEST_STATUS,
  TANKER_STATES,
  UnitLogistics,
} from './logistics';

interface RequestDraft { kind: LogisticsRequestKind; quantity: string; note: string }
interface FuelDraft { liters: string; fuelType: FuelType; source: FuelSource; cost: string; odometer: string }

/**
 * La logística de un carro en su tablet (contrato 54): si es cisterna, el botón grande de su vuelta («En el punto de
 * carga», «Cargado», «Entregando», «Descargado»); «Pedir a logística» para su carro; «Cargué combustible» (también en
 * reposo, sin emergencia) y cuándo comió y bebió su tripulación. Todo sale por la cola de la tablet.
 */
@Component({
  selector: 'app-unit-logistics',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let unit = $unit();
    <app-section-label id="unit-logistics">Logística</app-section-label>
    @if (unit?.tanker; as tanker) {
      @let state = states[tanker.state];
      @let next = nextOf(tanker.state);
      <div class="bg-background rounded-tile flex flex-col gap-3 p-3" aria-labelledby="unit-logistics">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-body-lg grow font-bold">Cisterna{{ tanker.capacityLiters ? ' · ' + liters(tanker.capacityLiters) + ' L' : '' }}</span>
          <app-chip [variant]="state.tone"><app-icon [name]="state.icon" [size]="14" />{{ state.label }}{{ tanker.since ? ' · ' + clock(tanker.since) : '' }}</app-chip>
        </div>
        <p class="text-body text-muted-foreground">{{ tanker.cycles }} {{ tanker.cycles === 1 ? 'vuelta' : 'vueltas' }}{{ tanker.avgCycleMinutes ? ' · ' + hours(tanker.avgCycleMinutes) + ' por vuelta' : '' }}</p>
        @if (next.step === 'AT_POINT') {
          @if (unit!.points.length) {
            <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Punto de carga">
              @for (point of unit!.points; track point.id) {
                <button app-choice-chip [selected]="$pointId() === point.id" (click)="$pointId.set(point.id)">{{ point.name }}{{ point.queue.length ? ' · cola ' + point.queue.length : '' }}</button>
              }
            </div>
          } @else {
            <p class="text-body text-accent">El mando todavía no activa un punto de carga.</p>
          }
        }
        @if ((next.step === 'DELIVERING' || next.step === 'EMPTY') && unit!.sectors.length) {
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Sector que abastece">
            @for (sector of unit!.sectors; track sector.id) {
              <button app-choice-chip [selected]="$sectorId() === sector.id" (click)="$sectorId.set($sectorId() === sector.id ? null : sector.id)">{{ sector.code ? 'Sector ' + sector.code : sector.name }}</button>
            }
          </div>
        }
        <button app-button type="button" size="xl" full [disabled]="next.step === 'AT_POINT' && !$pointForStep()" (click)="markStep()">
          <app-icon [name]="next.icon" [size]="24" />
          {{ next.label }}
        </button>
      </div>
    }

    @if (unit) {
      <p class="text-body">
        <app-icon name="utensils" [size]="16" /> {{ unit.lastFoodAt ? 'Comieron a las ' + clock(unit.lastFoodAt) : 'Sin comida registrada' }} ·
        <app-icon name="cup-soda" [size]="16" /> {{ unit.lastHydrationAt ? 'bebieron a las ' + clock(unit.lastHydrationAt) : 'sin hidratación registrada' }}
      </p>
      @for (request of $openRequests(); track request.id) {
        @let status = statuses[request.status];
        <p class="text-body flex flex-wrap items-center gap-2">
          <span class="grow">Pedido: {{ kindLabel(request.kind) }}{{ request.quantity ? ' · ' + request.quantity : '' }} · {{ clock(request.requestedAt) }}</span>
          <app-chip [variant]="status.tone"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
        </p>
      }
    }

    <div class="flex flex-wrap gap-2">
      @if (unit) {
        <button app-button type="button" variant="tonal" size="lg" (click)="openRequest()"><app-icon name="plus" [size]="20" />Pedir a logística</button>
      }
      <button app-button type="button" variant="tonal" size="lg" (click)="openFuel()"><app-icon name="fuel" [size]="20" />Cargué combustible</button>
    </div>

    <app-form-sheet [open]="!!$request()" title="Pedir a logística" (dismiss)="$request.set(null)">
      @if ($request(); as draft) {
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Qué">
          @for (item of kinds; track item.kind) {
            <button app-choice-chip [selected]="draft.kind === item.kind" (click)="$request.set({ ...draft, kind: item.kind })"><app-icon [name]="item.icon" [size]="16" />{{ item.label }}</button>
          }
        </div>
        <app-field label="Cuánto (opcional)" for="unit-lg-qty" hint="Personas, raciones o litros">
          <input app-input mono id="unit-lg-qty" type="number" inputmode="numeric" min="1" enterkeyhint="next" [value]="draft.quantity" (input)="$request.set({ ...draft, quantity: $any($event.target).value })" />
        </app-field>
        <app-field label="Nota (opcional)" for="unit-lg-note">
          <input app-input id="unit-lg-note" maxlength="200" enterkeyhint="done" [value]="draft.note" (input)="$request.set({ ...draft, note: $any($event.target).value })" (keydown.enter)="sendRequest()" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$request.set(null)">Cancelar</button>
        <button app-button type="button" (click)="sendRequest()"><app-icon name="check" [size]="20" />Pedir</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$fuel()" title="Cargué combustible" description="Queda en la hoja de vida del carro." (dismiss)="$fuel.set(null)">
      @if ($fuel(); as draft) {
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Litros" for="unit-fuel-liters">
            <input app-input mono id="unit-fuel-liters" type="number" inputmode="decimal" min="1" enterkeyhint="next" [value]="draft.liters" (input)="$fuel.set({ ...draft, liters: $any($event.target).value })" />
          </app-field>
          <app-field label="Kilometraje (opcional)" for="unit-fuel-km">
            <input app-input mono id="unit-fuel-km" type="number" inputmode="numeric" min="0" enterkeyhint="next" [value]="draft.odometer" (input)="$fuel.set({ ...draft, odometer: $any($event.target).value })" />
          </app-field>
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo">
          @for (item of fuelTypes; track item.type) {
            <button app-choice-chip [selected]="draft.fuelType === item.type" (click)="$fuel.set({ ...draft, fuelType: item.type })">{{ item.label }}</button>
          }
        </div>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="De quién">
          @for (item of fuelSources; track item.source) {
            <button app-choice-chip [selected]="draft.source === item.source" (click)="$fuel.set({ ...draft, source: item.source })">{{ item.label }}</button>
          }
        </div>
        @if (draft.source === 'FIRE_DEPARTMENT') {
          <app-field label="Costo (opcional)" for="unit-fuel-cost" hint="Queda como gasto por registrar para el tesorero.">
            <input app-input mono id="unit-fuel-cost" type="number" inputmode="numeric" min="0" enterkeyhint="done" [value]="draft.cost" (input)="$fuel.set({ ...draft, cost: $any($event.target).value })" (keydown.enter)="sendFuel()" />
          </app-field>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$fuel.set(null)">Cancelar</button>
        <button app-button type="button" [disabled]="!(+($fuel()?.liters ?? 0) > 0)" (click)="sendFuel()"><app-icon name="check" [size]="20" />Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitLogisticsComponent {
  readonly #toast = inject(ToastService);
  readonly $unit = input<UnitLogistics | null>(null, { alias: 'unit' });
  readonly $vehicleId = input.required<string>({ alias: 'vehicleId' });
  readonly $send = input.required<LogisticsSender>({ alias: 'send' });

  protected readonly states = TANKER_STATES;
  protected readonly statuses = REQUEST_STATUS;
  protected readonly kinds = REQUEST_KINDS;
  protected readonly fuelTypes = FUEL_TYPES;
  protected readonly fuelSources = FUEL_SOURCES;
  protected readonly clock = clockTime;
  protected readonly hours = hoursText;
  protected readonly liters = litersText;
  protected readonly nextOf = (state: keyof typeof NEXT_STEP) => NEXT_STEP[state];
  protected readonly kindLabel = (kind: LogisticsRequestKind) => REQUEST_KIND_LABELS[kind].toLowerCase();

  protected readonly $pointId = signal<string | null>(null);
  protected readonly $sectorId = signal<string | null>(null);
  protected readonly $request = signal<RequestDraft | null>(null);
  protected readonly $fuel = signal<FuelDraft | null>(null);
  protected readonly $openRequests = computed(() => (this.$unit()?.requests ?? []).filter((request) => request.status !== 'DELIVERED' && request.status !== 'CANCELLED'));
  /** El punto elegido, o el único activo. */
  protected readonly $pointForStep = computed(() => {
    const points = this.$unit()?.points ?? [];
    return this.$pointId() && points.some((point) => point.id === this.$pointId()) ? this.$pointId() : points.length === 1 ? points[0]!.id : null;
  });

  async #fire(event: Parameters<LogisticsSender>[0], done: string): Promise<boolean> {
    const id = await this.$send()(event);
    if (!id) {
      this.#toast.show('No se pudo guardar. Intenta de nuevo.', 'error');
      return false;
    }
    this.#toast.show(done, 'success');
    return true;
  }

  protected async markStep() {
    const tanker = this.$unit()?.tanker;
    if (!tanker) return;
    const next = NEXT_STEP[tanker.state];
    const sectorId = next.step === 'DELIVERING' || next.step === 'EMPTY' ? this.$sectorId() : null;
    const ok = await this.#fire(
      { type: 'TANKER_CYCLE_MARKED', logistics: { dispatchId: tanker.dispatchId, step: next.step, pointId: next.step === 'AT_POINT' ? this.$pointForStep() : null, sectorId } },
      `${next.label}.`,
    );
    if (ok && next.step === 'EMPTY') this.$sectorId.set(null);
  }

  protected openRequest() {
    this.$request.set({ kind: 'HYDRATION', quantity: '', note: '' });
  }

  protected async sendRequest() {
    const draft = this.$request();
    if (!draft) return;
    const ok = await this.#fire(
      { type: 'LOGISTICS_REQUESTED', logistics: { kind: draft.kind, quantity: +draft.quantity > 0 ? +draft.quantity : null, note: draft.note.trim() || null, target: {} } },
      'Pedido enviado a logística.',
    );
    if (ok) this.$request.set(null);
  }

  protected openFuel() {
    this.$fuel.set({ liters: '', fuelType: 'DIESEL', source: 'FIRE_DEPARTMENT', cost: '', odometer: '' });
  }

  protected async sendFuel() {
    const draft = this.$fuel();
    if (!draft || !(+draft.liters > 0)) return;
    const ok = await this.#fire(
      {
        type: 'FUEL_LOADED',
        logistics: {
          target: { vehicleId: this.$vehicleId() },
          liters: +draft.liters,
          fuelType: draft.fuelType,
          source: draft.source,
          cost: draft.source === 'FIRE_DEPARTMENT' && +draft.cost > 0 ? +draft.cost : null,
          odometerKm: +draft.odometer > 0 ? +draft.odometer : null,
        },
      },
      'Carga registrada en la hoja de vida del carro.',
    );
    if (ok) this.$fuel.set(null);
  }
}
