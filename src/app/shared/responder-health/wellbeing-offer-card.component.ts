import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, IconComponent, ToastService } from 'src/ui';
import { MyWellbeingOffer, WellbeingResponse } from './responder-health';
import { ResponderHealthApi } from './responder-health.api';

/**
 * «Un mensaje del cuerpo para ti» (contrato 70): la contención que ofreció el cuerpo después de una emergencia difícil,
 * con el texto del cuerpo, «Quiero conversar» y «Ahora no, gracias». La respuesta se puede cambiar. Nunca dice cuál
 * emergencia, y nadie más que el voluntario (y, si pide conversar, el contacto de apoyo) sabe qué respondió.
 *
 * En el inicio (`pendingOnly`) muestra solo lo que falta responder o la conversación pedida y sin atender; en «Mi salud»,
 * todo lo de los últimos 30 días.
 */
@Component({
  selector: 'app-wellbeing-offer-card',
  imports: [ButtonComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @for (offer of $visible(); track offer.id) {
      <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-5 @2xl:col-span-2" [attr.aria-labelledby]="'wb-' + offer.id">
        <span class="text-caption text-muted-foreground">Un mensaje del cuerpo para ti · {{ date(offer.offeredAt) }}</span>
        <p class="text-body-lg whitespace-pre-line" [id]="'wb-' + offer.id">{{ offer.message }}</p>
        @if (offer.response === 'TALK') {
          <p class="text-body flex flex-wrap items-center gap-2">
            @if (offer.requestStatus === 'ATTENDED') {
              <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Conversación atendida</app-chip>
            } @else {
              <app-chip variant="info"><app-icon name="phone-call" [size]="14" />Pediste conversar</app-chip>
              <span class="text-body text-muted-foreground">{{ offer.supportName ?? 'El contacto de apoyo del cuerpo' }} te va a llamar.</span>
            }
          </p>
        } @else if (offer.response === 'NOT_NOW') {
          <p class="text-body text-muted-foreground">Respondiste «Ahora no». Si cambias de idea, puedes pedir conversar cuando quieras.</p>
        }
        <div class="grid gap-2 sm:grid-cols-2">
          @if (offer.response !== 'TALK') {
            <button app-button type="button" size="lg" variant="primary" [loading]="$busy() === offer.id + 'TALK'" [disabled]="!!$busy()" (click)="respond(offer, 'TALK')">Quiero conversar</button>
          }
          @if (offer.response === null) {
            <button app-button type="button" size="lg" variant="outline" [disabled]="!!$busy()" (click)="respond(offer, 'NOT_NOW')">Ahora no, gracias</button>
          } @else if (offer.response === 'TALK' && offer.requestStatus !== 'ATTENDED') {
            <button app-button type="button" variant="text" class="self-start" [disabled]="!!$busy()" (click)="respond(offer, 'NOT_NOW')">Ya no necesito conversar</button>
          }
        </div>
        <p class="text-caption text-muted-foreground">Es privado: nadie más ve qué respondiste. GERAB no evalúa a nadie.</p>
      </section>
    }
  `,
})
export class WellbeingOfferCardComponent {
  readonly #api = inject(ResponderHealthApi);
  readonly #toast = inject(ToastService);

  readonly $pendingOnly = input(false, { alias: 'pendingOnly', transform: booleanAttribute });
  protected readonly $offers = signal<readonly MyWellbeingOffer[]>([]);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $visible = computed(() => (this.$pendingOnly() ? this.$offers().filter((offer) => offer.response === null || (offer.response === 'TALK' && offer.requestStatus === 'OPEN')) : this.$offers()));
  readonly $count = computed(() => this.$visible().length);

  constructor() {
    this.reload();
  }

  reload() {
    // Sin permiso (403) o sin la función: no se muestra nada.
    this.#api.myOffers().subscribe({ next: (offers) => this.$offers.set(offers), error: () => this.$offers.set([]) });
  }

  protected date(iso: string) {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
  }

  protected respond(offer: MyWellbeingOffer, response: WellbeingResponse) {
    this.$busy.set(offer.id + response);
    this.#api.respond(offer.id, response).subscribe({
      next: (updated) => {
        this.$busy.set(null);
        this.$offers.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.#toast.show(response === 'TALK' ? 'Listo. Te van a llamar de forma privada.' : 'Gracias. Si cambias de idea, está aquí.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        const { status, code } = readApiError(error);
        this.#toast.show(status === 0 ? 'No hay conexión. Intenta de nuevo al recuperarla.' : code === 'OFFER_NOT_FOUND' ? 'Ese mensaje ya no está.' : 'No se pudo guardar. Intenta de nuevo.', 'error');
        if (code === 'OFFER_NOT_FOUND') this.reload();
      },
    });
  }
}
