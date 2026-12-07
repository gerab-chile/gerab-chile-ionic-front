import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import { AGENCIES, AGENCY_LABELS, ExternalAgency, ExternalUnitKind, PublicCheckIn, PublicTaskForceApi, taskForceErrorText, UNIT_KIND_LABELS, UNIT_KINDS } from 'src/app/shared/task-force';
import { BrandComponent, ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SkeletonComponent } from 'src/ui';
import { savedToken, saveToken } from '../external-unit-storage';

type State = 'loading' | 'ready' | 'closed';

/**
 * Anunciar una unidad externa con el código de ingreso (T-135 · contrato 53), en `/x/<código>`, sin cuenta ni app: el
 * jefe de una unidad de otro cuerpo, de CONAF o de una brigada llena su unidad y queda «Por confirmar». Con el código
 * solo se ve el nombre del cuerpo y el número de la emergencia. Al anunciarse, el celular guarda el enlace de su página.
 */
@Component({
  selector: 'app-external-check-in',
  imports: [BrandComponent, ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <div class="pt-safe pb-safe flex min-h-0 flex-1 flex-col overflow-y-auto">
      <main class="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-4 pb-6">
        @switch ($state()) {
          @case ('loading') {
            @if ($problem(); as problem) {
              <app-notice variant="warning" icon="wifi-off">{{ problem }}</app-notice>
            }
            <div role="status"><span class="sr-only">Abriendo el código…</span><app-skeleton size="3xl" shape="card" /></div>
          }
          @case ('closed') {
            <div class="flex flex-col items-center gap-4 py-16 text-center">
              <app-icon name="link-2-off" [size]="48" class="text-muted-foreground" />
              <h1 app-heading>Este código ya no sirve</h1>
              <p class="text-body-lg text-muted-foreground">Pide uno nuevo al mando de la emergencia.</p>
            </div>
          }
          @case ('ready') {
            @if ($checkIn(); as checkIn) {
              <header class="flex flex-col gap-1">
                <span class="text-label text-muted-foreground uppercase">{{ checkIn.drill ? 'Simulacro · ' : '' }}Anunciar una unidad</span>
                <h1 app-heading>{{ checkIn.tenantName }}</h1>
                <p class="text-body-lg">Emergencia N° <span class="font-mono">{{ checkIn.incidentNumber }}</span></p>
              </header>
              <app-notice variant="info">Llena los datos de tu unidad. El mando la confirma y te asigna un sector; después verás tu sector, tu tarea y las alertas en esta misma página.</app-notice>

              <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); announce()">
                <app-field label="Sigla por radio" for="x-callsign" hint="Por ejemplo: B-3 Quilpué o Brigada Halcón 3">
                  <input app-input id="x-callsign" maxlength="40" autocomplete="off" enterkeyhint="next" [value]="$callSign()" (input)="$callSign.set($any($event.target).value)" />
                </app-field>
                <fieldset class="flex flex-col gap-2">
                  <legend class="text-body mb-1 font-bold">Institución</legend>
                  <div class="flex flex-wrap gap-2">
                    @for (agency of agencies; track agency) {
                      <button app-choice-chip type="button" [selected]="$agency() === agency" (click)="$agency.set(agency)">{{ agencyLabel(agency) }}</button>
                    }
                  </div>
                </fieldset>
                <app-field label="Nombre de la institución" for="x-agency" hint="Por ejemplo: Cuerpo de Bomberos de Quilpué">
                  <input app-input id="x-agency" maxlength="120" enterkeyhint="next" [value]="$agencyName()" (input)="$agencyName.set($any($event.target).value)" />
                </app-field>
                <fieldset class="flex flex-col gap-2">
                  <legend class="text-body mb-1 font-bold">Tipo de unidad</legend>
                  <div class="flex flex-wrap gap-2">
                    @for (kind of kinds; track kind) {
                      <button app-choice-chip type="button" [selected]="$kind() === kind" (click)="$kind.set(kind)">{{ kindLabel(kind) }}</button>
                    }
                  </div>
                </fieldset>
                <app-field label="Tu nombre (jefe de la unidad)" for="x-leader">
                  <input app-input id="x-leader" maxlength="120" autocomplete="name" enterkeyhint="next" [value]="$leaderName()" (input)="$leaderName.set($any($event.target).value)" />
                </app-field>
                <app-field label="Tu teléfono (opcional)" for="x-phone" hint="Para que el mando te llame. Se borra 90 días después de la emergencia.">
                  <input app-input id="x-phone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" enterkeyhint="next" [value]="$leaderPhone()" (input)="$leaderPhone.set($any($event.target).value)" />
                </app-field>
                <div class="grid gap-4 sm:grid-cols-2">
                  <app-field label="Personas en la unidad" for="x-people">
                    <input app-input id="x-people" type="number" inputmode="numeric" min="1" max="200" enterkeyhint="next" [value]="$peopleCount()" (input)="$peopleCount.set($any($event.target).value)" />
                  </app-field>
                  <app-field label="Canal de radio (opcional)" for="x-radio">
                    <input app-input id="x-radio" maxlength="40" enterkeyhint="next" [value]="$radio()" (input)="$radio.set($any($event.target).value)" />
                  </app-field>
                </div>
                <app-field label="Nombres (opcional, uno por línea)" for="x-names" hint="Sin RUT.">
                  <textarea app-input id="x-names" rows="3" [value]="$names()" (input)="$names.set($any($event.target).value)"></textarea>
                </app-field>
                <app-field label="Capacidades (opcional)" for="x-capabilities" hint="Por ejemplo: 4.000 L, motosierras">
                  <input app-input id="x-capabilities" maxlength="200" enterkeyhint="send" [value]="$capabilities()" (input)="$capabilities.set($any($event.target).value)" />
                </app-field>
                @if ($error(); as error) {
                  <app-notice variant="critical">{{ error }}</app-notice>
                }
                <button app-button type="submit" size="lg" [disabled]="!$valid() || $sending()">
                  <app-icon name="check" [size]="20" />
                  {{ $sending() ? 'Enviando…' : 'Anunciar mi unidad' }}
                </button>
              </form>
            }
          }
        }
        <footer class="border-border text-caption text-muted-foreground mt-2 flex flex-col items-center gap-1.5 border-t pt-4 text-center">
          <span>Para una emergencia, llama al 132.</span>
          <span class="inline-flex items-center gap-1.5"><app-brand variant="simbolo-color" [height]="16" decorative />Generado con GERAB</span>
        </footer>
      </main>
    </div>
  `,
})
export class ExternalCheckInComponent {
  readonly #api = inject(PublicTaskForceApi);
  readonly #router = inject(Router);

  /** De la ruta `/x/:code`. */
  readonly code = input.required<string>();

  protected readonly agencies = AGENCIES;
  protected readonly kinds = UNIT_KINDS;
  protected readonly $state = signal<State>('loading');
  protected readonly $checkIn = signal<PublicCheckIn | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal(false);

  protected readonly $callSign = signal('');
  protected readonly $agency = signal<ExternalAgency>('FIRE_DEPARTMENT');
  protected readonly $agencyName = signal('');
  protected readonly $kind = signal<ExternalUnitKind>('ENGINE');
  protected readonly $leaderName = signal('');
  protected readonly $leaderPhone = signal('');
  protected readonly $peopleCount = signal('4');
  protected readonly $radio = signal('');
  protected readonly $names = signal('');
  protected readonly $capabilities = signal('');
  /** El mismo id en cada reintento: el backend devuelve lo mismo y no duplica la unidad. */
  readonly #announcementId = crypto.randomUUID();

  protected readonly $valid = computed(() => {
    const people = Number(this.$peopleCount());
    return !!this.$callSign().trim() && !!this.$agencyName().trim() && !!this.$leaderName().trim() && Number.isInteger(people) && people >= 1 && people <= 200;
  });

  constructor() {
    const meta = inject(Meta);
    inject(Title).setTitle('Anunciar una unidad');
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      meta.removeTag('name="robots"');
      meta.removeTag('name="referrer"');
    });
    queueMicrotask(() => this.#open());
  }

  protected agencyLabel(agency: ExternalAgency): string {
    return AGENCY_LABELS[agency];
  }

  protected kindLabel(kind: ExternalUnitKind): string {
    return UNIT_KIND_LABELS[kind];
  }

  #open() {
    // Ya se anunció desde este celular: directo a su página.
    const token = savedToken(this.code());
    if (token) {
      void this.#router.navigate(['/u', token], { replaceUrl: true });
      return;
    }
    this.#api.checkIn(this.code()).subscribe({
      next: (checkIn) => {
        this.$checkIn.set(checkIn);
        this.$state.set('ready');
      },
      error: (error: unknown) => {
        const { status } = readApiError(error);
        if (status === 410 || status === 404) {
          this.$state.set('closed');
          return;
        }
        this.$problem.set(taskForceErrorText(error, 'No pudimos abrir el código. Revisa la conexión.'));
        setTimeout(() => this.#open(), 10_000);
      },
    });
  }

  protected announce() {
    if (!this.$valid() || this.$sending()) return;
    this.$sending.set(true);
    this.$error.set(null);
    const people = this.$names()
      .split('\n')
      .map((name) => name.trim())
      .filter(Boolean);
    this.#api
      .announce(this.code(), {
        id: this.#announcementId,
        agency: this.$agency(),
        agencyName: this.$agencyName().trim(),
        callSign: this.$callSign().trim(),
        kind: this.$kind(),
        leaderName: this.$leaderName().trim(),
        leaderPhone: this.$leaderPhone().trim() || null,
        radioChannel: this.$radio().trim() || null,
        peopleCount: Number(this.$peopleCount()),
        ...(people.length ? { people } : {}),
        capabilities: this.$capabilities().trim() || null,
      })
      .subscribe({
        next: ({ token }) => {
          saveToken(this.code(), token, this.#announcementId);
          void this.#router.navigate(['/u', token], { replaceUrl: true });
        },
        error: (error: unknown) => {
          this.$sending.set(false);
          const { status } = readApiError(error);
          if (status === 410) this.$state.set('closed');
          else this.$error.set(taskForceErrorText(error, 'No pudimos anunciar la unidad. Revisa los datos y vuelve a intentar.'));
        },
      });
  }
}
