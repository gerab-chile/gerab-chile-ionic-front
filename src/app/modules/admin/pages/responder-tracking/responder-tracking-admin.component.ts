import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { SearchCoverageSettings, SearchesApi, SWEEP_TYPES } from 'src/app/shared/searches';
import { Course, CoursesApi } from 'src/app/shared/courses';
import { SearchTeamType } from 'src/app/core/api/operations/models';
import { ResponderPositionsApi, SafetySettings, TrackingSettings, TrackingTest } from 'src/app/shared/responder-positions';
import { ButtonComponent, CheckboxComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService, ToggleComponent } from 'src/ui';

/**
 * Administración › «Ubicación de los voluntarios» (contrato 57, `tenant-settings:manage`): encenderla (apagada por
 * defecto), cada cuánto se registra, cada cuánto se manda el lote y cuántos días se guardan las posiciones; y las pruebas
 * de terreno de todos, con su cobertura y el teléfono, para comparar iOS y Android (T-112).
 *
 * Contrato 58: «Alertas de seguridad» (inmovilidad, salida del sector y SOS), apagadas por defecto hasta la prueba de
 * 2 horas.
 *
 * Contrato 59: «Cobertura de las búsquedas»: el ancho que ve una persona al recorrer, por tipo de equipo, y el umbral del
 * aviso «marcado cubierto con poco recorrido».
 *
 * Contrato 65: los cursos del catálogo que son la credencial de la DGAC de los pilotos de dron. Sin curso elegido, la
 * credencial queda «sin revisar»; nunca bloquea un vuelo.
 */
