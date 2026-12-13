import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { aerialErrorText, credentialText, credentialWarning, DRONE_CAMERA_LABELS, DRONE_CAMERAS, DroneCamera, SearchDrone, SearchesApi } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption, SelectComponent } from 'src/ui';

/** Una persona del equipo, para elegir el piloto y el observador. */
export type DroneCrewOption = Readonly<{ id: string; name: string }>;

/**
 * «Datos del dron» de un equipo `DRONE` (contrato 65): piloto y observador (del equipo), modelo, matrícula y cámara.
 * La credencial de la DGAC del piloto sale de sus cursos: avisa, nunca bloquea. Solo el puesto.
 */
@Component({
  selector: 'app-drone-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let drone = $drone();
    <app-form-sheet [open]="$open() && !!drone" [title]="'Dron del equipo ' + (drone?.teamName ?? '')" description="El piloto y el observador son del equipo. Queda en la bitácora." (dismiss)="$dismiss.emit()">
      @if (drone) {
        <div class="grid gap-4 md:grid-cols-2">
          <app-field label="Piloto" for="drone-pilot">
            <select app-select id="drone-pilot" (change)="$pilotId.set($any($event.target).value)">
              @for (person of $crew(); track person.id) {
                <option [value]="person.id" [selected]="$pilotId() === person.id">{{ person.name }}</option>
              }
            </select>
          </app-field>
          <app-field label="Observador (opcional)" for="drone-observer">
            <select app-select id="drone-observer" (change)="$observerId.set($any($event.target).value)">
              <option value="" [selected]="!$observerId()">Sin observador</option>
              @for (person of $crew(); track person.id) {
                @if (person.id !== $pilotId()) {
                  <option [value]="person.id" [selected]="$observerId() === person.id">{{ person.name }}</option>
                }
              }
            </select>
          </app-field>
          <app-field label="Modelo del dron" for="drone-model" hint="Por ejemplo: DJI Mavic 3T.">
            <input app-input id="drone-model" maxlength="80" autocomplete="off" enterkeyhint="next" [value]="$model()" (input)="$model.set($any($event.target).value)" />
          </app-field>
          <app-field label="Matrícula o registro (opcional)" for="drone-registration">
            <input app-input mono id="drone-registration" maxlength="40" autocomplete="off" enterkeyhint="done" [value]="$registration()" (input)="$registration.set($any($event.target).value)" />
          </app-field>
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="text-body font-bold">Cámara</span>
          <app-segmented label="Cámara" [options]="cameras" [value]="$camera()" (valueChange)="$camera.set($event)" />
        </div>
        @if (credentialWarning(drone.pilotCredential); as warning) {
          <app-notice variant="warning" icon="triangle-alert">{{ warning }} Se puede volar igual: es solo un aviso.</app-notice>
        } @else {
          <p class="text-caption text-muted-foreground">{{ credentialText(drone.pilotCredential) }}</p>
        }
        @if (!$crew().length) {
          <app-notice variant="info">El equipo no tiene integrantes. Súmalos en «Editar» del equipo.</app-notice>
        }
        @if ($problem(); as problem) {
          <app-notice variant="critical">{{ problem }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$ready()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class DroneSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $drone = input<SearchDrone | null>(null, { alias: 'drone' });
  /** Los integrantes del equipo (personId de la búsqueda). */
  readonly $crew = input<readonly DroneCrewOption[]>([], { alias: 'crew' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<SearchDrone>({ alias: 'saved' });

  protected readonly cameras: SegmentedOption<DroneCamera>[] = DRONE_CAMERAS.map((value) => ({ value, label: DRONE_CAMERA_LABELS[value] }));
  protected readonly credentialWarning = credentialWarning;
  protected readonly credentialText = credentialText;
  protected readonly $pilotId = signal('');
  protected readonly $observerId = signal('');
  protected readonly $model = signal('');
  protected readonly $registration = signal('');
  protected readonly $camera = signal<DroneCamera>('RGB');
  protected readonly $saving = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $ready = computed(() => !!this.$pilotId() && !!this.$model().trim());

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const drone = this.$drone();
      untracked(() => {
        this.$pilotId.set(drone?.pilot?.personId ?? this.$crew()[0]?.id ?? '');
        this.$observerId.set(drone?.observer?.personId ?? '');
        this.$model.set(drone?.model ?? '');
        this.$registration.set(drone?.registration ?? '');
        this.$camera.set(drone?.camera ?? 'RGB');
        this.$problem.set(null);
      });
    });
  }

  protected save() {
    const drone = this.$drone();
    if (!drone || !this.$ready() || this.$saving()) return;
    this.$saving.set(true);
    this.$problem.set(null);
    const observer = this.$observerId() && this.$observerId() !== this.$pilotId() ? this.$observerId() : null;
    this.#api
      .saveDrone(this.$incidentId(), drone.teamId, { pilotPersonId: this.$pilotId(), observerPersonId: observer, model: this.$model().trim(), registration: this.$registration().trim() || null, camera: this.$camera() })
      .subscribe({
        next: (saved) => {
          this.$saving.set(false);
          this.$saved.emit(saved);
        },
        error: (error) => {
          this.$saving.set(false);
          const { code, details, status } = readApiError(error);
          this.$problem.set(status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : aerialErrorText(code, details));
        },
      });
  }
}
