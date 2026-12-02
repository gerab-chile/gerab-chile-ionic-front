import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import { nearestAeds } from 'src/app/shared/aeds';
import { nearestHydrants } from 'src/app/shared/hydrants';
import { ButtonComponent, HeadingComponent, IconComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, PinPadComponent, SectionLabelComponent } from 'src/ui';
import { clockTime, presenceLabel, QualifiedDriver, UnitAeds, UnitHydrants, UnitStore, VehicleTabletApi, VehicleTabletState } from '../data-access';
import { UnitMapComponent } from './unit-map.component';

/**
 * En reposo · ¿Quién conduce? (`ingreso/tablet-03-quien-conduce`): los maquinistas habilitados para el carro con su
 * presencia del marcador; quien conduce toca su nombre y escribe su PIN (contrato 10, decisión 3). Dura hasta el cambio
 * de guardia. Abajo, las bitácoras que quedaron por cerrar, con salida libre las emergencias activas, y el mapa con los
 * grifos del cuerpo y los más cercanos al carro (contrato 20: los grifos se ven siempre, también sin señal).
 */
@Component({
  selector: 'app-unit-rest',
  imports: [ButtonComponent, HeadingComponent, IconComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, PinPadComponent, RouterLink, SectionLabelComponent, UnitMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-h-full gap-5 lg:grid-cols-[1fr_30rem]' },
  template: `
    @let state = $state();
    <section class="flex flex-col gap-4" aria-labelledby="driver-title">
      <div class="flex flex-col gap-1">
        <h1 app-heading level="alarm-title" id="driver-title">¿Quién conduce {{ state.vehicle.code }} {{ $shift() }}?</h1>
        <p class="text-body-lg text-muted-foreground">Maquinistas habilitados para {{ state.vehicle.code }}, según el marcador del cuartel.</p>
      </div>

      @if (state.vehicle.status === 'OUT_OF_SERVICE') {
        <app-notice variant="warning" icon="truck" title="Fuera de servicio">{{ state.vehicle.outOfServiceReason ?? 'Sin motivo informado.' }}</app-notice>
      }

      <ul class="flex flex-col gap-3">
        @for (person of $drivers(); track person.firefighterId) {
          @let assigned = state.driver?.firefighterId === person.firefighterId;
          @let picked = $picked()?.firefighterId === person.firefighterId;
          <li>
            <button
              type="button"
              class="rounded-card flex min-h-24 w-full items-center gap-4 border-2 px-5 text-left"
              [class]="assigned || picked ? 'border-success bg-success-muted' : 'border-border bg-card'"
              [attr.aria-pressed]="picked"
              (click)="pick(person)">
              <span class="text-card-title flex size-16 shrink-0 items-center justify-center rounded-full font-bold" [class]="assigned ? 'bg-success text-background' : 'bg-muted'" aria-hidden="true">
                {{ person.initials }}
              </span>
              <span class="flex min-w-0 grow flex-col">
                <span class="text-card-title truncate font-bold">{{ person.name }}</span>
                <span class="text-body-lg text-muted-foreground">{{ assigned ? 'Conduce hasta ' + clock(state.driver!.validUntil) : presence(person) }}</span>
              </span>
              @if (assigned) {
                <span class="bg-success text-background flex size-11 shrink-0 items-center justify-center rounded-full"><app-icon name="check" [size]="24" [strokeWidth]="3" /><span class="sr-only">A cargo de conducir</span></span>
              }
            </button>
          </li>
        } @empty {
          <li><app-notice variant="warning" icon="truck">No hay maquinistas habilitados para {{ state.vehicle.code }}. Se habilitan en el paso «Carros» de la configuración.</app-notice></li>
        }
      </ul>

      @if (state.pendingCloses.length) {
        <section class="flex flex-col gap-2" aria-labelledby="pending-title">
          <h2 id="pending-title"><app-section-label>Bitácoras por cerrar</app-section-label></h2>
          @for (close of state.pendingCloses; track close.dispatchId) {
            <a app-button variant="tonal" size="lg" class="justify-between!" [routerLink]="['/unit/close', close.dispatchId]">
              <span class="flex flex-col items-start">
                <span>Emergencia N° {{ close.incidentNumber }}{{ close.returnedAt ? ' · volvió ' + clock(close.returnedAt) : '' }}</span>
                @if (close.returnedReason) {
                  <span class="text-body text-warning font-normal">Devuelta por el oficial: «{{ close.returnedReason }}»</span>
                }
              </span>
              <span class="flex items-center gap-1">Cerrar <app-icon name="chevron-right" [size]="20" /></span>
            </a>
          }
        </section>
      }

      @if (state.equipment.length) {
        @let missing = $missingEquipment();
        <a app-button variant="tonal" size="lg" class="justify-between!" routerLink="/unit/equipment">
          <span class="flex items-center gap-2">
            <app-icon name="package" [size]="22" />
            Material del carro
          </span>
          <span class="flex items-center gap-1" [class.text-warning]="missing">{{ missing ? missing + ' con unidades no disponibles' : 'Todo disponible' }} <app-icon name="chevron-right" [size]="20" /></span>
        </a>
      }

      @if (state.dispatchMode === 'SELF_DISPATCH') {
        <a app-button variant="alarm" size="xl" routerLink="/unit/incidents">
          <app-icon name="siren" [size]="24" />
          Emergencias activas · salida libre
        </a>
      }

      <section class="flex min-h-80 flex-1 flex-col gap-3" aria-label="Grifos y desfibriladores cerca del carro">
        <app-unit-map class="min-h-72 flex-1" label="Mapa de grifos y desfibriladores" [vehicle]="$position()" [vehicleCode]="state.vehicle.code" />
        <app-nearby-hydrants actionable compact [nearby]="$nearby()" (picked)="catalog.select($event)" />
        <app-nearby-aeds actionable compact [nearby]="$nearbyAeds()" (picked)="aedCatalog.select($event)" />
      </section>
      <p class="text-body text-muted-foreground flex items-center gap-2">
        <app-icon name="info" [size]="20" />
        Sin maquinista asignado, la tablet igual recibe las alarmas.
      </p>
    </section>

    <aside class="bg-card border-border rounded-card flex flex-col items-center justify-center gap-4 border p-6">
      @if ($picked(); as picked) {
        <p class="text-body-lg font-bold" id="pin-title">PIN de {{ picked.name }}</p>
        <app-pin-pad action="Confirmar" [busy]="$saving()" (entered)="confirm($event)" (dismiss)="$picked.set(null)" />
        @if ($error()) {
          <app-notice variant="critical" class="w-full">{{ $error() }}</app-notice>
        }
        <button app-button type="button" variant="outline" full (click)="$picked.set(null)">Cancelar</button>
      } @else if (state.driver; as driver) {
        <app-icon name="truck" [size]="48" class="text-success" />
        <p class="text-card-title text-center font-bold">{{ driver.name }} conduce {{ state.vehicle.code }}</p>
        <p class="text-body-lg text-muted-foreground text-center">Hasta el cambio de guardia ({{ clock(driver.validUntil) }}) o hasta que otro maquinista tome el carro.</p>
        <button app-button type="button" variant="tonal" [loading]="$saving()" (click)="release()">Dejar el carro sin maquinista</button>
      } @else {
        <app-icon name="user" [size]="48" class="text-muted-foreground" />
        <p class="text-card-title text-center font-bold">Toca tu nombre</p>
        <p class="text-body-lg text-muted-foreground text-center">Luego escribe tu PIN de marcaje. Quedas a cargo de conducir hasta el cambio de guardia.</p>
      }
    </aside>
  `,
})
export class UnitRestComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #store = inject(UnitStore);
  readonly $state = input.required<VehicleTabletState>({ alias: 'state' });

  protected readonly catalog = inject(UnitHydrants);
  protected readonly $position = this.#store.$position;
  /** Calculados en el equipo con la lista guardada: en reposo no hay emergencia que los traiga. */
  protected readonly $nearby = computed(() => {
    const position = this.$position();
    return position && this.catalog.$hydrants().length ? nearestHydrants(this.catalog.$hydrants(), position) : null;
  });
  protected readonly aedCatalog = inject(UnitAeds);
  readonly #minute = computed(() => Math.floor(this.#store.$now().getTime() / 60_000));
  protected readonly $nearbyAeds = computed(() => {
    const position = this.$position();
    const aeds = this.aedCatalog.$aeds();
    return position && aeds.length ? nearestAeds(aeds, position, this.aedCatalog.$timeZone(), new Date(this.#minute() * 60_000)) : null;
  });
  protected readonly clock = clockTime;
  protected readonly $picked = signal<QualifiedDriver | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  private readonly pinPad = viewChild(PinPadComponent);

  /** Primero quienes están en el cuartel. */
  /** Elementos del material con alguna unidad no disponible (por recargar, a lavado…). */
  protected readonly $missingEquipment = computed(() => this.$state().equipment.filter((item) => item.unavailableQuantity > 0).length);
  protected readonly $drivers = computed(() => [...this.$state().drivers].sort((a, b) => Number(b.state === 'AT_STATION') - Number(a.state === 'AT_STATION')));
  protected readonly $shift = computed(() => {
    const hour = this.#store.$now().getHours();
    return hour >= 20 || hour < 8 ? 'esta noche' : 'hoy';
  });

  protected presence(person: QualifiedDriver): string {
    return presenceLabel(person.state, person.since ? clockTime(person.since) : null);
  }

  protected pick(person: QualifiedDriver) {
    if (this.$state().driver?.firefighterId === person.firefighterId) return;
    this.$error.set(null);
    this.$picked.set(person);
  }

  protected confirm(pin: string) {
    const picked = this.$picked();
    if (!picked) return;
    this.$saving.set(true);
    this.#api.setDriver(picked.firefighterId, pin).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$picked.set(null);
        this.#store.refresh();
      },
      error: (error) => {
        this.$saving.set(false);
        this.pinPad()?.clear();
        this.$error.set(pinError(error));
      },
    });
  }

  protected release() {
    this.$saving.set(true);
    this.#api.releaseDriver().subscribe({
      next: () => {
        this.$saving.set(false);
        this.#store.refresh();
      },
      error: () => this.$saving.set(false),
    });
  }
}

function pinError(error: unknown): string {
  const { code, details, status } = readApiError(error);
  switch (code) {
    case 'INVALID_PIN': {
      const left = Number(details['remainingAttempts']);
      return Number.isFinite(left) ? `PIN incorrecto. Te quedan ${left} intentos.` : 'PIN incorrecto.';
    }
    case 'PIN_LOCKED':
      return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
    case 'PIN_NOT_SET':
      return 'Todavía no tienes PIN. Créalo en la app, en Mi perfil.';
    case 'DRIVER_NOT_QUALIFIED':
      return 'No tienes habilitación vigente para este carro.';
    default:
      return status === 0 ? 'No hay conexión. Vuelve a intentarlo.' : 'No se pudo asignar. Vuelve a intentarlo.';
  }
}