@Component({
  selector: 'app-responder-tracking-admin',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[1fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Ubicación de los voluntarios</h1>
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="tracking-settings">
        <app-section-label id="tracking-settings">Ajustes</app-section-label>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Ubicación en emergencias" [checked]="$enabled()" (changed)="$enabled.set($event)" />
          Compartir la ubicación de los voluntarios con el mando mientras están en una emergencia
        </div>
        <p class="text-caption text-muted-foreground">Solo entre «Voy al lugar» (o el 6-3 de su carro) y el 6-10 o su salida. Al apagarla, terminan las sesiones abiertas.</p>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Cada cuánto (s)" for="tr-interval" hint="De 10 a 60.">
            <input app-input mono id="tr-interval" type="number" inputmode="numeric" min="10" max="60" [value]="$interval()" (input)="$interval.set($any($event.target).value)" />
          </app-field>
          <app-field label="Lote cada (s)" for="tr-batch" hint="De 10 a 60.">
            <input app-input mono id="tr-batch" type="number" inputmode="numeric" min="10" max="60" [value]="$batch()" (input)="$batch.set($any($event.target).value)" />
          </app-field>
          <app-field label="Se guardan (días)" for="tr-retention" hint="De 1 a 365.">
            <input app-input mono id="tr-retention" type="number" inputmode="numeric" min="1" max="365" enterkeyhint="done" [value]="$retention()" (input)="$retention.set($any($event.target).value)" />
          </app-field>
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save(settings)"><app-icon name="save" [size]="20" />Guardar</button>
      </section>
    }

    @if ($safety(); as safety) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="safety-settings">
        <app-section-label id="safety-settings">Alertas de seguridad</app-section-label>
        <p class="text-caption text-muted-foreground">Funcionan con la ubicación encendida. Enciéndelas después de la prueba de terreno de 2 horas. En simulacros los avisos dicen «SIMULACRO».</p>

        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Alerta de inmovilidad" [checked]="$immobility()" (changed)="$immobility.set($event)" />
          <span><b>Inmovilidad:</b> si no se mueve, su celular pregunta «¿Estás bien?»; sin respuesta, avisa al mando, la central y el jefe del sector.</span>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Minutos quieto" for="sf-minutes" hint="De 2 a 10.">
            <input app-input mono id="sf-minutes" type="number" inputmode="numeric" min="2" max="10" [disabled]="!$immobility()" [value]="$minutes()" (input)="$minutes.set($any($event.target).value)" />
          </app-field>
          <app-field label="Metros" for="sf-meters" hint="De 5 a 50.">
            <input app-input mono id="sf-meters" type="number" inputmode="numeric" min="5" max="50" [disabled]="!$immobility()" [value]="$meters()" (input)="$meters.set($any($event.target).value)" />
          </app-field>
          <app-field label="Para responder (s)" for="sf-answer" hint="De 30 a 180.">
            <input app-input mono id="sf-answer" type="number" inputmode="numeric" min="30" max="180" [disabled]="!$immobility()" [value]="$answer()" (input)="$answer.set($any($event.target).value)" />
          </app-field>
        </div>

        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Aviso al salir del sector" [checked]="$leftSector()" (changed)="$leftSector.set($event)" />
          <span><b>Salida del sector:</b> avisa al jefe del sector y al mando. Solo en sectores con área dibujada.</span>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Metros fuera" for="sf-out-meters" hint="De 20 a 500.">
            <input app-input mono id="sf-out-meters" type="number" inputmode="numeric" min="20" max="500" [disabled]="!$leftSector()" [value]="$outMeters()" (input)="$outMeters.set($any($event.target).value)" />
          </app-field>
          <app-field label="Minutos fuera" for="sf-out-minutes" hint="De 1 a 10.">
            <input app-input mono id="sf-out-minutes" type="number" inputmode="numeric" min="1" max="10" enterkeyhint="done" [disabled]="!$leftSector()" [value]="$outMinutes()" (input)="$outMinutes.set($any($event.target).value)" />
          </app-field>
        </div>

        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="SOS del voluntario" [checked]="$sos()" (changed)="$sos.set($event)" />
          <span><b>SOS:</b> el voluntario mantiene 3 segundos el botón y declara un MAYDAY con su posición.</span>
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="El celular suena después del SOS" [checked]="$sosSound()" [disabled]="!$sos()" (changed)="$sosSound.set($event)" />
          El celular suena 30 segundos después del SOS, para encontrarlo por el ruido
        </div>

        @if ($safetyError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$safetyBusy()" (click)="saveSafety(safety)"><app-icon name="save" [size]="20" />Guardar alertas</button>
      </section>
    }

    @if ($coverage(); as coverage) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="coverage-settings">
        <app-section-label id="coverage-settings">Cobertura de las búsquedas</app-section-label>
        <p class="text-caption text-muted-foreground">Con los recorridos de los voluntarios y de los jefes de equipo, GERAB calcula cuánto se recorrió de cada sector. El ancho es lo que una persona ve a cada lado al recorrer.</p>
        <div class="grid grid-cols-2 gap-2 @lg:grid-cols-3">
          @for (item of sweepTypes; track item.type) {
            <app-field [label]="item.label + ' (m)'" [for]="'sweep-' + item.type" hint="De 5 a 300.">
              <input app-input mono [id]="'sweep-' + item.type" type="number" inputmode="numeric" min="5" max="300" [value]="$sweep()[item.type]" (input)="setSweep(item.type, $any($event.target).value)" />
            </app-field>
          }
        </div>
        <app-field label="Aviso si un sector marcado cubierto tiene menos de (%)" for="coverage-mismatch" hint="De 10 a 100. Solo avisa: no cambia el estado del sector.">
          <input app-input mono id="coverage-mismatch" type="number" inputmode="numeric" min="10" max="100" enterkeyhint="done" [value]="$mismatch()" (input)="$mismatch.set($any($event.target).value)" />
        </app-field>
        <fieldset class="flex flex-col gap-1">
          <legend class="text-body font-bold">Credencial DGAC de los pilotos de dron</legend>
          <span class="text-caption text-muted-foreground">Los cursos que la acreditan. Si el piloto no lo tiene o venció, el tablero avisa; nunca impide volar.</span>
          @for (course of $courses(); track course.id) {
            <app-checkbox [checked]="$droneCourses().includes(course.id)" (checkedChange)="toggleDroneCourse(course.id, $event)">{{ course.name }}</app-checkbox>
          } @empty {
            <span class="text-body text-muted-foreground">No hay cursos en el catálogo. Créalo en Administración › Cursos.</span>
          }
        </fieldset>
        @if ($coverageError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$coverageBusy()" (click)="saveCoverage(coverage)"><app-icon name="save" [size]="20" />Guardar cobertura</button>
      </section>
    }

    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="tracking-tests">
      <app-section-label id="tracking-tests">Pruebas de terreno</app-section-label>
      <p class="text-caption text-muted-foreground">Cada voluntario la hace desde su perfil: 2 horas con la pantalla apagada. Un corte es un tramo de más de 2 minutos sin posiciones.</p>
      @for (test of $tests(); track test.id) {
        <div class="border-border flex flex-col border-t pt-2">
          <span class="text-body font-bold">{{ test.name }} · {{ test.active ? 'en curso' : test.text }}</span>
          <span class="text-caption text-muted-foreground">{{ device(test) }}</span>
        </div>
      } @empty {
        <p class="text-body text-muted-foreground">Nadie ha hecho la prueba todavía.</p>
      }
      @if ($cursor()) {
        <button app-button type="button" variant="text" class="self-start" (click)="more()">Ver más</button>
      }
    </section>
  `,
})
export class ResponderTrackingAdminComponent {
  readonly #api = inject(ResponderPositionsApi);
  readonly #toast = inject(ToastService);

  protected readonly $settings = signal<TrackingSettings | null>(null);
  protected readonly $enabled = signal(false);
  protected readonly $interval = signal('15');
  protected readonly $batch = signal('30');
  protected readonly $retention = signal('30');
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $tests = signal<readonly TrackingTest[]>([]);
  protected readonly $cursor = signal<string | null>(null);

  protected readonly $safety = signal<SafetySettings | null>(null);
  protected readonly $immobility = signal(false);
  protected readonly $minutes = signal('3');
  protected readonly $meters = signal('10');
  protected readonly $answer = signal('60');
  protected readonly $leftSector = signal(false);
  protected readonly $outMeters = signal('50');
  protected readonly $outMinutes = signal('2');
  protected readonly $sos = signal(false);
  protected readonly $sosSound = signal(true);
  protected readonly $safetyBusy = signal(false);
  protected readonly $safetyError = signal<string | null>(null);

  readonly #searches = inject(SearchesApi);
  protected readonly sweepTypes = SWEEP_TYPES;
  protected readonly $coverage = signal<SearchCoverageSettings | null>(null);
  protected readonly $sweep = signal<Partial<Record<SearchTeamType, string>>>({ FOOT: '20', K9: '60', DRONE: '100', VEHICLE: '30', WATER: '30', OTHER: '20' });
  protected readonly $mismatch = signal('60');
  protected readonly $coverageBusy = signal(false);
  protected readonly $coverageError = signal<string | null>(null);
  readonly #courses = inject(CoursesApi);
  protected readonly $courses = signal<readonly Course[]>([]);
  protected readonly $droneCourses = signal<readonly string[]>([]);

  constructor() {
    this.#load();
    this.#loadCoverage();
    this.#loadSafety();
    this.more();
  }

  protected device(test: TrackingTest): string {
    return [new Date(test.startedAt).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }), test.platform, test.osVersion, test.appVersion ? `app ${test.appVersion}` : null].filter(Boolean).join(' · ');
  }

  protected more() {
    this.#api.tests(this.$cursor() ?? undefined).subscribe({
      next: (page) => {
        this.$tests.update((list) => [...list, ...page.items]);
        this.$cursor.set(page.nextCursor);
      },
      error: () => undefined,
    });
  }

  protected save(settings: TrackingSettings) {
    const interval = Number(this.$interval());
    const batch = Number(this.$batch());
    const retention = Number(this.$retention());
    if (![interval, batch].every((n) => Number.isInteger(n) && n >= 10 && n <= 60)) return this.$error.set('El intervalo y el lote van de 10 a 60 segundos.');
    if (!Number.isInteger(retention) || retention < 1 || retention > 365) return this.$error.set('Los días van de 1 a 365.');
    this.$error.set(null);
    this.$busy.set(true);
    this.#api
      .saveSettings({ enabled: this.$enabled(), intervalSeconds: interval, batchSeconds: batch, retentionDays: retention, version: settings.version })
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show(saved.enabled ? 'Ubicación de los voluntarios encendida.' : 'Ubicación de los voluntarios apagada.', 'success');
        },
        error: (error: unknown) => {
          const code = (error as { error?: { code?: string } })?.error?.code;
          this.#toast.show(code === 'STALE_TRACKING_SETTINGS' ? 'Otra persona cambió los ajustes. Se cargaron los últimos.' : 'No se pudo guardar.', 'error');
          if (code === 'STALE_TRACKING_SETTINGS') this.#load();
        },
      });
  }

  protected saveSafety(settings: SafetySettings) {
    const [minutes, meters, answer, outMeters, outMinutes] = [this.$minutes(), this.$meters(), this.$answer(), this.$outMeters(), this.$outMinutes()].map(Number);
    const within = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
    if (!within(minutes!, 2, 10) || !within(meters!, 5, 50) || !within(answer!, 30, 180)) return this.$safetyError.set('Inmovilidad: de 2 a 10 minutos, de 5 a 50 metros y de 30 a 180 segundos para responder.');
    if (!within(outMeters!, 20, 500) || !within(outMinutes!, 1, 10)) return this.$safetyError.set('Salida del sector: de 20 a 500 metros y de 1 a 10 minutos.');
    this.$safetyError.set(null);
    this.$safetyBusy.set(true);
    this.#api
      .saveSafetySettings({
        immobility: { enabled: this.$immobility(), minutes: minutes!, meters: meters!, answerSeconds: answer! },
        leftSector: { enabled: this.$leftSector(), meters: outMeters!, minutes: outMinutes! },
        sos: { enabled: this.$sos(), sound: this.$sosSound() },
        version: settings.version,
      })
      .pipe(finalize(() => this.$safetyBusy.set(false)))
      .subscribe({
        next: (saved) => {
          this.#applySafety(saved);
          this.#toast.show('Alertas de seguridad guardadas.', 'success');
        },
        error: (error: unknown) => {
          const code = (error as { error?: { code?: string } })?.error?.code;
          this.#toast.show(code === 'STALE_SAFETY_SETTINGS' ? 'Otra persona cambió las alertas. Se cargaron las últimas.' : 'No se pudo guardar.', 'error');
          if (code === 'STALE_SAFETY_SETTINGS') this.#loadSafety();
        },
      });
  }

  protected setSweep(type: SearchTeamType, value: string) {
    this.$sweep.update((sweep) => ({ ...sweep, [type]: value }));
  }

  protected saveCoverage(settings: SearchCoverageSettings) {
    const sweep = Object.fromEntries(Object.entries(this.$sweep()).map(([type, value]) => [type, Number(value)])) as Record<SearchTeamType, number>;
    const mismatch = Number(this.$mismatch());
    if (!Object.values(sweep).every((n) => Number.isInteger(n) && n >= 5 && n <= 300)) return this.$coverageError.set('El ancho va de 5 a 300 metros.');
    if (!Number.isInteger(mismatch) || mismatch < 10 || mismatch > 100) return this.$coverageError.set('El aviso va de 10 a 100 %.');
    this.$coverageError.set(null);
    this.$coverageBusy.set(true);
    this.#searches
      .saveCoverageSettings({ sweepMeters: sweep, mismatchPct: mismatch, droneCredentialCourseIds: [...this.$droneCourses()], version: settings.version })
      .pipe(finalize(() => this.$coverageBusy.set(false)))
      .subscribe({
        next: (saved) => {
          this.#applyCoverage(saved);
          this.#toast.show('Cobertura guardada. Las búsquedas abiertas se recalculan.', 'success');
        },
        error: (error: unknown) => {
          const code = (error as { error?: { code?: string } })?.error?.code;
          this.#toast.show(code === 'STALE_COVERAGE_SETTINGS' ? 'Otra persona cambió la cobertura. Se cargó la última.' : 'No se pudo guardar.', 'error');
          if (code === 'STALE_COVERAGE_SETTINGS') this.#loadCoverage();
        },
      });
  }

  protected toggleDroneCourse(id: string, checked: boolean) {
    this.$droneCourses.update((list) => (checked ? [...list.filter((item) => item !== id), id] : list.filter((item) => item !== id)));
  }

  #loadCoverage() {
    this.#searches.coverageSettings().subscribe({ next: (s) => this.#applyCoverage(s), error: () => this.$coverage.set(null) });
    this.#courses.catalog().subscribe({ next: (courses) => this.$courses.set(courses), error: () => this.$courses.set([]) });
  }

  #applyCoverage(settings: SearchCoverageSettings) {
    this.$coverage.set(settings);
    this.$sweep.set(Object.fromEntries(Object.entries(settings.sweepMeters).map(([type, value]) => [type, String(value)])) as Record<SearchTeamType, string>);
    this.$mismatch.set(String(settings.mismatchPct));
    this.$droneCourses.set([...settings.droneCredentialCourseIds]);
  }

  #loadSafety() {
    this.#api.safetySettings().subscribe({ next: (s) => this.#applySafety(s), error: () => this.$safety.set(null) });
  }

  #applySafety(settings: SafetySettings) {
    this.$safety.set(settings);
    this.$immobility.set(settings.immobility.enabled);
    this.$minutes.set(String(settings.immobility.minutes));
    this.$meters.set(String(settings.immobility.meters));
    this.$answer.set(String(settings.immobility.answerSeconds));
    this.$leftSector.set(settings.leftSector.enabled);
    this.$outMeters.set(String(settings.leftSector.meters));
    this.$outMinutes.set(String(settings.leftSector.minutes));
    this.$sos.set(settings.sos.enabled);
    this.$sosSound.set(settings.sos.sound);
  }

  #load() {
    this.#api.settings().subscribe({ next: (s) => this.#apply(s), error: () => this.$settings.set(null) });
  }

  #apply(settings: TrackingSettings) {
    this.$settings.set(settings);
    this.$enabled.set(settings.enabled);
    this.$interval.set(String(settings.intervalSeconds));
    this.$batch.set(String(settings.batchSeconds));
    this.$retention.set(String(settings.retentionDays));
  }
}
