import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { IconComponent, SectionLabelComponent } from 'src/ui';
import { distanceText, IncidentInterfaceZone, InterfaceZone, populationText, TacticalInterfaceZone, ZONE_KIND_LABELS } from './wildfire-prealert';
import { WildfirePrealertApi } from './wildfire-prealert.api';

type Preplan = Pick<TacticalInterfaceZone | InterfaceZone, 'id' | 'accesses' | 'gates' | 'contacts' | 'evacuationRoutes' | 'meetingPoints' | 'notes'>;

/**
 * Las zonas de interfaz de una emergencia (contrato 55) junto a la tarjeta de ataque: «Zona de interfaz Villa Los Pinos:
 * 2 accesos · 1 portón con llave · 3 contactos», su población y distancia. Al tocarla se abre el pre-plan (accesos para
 * carros pesados, portones con quién tiene la llave, contactos con «Llamar», rutas y puntos de encuentro). La tablet
 * pasa el pre-plan del mapa táctico (`preplans`); la central y el oficial lo piden al abrirla (`fetch`).
 */
@Component({
  selector: 'app-interface-zones-card',
  imports: [IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (zones().length) {
      <section class="flex flex-col gap-2" aria-labelledby="interface-zones-title">
        <h2 id="interface-zones-title"><app-section-label>Zona de interfaz</app-section-label></h2>
        @for (zone of zones(); track zone.id) {
          @let open = $open() === zone.id;
          @let plan = $plans()[zone.id];
          <article class="bg-warning-muted border-warning rounded-field flex flex-col border-l-4" [attr.aria-label]="zone.name">
            <button type="button" class="min-h-touch flex items-start gap-3 px-3 py-2 text-left" [attr.aria-expanded]="open" (click)="toggle(zone)">
              <app-icon name="house" [size]="20" class="text-warning mt-0.5 shrink-0" />
              <span class="flex min-w-0 grow flex-col">
                <span [class]="compact() ? 'text-body font-bold' : 'text-body-lg font-bold'">{{ zone.summary }}</span>
                <span class="text-caption text-muted-foreground">{{ detail(zone) }}</span>
              </span>
              <app-icon [name]="open ? 'chevron-up' : 'chevron-down'" [size]="20" class="shrink-0" />
            </button>
            @if (open) {
              <div class="flex flex-col gap-3 px-3 pb-3">
                @if (plan) {
                  @if (plan.accesses.length) {
                    <ul class="flex flex-col gap-1" aria-label="Accesos para carros pesados">
                      @for (access of plan.accesses; track access.id) {
                        <li class="text-body flex items-start gap-2">
                          <app-icon name="log-in" [size]="18" class="mt-0.5 shrink-0" />
                          <span>Acceso{{ access.note ? ' · ' + access.note : '' }}{{ access.maxWeightTons ? ' · hasta ' + access.maxWeightTons + ' t' : '' }}</span>
                        </li>
                      }
                    </ul>
                  }
                  @if (plan.gates.length) {
                    <ul class="flex flex-col gap-1" aria-label="Portones con llave">
                      @for (gate of plan.gates; track gate.id) {
                        <li class="text-body flex flex-wrap items-center gap-2">
                          <app-icon name="key-round" [size]="18" class="shrink-0" />
                          <span class="grow">Portón{{ gate.keyHolder ? ' · llave: ' + gate.keyHolder : ' con llave' }}{{ gate.note ? ' · ' + gate.note : '' }}</span>
                          @if (gate.phone) {
                            <a class="text-primary min-h-touch flex items-center gap-1 font-bold" [href]="'tel:' + gate.phone"><app-icon name="phone" [size]="16" />Llamar</a>
                          }
                        </li>
                      }
                    </ul>
                  }
                  @if (plan.contacts.length) {
                    <ul class="flex flex-col gap-1" aria-label="Contactos">
                      @for (contact of plan.contacts; track contact.id) {
                        <li class="text-body flex flex-wrap items-center gap-2">
                          <app-icon name="user" [size]="18" class="shrink-0" />
                          <span class="grow">{{ contact.name }}{{ contact.role ? ' · ' + contact.role : '' }}</span>
                          @if (contact.phone) {
                            <a class="text-primary min-h-touch flex items-center gap-1 font-bold" [href]="'tel:' + contact.phone"><app-icon name="phone" [size]="16" />Llamar</a>
                          }
                        </li>
                      }
                    </ul>
                  }
                  @if (plan.evacuationRoutes.length || plan.meetingPoints.length) {
                    <p class="text-body flex items-start gap-2">
                      <app-icon name="route" [size]="18" class="mt-0.5 shrink-0" />
                      <span>{{ evacuationText(plan) }}</span>
                    </p>
                  }
                  @if (plan.notes) {
                    <p class="text-body text-muted-foreground">{{ plan.notes }}</p>
                  }
                  @if (!plan.accesses.length && !plan.gates.length && !plan.contacts.length && !plan.evacuationRoutes.length && !plan.meetingPoints.length && !plan.notes) {
                    <p class="text-body text-muted-foreground">Esta zona aún no tiene pre-plan.</p>
                  }
                } @else if (!fetch()) {
                  <p class="text-body text-muted-foreground">El pre-plan se ve en el mapa táctico.</p>
                } @else if ($failed() === zone.id) {
                  <p class="text-body text-muted-foreground">No se pudo cargar el pre-plan. Toca la zona de nuevo.</p>
                } @else {
                  <p class="text-body text-muted-foreground" role="status">Cargando el pre-plan…</p>
                }
              </div>
            }
          </article>
        }
      </section>
    }
  `,
})
export class InterfaceZonesCardComponent {
  readonly #api = inject(WildfirePrealertApi);

  readonly zones = input<readonly IncidentInterfaceZone[]>([]);
  /** El pre-plan que ya trae el mapa táctico (la tablet no puede pedir la zona). */
  readonly preplans = input<readonly Preplan[]>([]);
  /** Pedir el pre-plan al abrir la zona (central y oficial). */
  readonly fetch = input(false, { transform: booleanAttribute });
  readonly compact = input(false, { transform: booleanAttribute });

  protected readonly $open = signal<string | null>(null);
  protected readonly $failed = signal<string | null>(null);
  readonly #fetched = signal<Readonly<Record<string, Preplan>>>({});
  protected readonly $plans = computed(() => ({ ...this.#fetched(), ...Object.fromEntries(this.preplans().map((plan) => [plan.id, plan])) }) as Readonly<Record<string, Preplan>>);

  protected detail(zone: IncidentInterfaceZone): string {
    return [ZONE_KIND_LABELS[zone.kind], zone.distanceM <= 0 ? 'la emergencia está dentro' : `a ${distanceText(zone.distanceM)}`, populationText(zone)].filter(Boolean).join(' · ');
  }

  protected evacuationText(plan: Preplan): string {
    const routes = plan.evacuationRoutes.map((route) => route.name ?? 'sin nombre');
    const points = plan.meetingPoints.map((point) => point.name);
    return [routes.length ? `Evacuación: ${routes.join(', ')}` : null, points.length ? `Encuentro: ${points.join(', ')}` : null].filter(Boolean).join(' · ');
  }

  protected toggle(zone: IncidentInterfaceZone) {
    const opening = this.$open() !== zone.id;
    this.$open.set(opening ? zone.id : null);
    if (!opening || this.$plans()[zone.id] || !this.fetch()) return;
    this.$failed.set(null);
    this.#api.zone(zone.id).subscribe({
      next: (plan) => this.#fetched.update((all) => ({ ...all, [plan.id]: plan })),
      error: () => this.$failed.set(zone.id),
    });
  }
}
