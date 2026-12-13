import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  areaLabel,
  clock,
  SearchBoard,
  SearchesApi,
  searchErrorText,
  SearchSector,
  SearchSectorStatus,
  SECTOR_STATUSES,
  SECTOR_STATUS_LABELS,
  toPolygon,
} from 'src/app/shared/searches';
import { ButtonComponent, ConfirmService, FieldComponent, FormSheetComponent, InputComponent, MapPoint, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';

/**
 * Un sector de la búsqueda (contrato 24). Nuevo: el polígono recién dibujado (`points`), con su código y nombre. Uno que
 * existe: su estado (con nota), quién lo trabaja, y para quien dirige, renombrarlo o quitarlo.
 */
@Component({
  selector: 'app-sector-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" [title]="$sector() ? 'Sector ' + $sector()!.code : 'Nuevo sector'" [description]="$description()" (dismiss)="$dismiss.emit()">
      @if ($external(); as sector) {
        <!-- Contrato 62: un sector de la búsqueda que apoyamos; lo administra el otro cuerpo. -->
        <app-notice variant="info" icon="handshake">Lo administra el puesto de mando de {{ $board().support?.fromTenant?.name ?? 'el otro cuerpo' }}. Aquí solo se ve.</app-notice>
        <p class="text-body"><b>Estado:</b> {{ statusLabels[sector.status] }}</p>
        @if (sector.externalCoverage; as coverage) {
          <p class="text-body"><b>Recorrido:</b> {{ coverage.pct }} % · {{ coverage.recentPct }} % en las últimas 6 horas{{ coverage.lastPassAt ? ' · última pasada ' + clock(coverage.lastPassAt) : '' }}</p>
        }
      } @else if ($sector(); as sector) {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body mb-2 font-bold">Estado</legend>
          @for (status of statuses; track status) {
            <button app-button type="button" size="lg" class="justify-start!" [variant]="$status() === status ? 'primary' : 'tonal'" [attr.aria-pressed]="$status() === status" (click)="$status.set(status)">
              {{ statusLabels[status] }}
            </button>
          }
        </fieldset>
        <app-field label="Nota (opcional)" for="sector-note" hint="Por ejemplo: pastizal alto, revisar de día.">
          <input app-input id="sector-note" maxlength="300" [value]="$note()" (input)="$note.set(value($event))" />
        </app-field>
      }
      @if ($canCommand() && !$external()) {
        <section class="flex flex-col gap-3" aria-labelledby="sector-data">
          @if ($sector()) {
            <app-section-label id="sector-data">Datos del sector</app-section-label>
          }
          <div class="grid gap-4 md:grid-cols-3">
            <app-field label="Código" for="sector-code" hint="A1, B, Estero.">
              <input app-input mono id="sector-code" class="uppercase" maxlength="10" autocomplete="off" [value]="$code()" (input)="$code.set(value($event).toUpperCase())" />
            </app-field>
            <app-field class="md:col-span-2" label="Nombre (opcional)" for="sector-name">
              <input app-input id="sector-name" maxlength="80" [value]="$name()" (input)="$name.set(value($event))" />
            </app-field>
          </div>
        </section>
      }
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        @if ($external()) {
          <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cerrar</button>
        } @else {
        @if ($sector() && $canCommand()) {
          <button app-button type="button" variant="text" class="mr-auto" [disabled]="$saving()" (click)="remove()">Quitar sector</button>
        }
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Guardar</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class SectorSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $sector = input<SearchSector | null>(null, { alias: 'sector' });
  /** Contrato 62: el sector es del cuerpo que pidió apoyo (solo lectura). */
  protected readonly $external = computed(() => {
    const sector = this.$sector();
    return sector?.managedByTenant ? sector : null;
  });
  /** El polígono dibujado, para un sector nuevo. */
  readonly $points = input<readonly MapPoint[]>([], { alias: 'points' });
  readonly $canCommand = input(false, { alias: 'canCommand' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly statuses = SECTOR_STATUSES;
  protected readonly statusLabels = SECTOR_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly $code = signal('');
  protected readonly $name = signal('');
  protected readonly $status = signal<SearchSectorStatus>('UNASSIGNED');
  protected readonly $note = signal('');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);

  protected readonly $description = computed(() => {
    const sector = this.$sector();
    if (!sector) return `${this.$points().length} puntos. El estado parte en «Sin asignar».`;
    const teams = this.$board().teams.filter((team) => team.sectorId === sector.id).map((team) => team.name);
    const changed = sector.statusChangedAt ? ` · cambió ${clock(sector.statusChangedAt)}${sector.statusChangedBy ? ` (${sector.statusChangedBy})` : ''}` : '';
    return `${sector.name ? sector.name + ' · ' : ''}${areaLabel(sector.areaSquareMeters)} · ${teams.length ? 'Equipos: ' + teams.join(', ') : 'Sin equipo'}${changed}`;
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const sector = this.$sector();
      untracked(() => {
        this.$code.set(sector?.code ?? this.#nextCode());
        this.$name.set(sector?.name ?? '');
        this.$status.set(sector?.status ?? 'UNASSIGNED');
        this.$note.set('');
        this.$problem.set(null);
      });
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected save() {
    const sector = this.$sector();
    const incidentId = this.$incidentId();
    const code = this.$code().trim();
    if (this.$canCommand() && !code) return this.$problem.set('Ponle un código al sector.');
    const fail = (error: unknown) => {
      const { code: apiCode, details } = readApiError(error);
      this.$problem.set(searchErrorText(apiCode, details));
      if (apiCode === 'STALE_SEARCH_SECTOR') this.$saved.emit();
    };
    this.$saving.set(true);
    if (!sector) {
      this.#api
        .saveSector(incidentId, crypto.randomUUID(), { code, name: this.$name().trim() || null, polygon: toPolygon(this.$points()) })
        .pipe(finalize(() => this.$saving.set(false)))
        .subscribe({ next: () => this.#done(`Sector ${code} creado.`), error: fail });
      return;
    }
    const renamed = this.$canCommand() && (code !== sector.code || (this.$name().trim() || null) !== sector.name);
    const statusChanged = this.$status() !== sector.status || !!this.$note().trim();
    if (!renamed && !statusChanged) {
      this.$saving.set(false);
      return this.$dismiss.emit();
    }
    const finish = () => {
      if (!statusChanged) return this.#done(`Sector ${code} actualizado.`);
      this.#api
        .sectorStatus(incidentId, sector.id, { id: crypto.randomUUID(), status: this.$status(), note: this.$note().trim() || null, occurredAt: new Date().toISOString() })
        .pipe(finalize(() => this.$saving.set(false)))
        .subscribe({
          next: (result) =>
            this.#done(result.applied ? `Sector ${code}: ${SECTOR_STATUS_LABELS[this.$status()].toLowerCase()}.` : `Hay un cambio más nuevo en el sector ${code}: quedó el último.`),
          error: fail,
        });
    };
    if (!renamed) return finish();
    this.#api
      .saveSector(incidentId, sector.id, { code, name: this.$name().trim() || null, polygon: sector.polygon, version: sector.version })
      .subscribe({ next: finish, error: (error) => (this.$saving.set(false), fail(error)) });
  }

  protected async remove() {
    const sector = this.$sector();
    if (!sector) return;
    const accepted = await this.#confirm.ask({
      title: `Quitar el sector ${sector.code}`,
      message: 'Los equipos asignados quedan sin sector. Queda en la bitácora.',
      confirmText: 'Quitar sector',
      destructive: true,
    });
    if (!accepted) return;
    this.$saving.set(true);
    this.#api
      .removeSector(this.$incidentId(), sector.id)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({ next: () => this.#done(`Sector ${sector.code} quitado.`), error: (error) => this.$problem.set(searchErrorText(readApiError(error).code)) });
  }

  #done(message: string) {
    this.$saving.set(false);
    this.#toast.show(message);
    this.$saved.emit();
  }

  /** La primera letra libre: A, B, C… */
  #nextCode(): string {
    const used = new Set(this.$board().sectors.map((sector) => sector.code.toUpperCase()));
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(letter)) return letter;
    return '';
  }
}
