import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import {
  airspaceText,
  clock,
  credentialWarning,
  DRONE_CAMERA_LABELS,
  flightLine,
  flightMinutes,
  flightTrackText,
  minutesText,
  MySearchAerial,
  SearchDrone,
  SearchFlight,
  SearchSector,
} from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { AerialUploadsComponent } from './aerial-uploads.component';
import { FlightCloseMode, FlightCloseSheetComponent } from './flight-close-sheet.component';
import { FlightSheetComponent, FlightTeamOption } from './flight-sheet.component';

/**
 * El dron en «Mi búsqueda» (contrato 65), para el piloto y el observador: «Despegar», el vuelo en el aire con
 * «Aterrizar» y «Abortar», y después «Subir material» (fotos, video y registro) o «Informar lo volado». Con «Detener
 * vuelos» la franja roja va arriba; esa franja también la ven los jefes de los otros equipos en terreno.
 */
@Component({
  selector: 'app-my-aerial',
  imports: [AerialUploadsComponent, ButtonComponent, ChipComponent, FlightCloseSheetComponent, FlightSheetComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let aerial = $aerial();
    @if (aerial.airspace.held) {
      <app-notice variant="critical" icon="octagon-alert">
        <b>{{ airspaceText(aerial.airspace) }}.</b>
        {{ aerial.drone ? 'Aterriza o aléjate y mantente bajo hasta que el puesto reanude los vuelos.' : 'Hay una aeronave tripulada en la zona.' }}
      </app-notice>
    }
    @if (aerial.drone; as drone) {
      <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-4" aria-labelledby="my-drone">
        <h2 id="my-drone" class="flex items-center gap-2">
          <app-icon name="drone" [size]="20" />
          <app-section-label>Dron · {{ drone.teamName }}</app-section-label>
        </h2>
        <p class="text-body">{{ droneLine(drone) }}</p>
        <p class="text-caption text-muted-foreground">Piloto: {{ drone.pilot?.name ?? 'sin piloto' }}{{ drone.observer ? ' · Observador: ' + (drone.observer.name ?? 'invitado') : '' }}</p>
        @if (credentialWarning(drone.pilotCredential); as warning) {
          <p class="text-caption text-warning flex items-center gap-1"><app-icon name="triangle-alert" [size]="14" />{{ warning }}</p>
        }

        @if ($inFlight(); as flight) {
          <app-notice variant="info" icon="drone">En vuelo desde las {{ clock(flight.takeoffAt) }} · {{ flight.sectorCode ?? 'reconocimiento general' }} · {{ flight.altitudeMeters }} m · {{ minutes(flight) }}</app-notice>
          <div class="grid grid-cols-2 gap-2">
            <button app-button type="button" size="lg" (click)="openClose(flight, 'land')">
              <app-icon name="plane-landing" [size]="20" />
              Aterrizar
            </button>
            <button app-button type="button" size="lg" variant="tonal" (click)="openClose(flight, 'abort')">Abortar</button>
          </div>
        } @else if (!$checkedOut()) {
          <button app-button type="button" size="xl" [variant]="aerial.airspace.held ? 'tonal' : 'primary'" (click)="$sheet.set('flight')">
            <app-icon name="plane-takeoff" [size]="24" />
            Despegar
          </button>
        }
        <p class="text-caption text-muted-foreground">{{ drone.notice }}</p>
      </section>

      @if (aerial.flights.length) {
        <section class="flex flex-col gap-2" aria-labelledby="my-flights">
          <h2 id="my-flights"><app-section-label>Vuelos del equipo · {{ aerial.flights.length }}</app-section-label></h2>
          @for (flight of aerial.flights; track flight.id) {
            <div class="bg-card border-border rounded-card flex flex-col gap-1.5 border p-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body grow">{{ line(flight) }}</span>
                @if (flight.status === 'IN_FLIGHT') {
                  <app-chip variant="info" dot>En vuelo</app-chip>
                } @else if (flight.status === 'ABORTED') {
                  <app-chip variant="warning">Abortado</app-chip>
                }
              </div>
              <span class="text-caption text-muted-foreground">{{ trackText(flight) }} · {{ flight.photos }} fotos · {{ flight.videos }} videos</span>
              @if (flight.autoClosed) {
                <span class="text-caption text-warning">Se cerró solo a los 45 min. Si aterrizaste a otra hora, corrígela.</span>
              }
              <div class="flex flex-wrap gap-x-1">
                @if (flight.autoClosed) {
                  <button app-button type="button" variant="text" (click)="openClose(flight, 'land')">Corregir la hora</button>
                }
                @if (flight.status !== 'IN_FLIGHT' && flight.sectorId && flight.track.source === 'NONE') {
                  <button app-button type="button" variant="text" (click)="openClose(flight, 'report')">Informar lo volado</button>
                }
              </div>
              <app-aerial-uploads [incidentId]="$incidentId()" [flightId]="flight.id" [pending]="aerial.pendingUploads" (finished)="changed.emit()" />
            </div>
          }
        </section>
      }
    }

    <app-flight-sheet [open]="$sheet() === 'flight'" [incidentId]="$incidentId()" [teams]="$teams()" [sectors]="$sectors()" [airspace]="aerial.airspace" (saved)="flightSaved($event)" (dismiss)="$sheet.set(null)" />
    <app-flight-close-sheet [open]="$sheet() === 'close'" [incidentId]="$incidentId()" [flight]="$closing()" [mode]="$closeMode()" (saved)="closed($event)" (dismiss)="$sheet.set(null)" />
  `,
})
export class MyAerialComponent {
  readonly #toast = inject(ToastService);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $aerial = input.required<MySearchAerial>({ alias: 'aerial' });
  readonly $sectors = input<readonly SearchSector[]>([], { alias: 'sectors' });
  /** El sector del equipo, para despegar con ese elegido. */
  readonly $sectorId = input<string | null>(null, { alias: 'sectorId' });
  readonly $checkedOut = input(false, { alias: 'checkedOut' });
  readonly $now = input(new Date(), { alias: 'now' });
  readonly changed = output<void>();

  protected readonly airspaceText = airspaceText;
  protected readonly credentialWarning = credentialWarning;
  protected readonly clock = clock;
  protected readonly trackText = flightTrackText;
  protected readonly $sheet = signal<'flight' | 'close' | null>(null);
  protected readonly $closing = signal<SearchFlight | null>(null);
  protected readonly $closeMode = signal<FlightCloseMode>('land');
  protected readonly $inFlight = computed(() => this.$aerial().flights.find((flight) => flight.status === 'IN_FLIGHT') ?? null);
  protected readonly $teams = computed<FlightTeamOption[]>(() => {
    const drone = this.$aerial().drone;
    if (!drone) return [];
    const last = this.$aerial().flights[0];
    return [{ id: drone.teamId, name: drone.teamName, sectorId: this.$sectorId(), camera: drone.camera, altitude: last?.altitudeMeters ?? null, notice: drone.notice }];
  });

  protected droneLine(drone: SearchDrone): string {
    return drone.configured ? [drone.model, drone.registration, DRONE_CAMERA_LABELS[drone.camera]].filter(Boolean).join(' · ') : 'Sin datos del dron: pídeselos al puesto.';
  }

  protected line(flight: SearchFlight): string {
    return flightLine(flight, this.$now());
  }

  protected minutes(flight: SearchFlight): string {
    return minutesText(flightMinutes(flight, this.$now()));
  }

  protected openClose(flight: SearchFlight, mode: FlightCloseMode) {
    this.$closing.set(flight);
    this.$closeMode.set(mode);
    this.$sheet.set('close');
  }

  protected flightSaved(flight: SearchFlight) {
    this.$sheet.set(null);
    this.#toast.show(flight.status === 'IN_FLIGHT' ? 'Despegue registrado. Mantén la línea de vista.' : 'Vuelo guardado. Sube su registro y su material.', 'success');
    this.changed.emit();
  }

  protected closed(flight: SearchFlight) {
    const mode = this.$closeMode();
    this.$sheet.set(null);
    this.#toast.show(mode === 'abort' ? 'Vuelo abortado.' : mode === 'report' ? 'Guardado: lo informaste sin registro.' : `Aterrizaje registrado (${clock(flight.landedAt)}). Sube el registro y el material.`, 'success');
    this.changed.emit();
  }
}
