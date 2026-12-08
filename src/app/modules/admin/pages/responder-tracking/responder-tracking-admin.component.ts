import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { ResponderPositionsApi, TrackingSettings, TrackingTest } from 'src/app/shared/responder-positions';
import { ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService, ToggleComponent } from 'src/ui';

/**
 * Administración › «Ubicación de los voluntarios» (contrato 57, `tenant-settings:manage`): encenderla (apagada por
 * defecto), cada cuánto se registra, cada cuánto se manda el lote y cuántos días se guardan las posiciones; y las pruebas
 * de terreno de todos, con su cobertura y el teléfono, para comparar iOS y Android (T-112).
 */
@Component({
  selector: 'app-responder-tracking-admin',
  imports: [ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToggleComponent],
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

  constructor() {
    this.#load();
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
