import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { REQUEST_STATUS_LABELS, ResponderHealthApi, WellbeingRequest, WellbeingRequestStatus } from 'src/app/shared/responder-health';
import { ButtonComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SegmentedOption, ToastService } from 'src/ui';

/**
 * «Solicitudes de conversación» del contacto de apoyo (T-153 · contrato 70, `wellbeing:support`): quien pidió conversar
 * después de una emergencia difícil, con su teléfono para llamar y «Atendida». Sin la clave ni los detalles de la
 * emergencia: solo el día. Cada lectura queda auditada (Ley 21.719).
 */
@Component({
  selector: 'app-wellbeing-requests',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Solicitudes de conversación</h1>
    <p class="text-body text-muted-foreground">Personas que pidieron conversar después de una emergencia difícil. Es información privada: no la compartas.</p>
    <app-segmented label="Estado" [options]="tabs" [value]="$status()" (valueChange)="$status.set($event)" />
    @if ($error()) {
      <app-notice variant="warning">No pudimos cargar las solicitudes. Desliza hacia abajo para reintentar.</app-notice>
    } @else if ($requests(); as requests) {
      @for (request of requests; track request.id) {
        <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" [attr.aria-label]="request.firefighter.name">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-body-lg font-bold">{{ request.firefighter.name }}</h2>
            <app-chip [variant]="request.status === 'OPEN' ? 'info' : request.status === 'ATTENDED' ? 'success' : 'neutral'">{{ statusLabel(request.status) }}</app-chip>
          </div>
          <p class="text-body text-muted-foreground">Pidió conversar el {{ date(request.requestedAt, true) }} · emergencia del {{ date(request.incidentDate) }}.</p>
          @if (request.status === 'OPEN') {
            <div class="grid gap-2 sm:grid-cols-2">
              @if (request.firefighter.phone; as phone) {
                <a app-button size="lg" [href]="'tel:' + phone"><app-icon name="phone" [size]="20" />Llamar · <span class="font-mono">{{ phone }}</span></a>
              } @else {
                <p class="text-body text-muted-foreground">Sin teléfono registrado: búscalo en su ficha.</p>
              }
              <button app-button type="button" size="lg" variant="tonal" [loading]="$busy() === request.id" [disabled]="!!$busy()" (click)="attend(request)"><app-icon name="check" [size]="20" />Atendida</button>
            </div>
          }
        </section>
      } @empty {
        <app-empty-state icon="inbox" [title]="$status() === 'OPEN' ? 'Nadie pidió conversar' : 'Sin solicitudes atendidas'" />
      }
    } @else {
      <app-list-skeleton rows="3" label="Cargando las solicitudes…" />
    }
  `,
})
export class WellbeingRequestsComponent {
  readonly #api = inject(ResponderHealthApi);
  readonly #toast = inject(ToastService);
  protected readonly tabs: SegmentedOption<WellbeingRequestStatus>[] = [
    { value: 'OPEN', label: 'Por llamar' },
    { value: 'ATTENDED', label: 'Atendidas' },
  ];
  protected readonly $status = signal<WellbeingRequestStatus>('OPEN');
  protected readonly $requests = signal<readonly WellbeingRequest[] | null>(null);
  protected readonly $error = signal(false);
  protected readonly $busy = signal<string | null>(null);

  constructor() {
    registerPullToRefresh(async () => this.#load());
    effect(() => this.#load(this.$status()));
  }

  protected statusLabel(status: WellbeingRequestStatus) {
    return REQUEST_STATUS_LABELS[status];
  }
  protected date(iso: string, time = false) {
    const value = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
    return value.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', ...(time ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}) });
  }

  protected attend(request: WellbeingRequest) {
    this.$busy.set(request.id);
    this.#api.attend(request.id).subscribe({
      next: () => {
        this.$busy.set(null);
        this.$requests.update((list) => list?.filter((item) => item.id !== request.id) ?? null);
        this.#toast.show(`Quedó atendida la solicitud de ${request.firefighter.name}.`, 'success');
      },
      error: () => {
        this.$busy.set(null);
        this.#toast.show('No se pudo guardar. Intenta de nuevo.', 'error');
      },
    });
  }

  #load(status = this.$status()) {
    this.$error.set(false);
    this.$requests.set(null);
    this.#api.requests(status).subscribe({ next: (list) => this.$requests.set(list), error: () => this.$error.set(true) });
  }
}
