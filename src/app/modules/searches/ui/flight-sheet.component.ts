import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { AERIAL_LIMITS, aerialErrorText, airspaceText, DRONE_CAMERA_LABELS, DRONE_CAMERAS, DroneCamera, pastFromClock, SearchAirspace, SearchesApi, SearchFlight, SearchSector } from 'src/app/shared/searches';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent } from 'src/ui';

/** Un equipo dron que puede despegar, con lo de su dron para partir con eso elegido. */
export type FlightTeamOption = Readonly<{ id: string; name: string; sectorId: string | null; camera: DroneCamera; altitude: number | null; notice: string }>;

/**
 * «Despegar» (contrato 65): el sector (o reconocimiento general), la altura y la cámara. También un vuelo que ya
 * terminó, para cargarlo después con su registro («Ya aterrizó»). Con los vuelos detenidos se avisa y se pide
 * confirmar («Despegar igual»). El aviso de línea de vista y la DGAC va siempre a la vista.
 */
@Component({
  selector: 'app-flight-sheet',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" [title]="$landed() ? 'Cargar un vuelo terminado' : 'Despegar'" description="Queda en la bitácora con la hora." (dismiss)="$dismiss.emit()">
      @if ($airspace()?.held) {
        <app-notice variant="critical" icon="octagon-alert">{{ airspaceText($airspace()!) }}. Despega solo si el puesto lo autoriza.</app-notice>
      }
      <div class="grid grid-cols-2 gap-4">
        <app-field label="Altura (m)" for="flight-altitude" [hint]="'De ' + limits.minAltitude + ' a ' + limits.maxAltitude + ' m sobre el suelo.'">
          <input app-input mono id="flight-altitude" type="number" inputmode="numeric" [min]="limits.minAltitude" [max]="limits.maxAltitude" enterkeyhint="go" [value]="$altitude()" (input)="$altitude.set($any($event.target).value)" />
        </app-field>
        <app-field label="Baterías (opcional)" for="flight-batteries">
          <input app-input mono id="flight-batteries" type="number" inputmode="numeric" min="0" max="20" enterkeyhint="go" [value]="$batteries()" (input)="$batteries.set($any($event.target).value)" />
        </app-field>
      </div>
      @if ($teams().length > 1) {
        <app-field label="Equipo" for="flight-team">
          <select app-select id="flight-team" (change)="chooseTeam($any($event.target).value)">
            @for (team of $teams(); track team.id) {
              <option [value]="team.id" [selected]="$teamId() === team.id">{{ team.name }}</option>
            }
          </select>
        </app-field>
      }
      <app-field label="Sector" for="flight-sector">
        <select app-select id="flight-sector" (change)="$sectorId.set($any($event.target).value)">
          <option value="" [selected]="!$sectorId()">Reconocimiento general (sin sector)</option>
          @for (sector of $sectors(); track sector.id) {
            <option [value]="sector.id" [selected]="$sectorId() === sector.id">{{ sector.code }}{{ sector.name ? ' · ' + sector.name : '' }}</option>
          }
        </select>
      </app-field>
      <div class="flex flex-col gap-1.5">
        <span class="text-body font-bold">Cámara</span>
        <app-segmented label="Cámara" [options]="cameras" [value]="$camera()" (valueChange)="$camera.set($event)" />
      </div>
      <app-checkbox [checked]="$landed()" (checkedChange)="$landed.set($event)">Ya aterrizó (cargar un vuelo terminado)</app-checkbox>
      @if ($landed()) {
        <div class="grid grid-cols-2 gap-4">
          <app-field label="Despegó a las" for="flight-takeoff">
            <input app-input mono id="flight-takeoff" type="time" [value]="$takeoffClock()" (input)="$takeoffClock.set($any($event.target).value)" />
          </app-field>
          <app-field label="Aterrizó a las" for="flight-landed">
            <input app-input mono id="flight-landed" type="time" [value]="$landedClock()" (input)="$landedClock.set($any($event.target).value)" />
          </app-field>
        </div>
      }
      <app-field label="Nota (opcional)" for="flight-note">
        <input app-input id="flight-note" maxlength="300" enterkeyhint="go" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      @if ($notice(); as notice) {
        <p class="text-caption text-muted-foreground">{{ notice }}</p>
      }
      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [variant]="$airspace()?.held ? 'alarm' : 'primary'" [loading]="$saving()" [disabled]="!$ready()" (click)="save()">
          {{ $landed() ? 'Guardar vuelo' : $airspace()?.held ? 'Despegar igual' : 'Despegar' }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class FlightSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $teams = input<readonly FlightTeamOption[]>([], { alias: 'teams' });
  readonly $sectors = input<readonly SearchSector[]>([], { alias: 'sectors' });
  readonly $presetTeamId = input<string | null>(null, { alias: 'teamId' });
  /** «Detener vuelos» vigente: el despegue pide confirmación. */
  readonly $heldInput = input<SearchAirspace | null>(null, { alias: 'airspace' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<SearchFlight>({ alias: 'saved' });

  protected readonly limits = AERIAL_LIMITS;
  protected readonly airspaceText = airspaceText;
  protected readonly cameras: SegmentedOption<DroneCamera>[] = DRONE_CAMERAS.map((value) => ({ value, label: DRONE_CAMERA_LABELS[value] }));
  protected readonly $teamId = signal('');
  protected readonly $sectorId = signal('');
  protected readonly $altitude = signal('60');
  protected readonly $batteries = signal('');
  protected readonly $camera = signal<DroneCamera>('RGB');
  protected readonly $landed = signal(false);
  protected readonly $takeoffClock = signal('');
  protected readonly $landedClock = signal('');
  protected readonly $note = signal('');
  protected readonly $saving = signal(false);
  protected readonly $problem = signal<string | null>(null);
  /** El 409 AIRSPACE_HELD de un despegue también la enciende (llegó antes que el aviso en vivo). */
  readonly #heldByServer = signal<SearchAirspace | null>(null);
  protected readonly $airspace = computed(() => (this.$heldInput()?.held ? this.$heldInput() : this.#heldByServer()));
  protected readonly $notice = computed(() => this.$teams().find((team) => team.id === this.$teamId())?.notice ?? null);
  #id = crypto.randomUUID();
  protected readonly $ready = computed(() => {
    const altitude = Number(this.$altitude());
    const okAltitude = Number.isFinite(altitude) && altitude >= AERIAL_LIMITS.minAltitude && altitude <= AERIAL_LIMITS.maxAltitude;
    return !!this.$teamId() && okAltitude && (!this.$landed() || (!!this.$takeoffClock() && !!this.$landedClock()));
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const preset = this.$presetTeamId();
      untracked(() => {
        this.#id = crypto.randomUUID();
        this.#heldByServer.set(null);
        this.chooseTeam(preset ?? this.$teams()[0]?.id ?? '');
        this.$batteries.set('');
        this.$landed.set(false);
        this.$takeoffClock.set('');
        this.$landedClock.set('');
        this.$note.set('');
        this.$problem.set(null);
      });
    });
  }

  protected chooseTeam(id: string) {
    const team = this.$teams().find((item) => item.id === id);
    this.$teamId.set(id);
    this.$sectorId.set(team?.sectorId ?? '');
    this.$camera.set(team?.camera ?? 'RGB');
    this.$altitude.set(String(team?.altitude ?? 60));
  }

  protected save() {
    if (!this.$ready() || this.$saving()) return;
    const landed = this.$landed();
    const takeoffAt = landed ? pastFromClock(this.$takeoffClock()) : new Date().toISOString();
    const landedAt = landed ? pastFromClock(this.$landedClock()) : null;
    if (!takeoffAt || (landed && !landedAt)) return this.$problem.set('Revisa las horas.');
    const batteries = this.$batteries() ? Number(this.$batteries()) : null;
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api
      .takeOff(this.$incidentId(), {
        id: this.#id,
        teamId: this.$teamId(),
        sectorId: this.$sectorId() || null,
        takeoffAt,
        landedAt,
        altitudeMeters: Number(this.$altitude()),
        camera: this.$camera(),
        batteries,
        note: this.$note().trim() || null,
        confirmHold: !!this.$airspace()?.held,
      })
      .subscribe({
        next: (flight) => {
          this.$saving.set(false);
          this.$saved.emit(flight);
        },
        error: (error) => {
          this.$saving.set(false);
          const { code, details, status } = readApiError(error);
          if (code === 'AIRSPACE_HELD') this.#heldByServer.set({ held: true, since: (details['since'] as string) ?? null, reason: (details['reason'] as string) ?? null, by: null });
          this.$problem.set(status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : aerialErrorText(code, details));
        },
      });
  }
}
