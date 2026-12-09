import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { clockText, PERMISSION_LABELS, TrackingTest } from './responder-positions';
import { ResponderPositionsApi } from './responder-positions.api';
import { ResponderTrackingService } from './responder-tracking.service';

/**
 * «Ubicación en emergencias» en el perfil (contrato 57): para qué se usa, el permiso del teléfono, y «Probar la
 * ubicación en segundo plano» (T-112): una sesión de 2 horas sin emergencia; al terminar, la cobertura y los cortes
 * («2 h 0 min · 478 posiciones · 1 corte de 3 min a las 15:42 · cobertura 98 %»), con el teléfono, para comparar iOS y
 * Android. Con el cuerpo que no la usa, lo dice y no ofrece la prueba.
 */
@Component({
  selector: 'app-my-tracking-settings',
  imports: [ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="location" class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex scroll-mt-4 flex-col gap-3 border p-4" aria-labelledby="location-title">
      <app-section-label id="location-title">Ubicación en emergencias</app-section-label>
      @if (tracking.$tracking(); as t) {
        @if (!t.enabled) {
          <p class="text-body text-muted-foreground">Tu cuerpo no usa la ubicación de los voluntarios.</p>
        } @else {
          <p class="text-body">
            Mientras estás en una emergencia (desde «Voy al lugar» o el 6-3 de tu carro hasta el 6-10 o tu salida), tu celular comparte tu ubicación con el mando, también con la
            pantalla apagada. Fuera de una emergencia, nunca.
          </p>
          <p class="text-body flex flex-wrap items-center gap-2">
            Permiso del teléfono:
            @if (tracking.$permission(); as permission) {
              <app-chip [variant]="permission === 'ALWAYS' ? 'success' : 'warning'"><app-icon [name]="permission === 'ALWAYS' ? 'circle-check' : 'triangle-alert'" [size]="14" />{{ permissions[permission] }}</app-chip>
            } @else {
              <span class="text-muted-foreground">se revisa al empezar una emergencia o una prueba</span>
            }
          </p>
          @if (!native) {
            <app-notice variant="info">En el navegador solo se registra con la página abierta. La prueba de 2 horas con la pantalla apagada se hace en la app del celular.</app-notice>
          }
          <div class="flex flex-wrap gap-2">
            @if ($activeTest(); as test) {
              <button app-button type="button" variant="outline" [loading]="$busy()" (click)="finish(test)"><app-icon name="circle-check" [size]="20" />Terminar la prueba</button>
            } @else {
              <button app-button type="button" variant="tonal" [loading]="$busy()" [disabled]="!!tracking.$session()" (click)="startTest()"><app-icon name="locate-fixed" [size]="20" />Probar la ubicación en segundo plano</button>
            }
          </div>
          <p class="text-caption text-muted-foreground">La prueba dura 2 horas. Deja el celular con la pantalla apagada, en el bolsillo, como en una emergencia. Nadie más que tú y quien administra la ve.</p>
          @if ($tests().length) {
            <ul class="flex flex-col gap-2" aria-label="Mis pruebas">
              @for (test of $tests(); track test.id) {
                <li class="border-border flex flex-col border-t pt-2">
                  <span class="text-body font-bold">{{ day(test.startedAt) }} · {{ test.active ? 'en curso hasta las ' + clock(test.until) : test.text }}</span>
                  <span class="text-caption text-muted-foreground">{{ device(test) }}</span>
                </li>
              }
            </ul>
          }
        }
      } @else {
        <p class="text-body text-muted-foreground" role="status">Revisando…</p>
      }
    </section>
  `,
})
export class MyTrackingSettingsComponent {
  protected readonly tracking = inject(ResponderTrackingService);
  readonly #api = inject(ResponderPositionsApi);
  readonly #toast = inject(ToastService);

  protected readonly native = Capacitor.isNativePlatform();
  protected readonly permissions = PERMISSION_LABELS;
  protected readonly clock = clockText;
  protected readonly $tests = signal<readonly TrackingTest[]>([]);
  protected readonly $activeTest = computed(() => this.$tests().find((test) => test.active) ?? null);
  protected readonly $busy = signal(false);

  constructor() {
    void this.tracking.refresh();
    this.#loadTests();
  }

  protected device(test: TrackingTest): string {
    return [test.platform, test.osVersion, test.appVersion ? `app ${test.appVersion}` : null].filter(Boolean).join(' · ');
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
  }

  protected async startTest() {
    this.$busy.set(true);
    try {
      await firstValueFrom(this.#api.startTest());
      await this.tracking.refresh();
      this.#toast.show('Prueba iniciada por 2 horas. Apaga la pantalla y sigue tu día.', 'success');
      this.#loadTests();
    } catch (error) {
      const code = (error as { error?: { code?: string } })?.error?.code;
      this.#toast.show(code === 'TRACKING_SESSION_ACTIVE' ? 'Estás en una emergencia: la prueba se hace fuera de ella.' : code === 'TRACKING_DISABLED' ? 'Tu cuerpo no usa la ubicación de los voluntarios.' : 'No se pudo iniciar la prueba.', 'error');
    } finally {
      this.$busy.set(false);
    }
  }

  protected async finish(test: TrackingTest) {
    this.$busy.set(true);
    try {
      await firstValueFrom(this.#api.finishTest(test.id));
      await this.tracking.refresh();
      this.#loadTests();
    } catch {
      this.#toast.show('No se pudo terminar la prueba.', 'error');
    } finally {
      this.$busy.set(false);
    }
  }

  #loadTests() {
    this.#api.myTests().subscribe({ next: (tests) => this.$tests.set(tests), error: () => undefined });
  }
}
