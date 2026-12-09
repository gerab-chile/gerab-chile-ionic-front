import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ChipComponent, IconComponent, SectionLabelComponent, ToastService, ToggleComponent } from 'src/ui';
import { firstResponderErrorText, INELIGIBILITY_LABELS, MyFirstResponder } from './first-responder';
import { FirstResponderApi } from './first-responder.api';

/**
 * «Primer respondedor» en el perfil (contrato 60): aceptarlo o dejarlo, con qué curso o especialidad está habilitado
 * (y hasta cuándo) y por qué no lo está. Sin el permiso de responder alarmas, o si el cuerpo no lo usa y nunca lo
 * aceptó, no ocupa lugar.
 */
@Component({
  selector: 'app-my-first-responder',
  imports: [ChipComponent, IconComponent, SectionLabelComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($mine(); as mine) {
      <section id="first-responder" class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex scroll-mt-4 flex-col gap-3 border p-4" aria-labelledby="first-responder-title">
        <app-section-label id="first-responder-title">Primer respondedor</app-section-label>
        <div class="flex items-center justify-between gap-3">
          <p class="text-body font-bold">Avisarme si hay un paro cerca de mí</p>
          <app-toggle ariaLabel="Avisarme si hay un paro cerca de mí" [checked]="mine.optedIn" [disabled]="$busy() || (!mine.optedIn && !$canOptIn())" (changed)="save($event)" />
        </div>
        <p class="text-body text-muted-foreground">
          Si hay un paro cardiorrespiratorio cerca, tu celular suena con el DEA más próximo en tu camino. GERAB no sabe dónde estás: tu celular decide si suena. Solo si dices «Voy»
          compartes tu ubicación con la central, hasta que llega el carro.
        </p>
        <p class="text-body flex flex-wrap items-center gap-2">
          @if (mine.eligible) {
            <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Habilitado</app-chip>
          } @else {
            <app-chip [variant]="mine.optedIn ? 'warning' : 'neutral'"><app-icon [name]="mine.optedIn ? 'triangle-alert' : 'ban'" [size]="14" />No habilitado</app-chip>
          }
          @for (q of mine.qualifiedBy; track q.name) {
            <span class="text-caption text-muted-foreground">{{ q.kind === 'COURSE' ? 'Curso' : 'Especialidad' }} {{ q.name }}{{ q.expiresOn ? ' · vence ' + date(q.expiresOn) : '' }}</span>
          }
        </p>
        @for (reason of $reasons(); track reason) {
          <p class="text-caption text-muted-foreground">{{ reason }}</p>
        }
      </section>
    }
  `,
})
export class MyFirstResponderComponent {
  readonly #api = inject(FirstResponderApi);
  readonly #toast = inject(ToastService);

  protected readonly $mine = signal<MyFirstResponder | null>(null);
  protected readonly $busy = signal(false);
  /** Se puede aceptar con un curso o especialidad vigente (el 403 NOT_ELIGIBLE lo confirma). */
  protected readonly $canOptIn = computed(() => {
    const mine = this.$mine();
    return !!mine && !mine.reasons.includes('NO_COURSE') && !mine.reasons.includes('NOT_CONFIGURED');
  });
  /** Los motivos, sin «No lo has aceptado» (el interruptor ya lo dice). */
  protected readonly $reasons = computed(() => (this.$mine()?.reasons ?? []).filter((reason) => reason !== 'NOT_OPTED_IN').map((reason) => INELIGIBILITY_LABELS[reason]));

  constructor() {
    this.#api.mine().subscribe({
      next: (mine) => this.$mine.set(mine.reasons.includes('NOT_CONFIGURED') && !mine.optedIn ? null : mine),
      // Sin permiso o sin señal: no se muestra.
      error: () => this.$mine.set(null),
    });
  }

  protected save(optedIn: boolean) {
    this.$busy.set(true);
    this.#api.optIn(optedIn).subscribe({
      next: (mine) => {
        this.$mine.set(mine);
        this.$busy.set(false);
        this.#toast.show(optedIn ? 'Listo. Te avisaremos si hay un paro cerca.' : 'Listo. Ya no recibirás avisos de primer respondedor.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        this.#toast.show(firstResponderErrorText(error, 'No se pudo guardar. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  protected date(iso: string) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
