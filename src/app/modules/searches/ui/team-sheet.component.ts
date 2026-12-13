import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { SearchBoard, SearchesApi, searchErrorText, SearchTeam, SearchTeamStatus, SearchTeamType, TEAM_STATUSES, TEAM_STATUS_LABELS, TEAM_TYPES, TEAM_TYPE_LABELS } from 'src/app/shared/searches';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, RadioComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';

/**
 * Crear o editar un equipo de la búsqueda (contrato 24): nombre, tipo, estado, sector, jefe e integrantes, de entre
 * quienes están en terreno. Sumar a alguien que está en otro equipo lo saca de ese. Abierta con `open`; `team` null crea.
 */
@Component({
  selector: 'app-team-sheet',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, RadioComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet
      [open]="$open()"
      [title]="$team() ? 'Equipo ' + $team()!.name : 'Nuevo equipo'"
      [description]="$external() ? 'Equipo de ' + $team()!.tenant!.name + ': su cuerpo arma el equipo; aquí se asigna el sector y le llega a su jefe.' : 'Con quienes están en terreno.'"
      (dismiss)="$dismiss.emit()">
      @if ($external()) {
        <app-field label="Sector" for="team-sector-external">
          <select app-select id="team-sector-external" (change)="$sectorId.set(value($event) || null)">
            <option value="" [selected]="!$sectorId()">Sin sector</option>
            @for (sector of $board().sectors; track sector.id) {
              <option [value]="sector.id" [selected]="$sectorId() === sector.id">{{ sector.code }}{{ sector.name ? ' · ' + sector.name : '' }}</option>
            }
          </select>
        </app-field>
      } @else {
      <div class="grid gap-4 md:grid-cols-2">
        <app-field label="Nombre" for="team-name" hint="Por ejemplo: E-1 o K9-1.">
          <input app-input mono id="team-name" maxlength="40" autocomplete="off" [value]="$name()" (input)="$name.set(value($event))" />
        </app-field>
        <app-field label="Tipo" for="team-type">
          <select app-select id="team-type" (change)="$type.set($any(value($event)))">
            @for (type of types; track type) {
              <option [value]="type" [selected]="$type() === type">{{ typeLabels[type] }}</option>
            }
          </select>
        </app-field>
        <app-field label="Sector" for="team-sector">
          <select app-select id="team-sector" (change)="$sectorId.set(value($event) || null)">
            <option value="" [selected]="!$sectorId()">Sin sector</option>
            @for (sector of $board().sectors; track sector.id) {
              <option [value]="sector.id" [selected]="$sectorId() === sector.id">{{ sector.code }}{{ sector.name ? ' · ' + sector.name : '' }}</option>
            }
          </select>
        </app-field>
        <app-field label="Estado" for="team-status">
          <select app-select id="team-status" (change)="$status.set($any(value($event)))">
            @for (status of statuses; track status) {
              <option [value]="status" [selected]="$status() === status">{{ statusLabels[status] }}</option>
            }
          </select>
        </app-field>
      </div>

      <section class="flex flex-col gap-1" aria-labelledby="team-members">
        <app-section-label id="team-members">Integrantes · {{ $members().length }}</app-section-label>
        @for (person of $inField(); track person.id) {
          <div class="border-border flex flex-wrap items-center gap-x-3 border-b py-1">
            <app-checkbox class="grow" [checked]="$members().includes(person.id)" (checkedChange)="toggle(person.id, $event)">
              {{ person.name ?? 'Invitado' }}
              <span class="text-muted-foreground">· {{ otherTeam(person.teamId) }}</span>
            </app-checkbox>
            @if ($members().includes(person.id)) {
              <label class="text-body min-h-touch flex items-center gap-2">
                <input app-radio type="radio" name="team-leader" [checked]="$leaderId() === person.id" (change)="$leaderId.set(person.id)" />
                Jefe
              </label>
            }
          </div>
        } @empty {
          <p class="text-body text-muted-foreground">Nadie en terreno. Primero registra la entrada de las personas.</p>
        }
      </section>
      }

      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TeamSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $team = input<SearchTeam | null>(null, { alias: 'team' });
  /** Equipo nuevo con el sector ya elegido (contrato 64: «Aceptar y asignar equipo»). */
  readonly $presetSectorId = input<string | null>(null, { alias: 'sectorId' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly types = TEAM_TYPES;
  protected readonly typeLabels = TEAM_TYPE_LABELS;
  protected readonly statuses = TEAM_STATUSES;
  protected readonly statusLabels = TEAM_STATUS_LABELS;

  protected readonly $name = signal('');
  protected readonly $type = signal<SearchTeamType>('FOOT');
  protected readonly $status = signal<SearchTeamStatus>('ACTIVE');
  protected readonly $sectorId = signal<string | null>(null);
  protected readonly $members = signal<readonly string[]>([]);
  protected readonly $leaderId = signal<string | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** Contrato 62: equipo de otro cuerpo, solo su sector. */
  protected readonly $external = computed(() => !!this.$team()?.managedByTenant);
  protected readonly $inField = computed(() => this.$board().personnel.people.filter((person) => !person.checkedOutAt));

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const team = this.$team();
      untracked(() => {
        const count = this.$board().teams.length + 1;
        this.$name.set(team?.name ?? `E-${count}`);
        this.$type.set(team?.type ?? 'FOOT');
        this.$status.set(team?.status ?? 'ACTIVE');
        this.$sectorId.set(team?.sectorId ?? this.$presetSectorId());
        this.$members.set(team?.memberPersonIds ?? []);
        this.$leaderId.set(team?.leaderPersonId ?? null);
        this.$problem.set(null);
      });
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected otherTeam(teamId: string | null): string {
    if (!teamId) return 'sin equipo';
    if (teamId === this.$team()?.id) return 'en este equipo';
    const team = this.$board().teams.find((item) => item.id === teamId);
    return team ? `en ${team.name}` : 'sin equipo';
  }

  protected toggle(personId: string, checked: boolean) {
    this.$members.update((list) => (checked ? [...list, personId] : list.filter((id) => id !== personId)));
    if (!checked && this.$leaderId() === personId) this.$leaderId.set(null);
  }

  protected save() {
    const name = this.$name().trim();
    if (!name) return this.$problem.set('Ponle un nombre al equipo.');
    const team = this.$team();
    this.$saving.set(true);
    this.#api
      .saveTeam(this.$incidentId(), team?.id ?? crypto.randomUUID(), {
        name,
        type: this.$type(),
        status: this.$status(),
        sectorId: this.$sectorId(),
        memberPersonIds: [...this.$members()],
        leaderPersonId: this.$leaderId(),
        ...(team ? { version: team.version } : {}),
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show(team?.managedByTenant ? `Sector asignado a ${name}: le llega a su jefe.` : team ? `Equipo ${name} actualizado.` : `Equipo ${name} creado.`);
          this.$saved.emit();
        },
        error: (error) => {
          const { code, details } = readApiError(error);
          this.$problem.set(searchErrorText(code, details));
          if (code === 'STALE_SEARCH_TEAM') this.$saved.emit();
        },
      });
  }
}
