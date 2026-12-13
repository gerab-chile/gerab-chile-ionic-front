import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';
import {
  aerialTotalsText,
  credentialWarning,
  DRONE_CAMERA_LABELS,
  FLIGHT_STATUS_LABELS,
  flightLine,
  flightTrackText,
  minutesText,
  SearchAerial,
  SearchDrone,
  SearchFlight,
} from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, ChoiceChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { AerialMediaFilter } from './aerial-media-sheet.component';
import { FlightCloseMode } from './flight-close-sheet.component';

/** Cuántos vuelos se ven sin abrir «Ver todos». */
const FLIGHTS_SHOWN = 4;

/**
 * «Material aéreo» del tablero de la búsqueda (contrato 65): el resumen («34 fotos, 2 videos · 12 sin revisar»),
 * «Revisar lo siguiente», los drones de los equipos con su piloto y el aviso de la credencial, los vuelos (con su
 * recorrido o lo que informó el piloto) y el material por sector. «Despegar», «Aterrizar» y «Subir material» también
 * se hacen desde aquí: el puesto puede cargar lo del piloto desde la tarjeta del dron.
 */
@Component({
  selector: 'app-search-aerial',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let aerial = $aerial();
    <div class="flex flex-wrap items-center gap-2">
      <app-section-label id="search-aerial">Material aéreo{{ aerial ? ' · ' + totals(aerial) : '' }}</app-section-label>
      <span class="grow"></span>
      <button app-choice-chip type="button" [selected]="showOnMap()" [attr.aria-pressed]="showOnMap()" (click)="showOnMap.set(!showOnMap())">Vuelos y fotos en el mapa</button>
    </div>
    @if (aerial) {
      <div class="flex flex-wrap gap-2">
        @if ($canReview()) {
          <button app-button type="button" [variant]="aerial.totals.pending ? 'primary' : 'tonal'" (click)="queue.emit()">
            <app-icon name="scan-eye" [size]="18" />
            Revisar lo siguiente{{ aerial.totals.pending ? ' (' + aerial.totals.pending + ')' : '' }}
          </button>
        }
        @if ($canCommand() && $ownDrones().length) {
          <button app-button type="button" variant="tonal" (click)="takeoff.emit(null)">
            <app-icon name="plane-takeoff" [size]="18" />
            Despegar
          </button>
        }
        @if (aerial.totals.photos + aerial.totals.videos) {
          <button app-button type="button" variant="text" (click)="media.emit({ title: 'Todo el material aéreo' })">
            <app-icon name="images" [size]="18" />
            Ver todo
          </button>
        }
        @if ($canCommand() && !aerial.airspace.held) {
          <button app-button type="button" variant="outline" (click)="hold.emit()">
            <app-icon name="octagon-alert" [size]="18" />
            Detener vuelos
          </button>
        }
      </div>

      <!-- Los drones de los equipos -->
      @for (drone of aerial.drones; track drone.teamId) {
        <div class="border-border flex flex-col gap-0.5 border-t pt-2">
          <div class="flex flex-wrap items-center gap-2">
            <app-icon name="drone" [size]="18" class="shrink-0" />
            <b class="text-body font-mono">{{ drone.teamName }}</b>
            <span class="text-body grow">{{ droneLine(drone) }}</span>
            @if (drone.inFlight) {
              <app-chip variant="info" dot>En vuelo</app-chip>
            }
            @if (drone.tenant) {
              <app-chip variant="neutral">De {{ drone.tenant.name }}</app-chip>
            }
            @if ($canCommand() && !drone.tenant) {
              <button app-button type="button" variant="text" (click)="editDrone.emit(drone)">Datos del dron</button>
            }
          </div>
          <span class="text-caption text-muted-foreground">{{ crewLine(drone) }}</span>
          @if (credentialWarning(drone.pilotCredential); as warning) {
            <span class="text-caption text-warning flex items-center gap-1"><app-icon name="triangle-alert" [size]="14" />{{ warning }}</span>
          }
        </div>
      } @empty {
        <p class="text-body text-muted-foreground">Ningún equipo es de tipo dron. Crea uno («Tipo: Dron») para registrar sus vuelos.</p>
      }

      <!-- Los vuelos, el más nuevo primero -->
      @if (aerial.flights.length) {
        <ul class="flex flex-col" aria-label="Vuelos">
          @for (flight of $flights(); track flight.id) {
            <li class="border-border flex flex-col gap-1 border-t py-2">
              <div class="flex flex-wrap items-center gap-2">
                <app-chip [variant]="flight.status === 'IN_FLIGHT' ? 'info' : flight.status === 'ABORTED' ? 'warning' : 'neutral'" [dot]="flight.status === 'IN_FLIGHT'">{{ statusLabels[flight.status] }}</app-chip>
                <b class="text-body font-mono">{{ flight.teamName }}</b>
                <span class="text-body grow">{{ line(flight) }}</span>
              </div>
              <span class="text-caption text-muted-foreground">{{ trackText(flight) }} · {{ counts(flight) }}{{ flight.pilotName ? ' · piloto ' + flight.pilotName : '' }}{{ flight.tenant ? ' · de ' + flight.tenant.name : '' }}</span>
              @if (flight.autoClosed) {
                <span class="text-caption text-warning">Se cerró solo a los 45 min: si aterrizó a otra hora, corrígela con «Aterrizar».</span>
              }
              @if (flight.duringHold) {
                <span class="text-caption text-warning">Despegó con los vuelos detenidos.</span>
              }
              @if (flight.abortReason) {
                <span class="text-caption text-muted-foreground">Abortado: {{ flight.abortReason }}</span>
              }
              <div class="flex flex-wrap gap-x-1">
                @if ($canCommand() && !flight.tenant) {
                  @if (flight.status === 'IN_FLIGHT' || flight.autoClosed) {
                    <button app-button type="button" variant="text" (click)="closeFlight.emit({ flight, mode: 'land' })">
                      <app-icon name="plane-landing" [size]="18" />
                      Aterrizar
                    </button>
                  }
                  @if (flight.status === 'IN_FLIGHT') {
                    <button app-button type="button" variant="text" (click)="closeFlight.emit({ flight, mode: 'abort' })">Abortar</button>
                  }
                  <button app-button type="button" variant="text" (click)="upload.emit(flight)">
                    <app-icon name="upload" [size]="18" />
                    Subir material
                  </button>
                  @if (flight.status !== 'IN_FLIGHT' && flight.sectorId && flight.track.source === 'NONE') {
                    <button app-button type="button" variant="text" (click)="closeFlight.emit({ flight, mode: 'report' })">Informar lo volado</button>
                  }
                }
                @if (flight.photos + flight.videos) {
                  <button app-button type="button" variant="text" (click)="media.emit({ title: 'Vuelo de ' + flight.teamName + ' · ' + line(flight), flightId: flight.id })">Ver material</button>
                }
              </div>
            </li>
          }
        </ul>
        @if (aerial.flights.length > shown) {
          <button app-button type="button" variant="text" class="self-start" (click)="$all.set(!$all())">{{ $all() ? 'Ver menos' : 'Ver los ' + aerial.flights.length + ' vuelos' }}</button>
        }
      }

      <!-- Por sector -->
      @if (aerial.sectors.length) {
        <ul class="flex flex-col" aria-label="Material aéreo por sector">
          @for (sector of aerial.sectors; track sector.sectorId) {
            <li>
              <button type="button" class="border-border min-h-touch active:bg-muted flex w-full flex-wrap items-center gap-x-2 border-t py-1.5 text-left" (click)="media.emit({ title: 'Material aéreo de ' + sector.code, sectorId: sector.sectorId })">
                <b class="text-body font-mono">{{ sector.code }}</b>
                <span class="text-body grow">{{ sector.flights }} {{ sector.flights === 1 ? 'vuelo' : 'vuelos' }} · {{ minutes(sector.minutes) }} · {{ sector.photos }} fotos, {{ sector.videos }} videos</span>
                @if (sector.pending) {
                  <span class="text-caption text-warning font-bold">{{ sector.pending }} sin revisar</span>
                }
                @if (sector.possibleClues) {
                  <span class="text-caption text-destructive font-bold">{{ sector.possibleClues }} {{ sector.possibleClues === 1 ? 'posible indicio' : 'posibles indicios' }}</span>
                }
              </button>
            </li>
          }
        </ul>
      }

      <div class="flex flex-wrap items-center gap-2">
        <span class="text-caption text-muted-foreground grow">Revisan el puesto y la central{{ aerial.reviewers.length ? ', más ' + reviewerNames(aerial) : '' }}.</span>
        @if ($canCommand()) {
          <button app-button type="button" variant="text" (click)="reviewers.emit()">Elegir revisores</button>
        }
      </div>
      <p class="text-caption text-muted-foreground">{{ aerial.notice }}</p>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando el material aéreo…</p>
    }
  `,
})
export class SearchAerialComponent {
  readonly $aerial = input<SearchAerial | null>(null, { alias: 'aerial' });
  readonly $now = input(new Date(), { alias: 'now' });
  readonly $canCommand = input(false, { alias: 'canCommand' });
  readonly $canReview = input(false, { alias: 'canReview' });
  readonly showOnMap = model(true);
  readonly queue = output<void>();
  readonly takeoff = output<string | null>();
  readonly closeFlight = output<Readonly<{ flight: SearchFlight; mode: FlightCloseMode }>>();
  readonly upload = output<SearchFlight>();
  readonly media = output<AerialMediaFilter>();
  readonly editDrone = output<SearchDrone>();
  readonly reviewers = output<void>();
  readonly hold = output<void>();

  protected readonly shown = FLIGHTS_SHOWN;
  protected readonly statusLabels = FLIGHT_STATUS_LABELS;
  protected readonly credentialWarning = credentialWarning;
  protected readonly trackText = flightTrackText;
  protected readonly totals = (aerial: SearchAerial) => aerialTotalsText(aerial.totals);
  protected readonly minutes = minutesText;
  protected readonly $all = signal(false);
  protected readonly $ownDrones = computed(() => (this.$aerial()?.drones ?? []).filter((drone) => !drone.tenant));
  protected readonly $flights = computed(() => {
    const flights = this.$aerial()?.flights ?? [];
    return this.$all() ? flights : flights.slice(0, FLIGHTS_SHOWN);
  });

  protected line(flight: SearchFlight): string {
    return flightLine(flight, this.$now());
  }

  protected counts(flight: SearchFlight): string {
    const parts = [`${flight.photos} ${flight.photos === 1 ? 'foto' : 'fotos'}`, `${flight.videos} ${flight.videos === 1 ? 'video' : 'videos'}`];
    if (flight.pending) parts.push(`${flight.pending} sin revisar`);
    return parts.join(' · ');
  }

  protected droneLine(drone: SearchDrone): string {
    if (!drone.configured) return 'Sin datos del dron todavía';
    return [drone.model, drone.registration, DRONE_CAMERA_LABELS[drone.camera]].filter(Boolean).join(' · ');
  }

  protected crewLine(drone: SearchDrone): string {
    const pilot = drone.pilot?.name ?? 'sin piloto';
    return `Piloto: ${pilot}${drone.configured ? '' : ' (el jefe del equipo)'}${drone.observer ? ' · Observador: ' + (drone.observer.name ?? 'invitado') : ''}`;
  }

  protected reviewerNames(aerial: SearchAerial): string {
    return aerial.reviewers.map((reviewer) => reviewer.name).join(', ');
  }
}
