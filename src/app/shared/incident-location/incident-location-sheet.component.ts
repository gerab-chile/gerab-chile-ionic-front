import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, of } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { autocompleteAddress, findAddressPlace, updateIncidentAddress } from 'src/app/core/api/operations/functions';
import { AddressCandidateResponseDto, IncidentDetailResponseDto, IncidentLocationSource } from 'src/app/core/api/operations/models';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapComponent, MapMarker, MapPoint, NoticeComponent, ToastService } from 'src/ui';
import { environment } from 'src/environments/environment';

/** Lo que la hoja necesita de la emergencia (el detalle de la central o el del panel del oficial). */
export type IncidentLocationTarget = Readonly<{
  id: string;
  label: string | null;
  reference: string | null;
  communeId: number | null;
  location: MapPoint | null;
  locationSource: IncidentLocationSource | null;
}>;

export function locationTargetOf(incident: Readonly<IncidentDetailResponseDto>): IncidentLocationTarget {
  return {
    id: incident.id,
    label: incident.address.label,
    reference: incident.address.reference ?? incident.reference,
    communeId: incident.address.communeId ?? incident.communeId,
    location: incident.location,
    locationSource: incident.address.locationSource,
  };
}

/** «Corregida 14:31 · J. Pérez» cuando la dirección cambió después de crear la emergencia (contrato 41). */
export function addressChangedText(address: Readonly<{ changedAt: string | null; changedBy: string | null }>): string | null {
  if (!address.changedAt) return null;
  const clock = new Date(address.changedAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `Corregida ${clock}${address.changedBy ? ' · ' + address.changedBy : ''}`;
}

export function locationErrorText(code: string | null, status: number): string {
  switch (code) {
    case 'ADDRESS_REQUIRED':
      return 'Escribe la dirección o marca el punto en el mapa.';
    case 'LOCATION_OUTSIDE_CHILE':
      return 'Ese punto está fuera de Chile.';
    case 'NOT_COMMANDER':
      return 'Solo quien tiene el mando (7-0) puede corregir la ubicación.';
    case 'INCIDENT_CLOSED':
      return 'La emergencia está cerrada: la ubicación ya no se cambia.';
    case 'STALE_UPDATE':
      return 'Otra persona cambió la ubicación recién. Cierra la hoja, revisa la nueva y vuelve a intentar.';
  }
  if (status === 403) return 'Solo la central o quien tiene el mando puede cambiar la ubicación.';
  if (status === 404) return 'Esta emergencia no existe o es de otro cuerpo.';
  if (status === 400) return 'Revisa los datos: hay un texto muy largo o falta algo.';
  if (status === 0 || status === -1) return 'No hay conexión. Intenta de nuevo cuando vuelva la señal.';
  return 'No pudimos guardar la ubicación. Intenta de nuevo.';
}

/**
 * «Ubicación de la emergencia» (contrato 41): la dirección con el autocompletado, el punto en el mapa (tocar marca o
 * mueve el punto) y la referencia, más una nota del porqué para la bitácora. La usan la central, el oficial a cargo y la
 * tablet de mando (con su sesión: el `OperationsApi` de la ruta). Escribir la dirección no borra el punto; elegir una
 * del autocompletado lo mueve. Sin punto, se avisa antes de guardar.
 */
@Component({
  selector: 'app-incident-location-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" title="Ubicación de la emergencia" description="Corrige la dirección o marca el punto. Los carros en camino reciben la nueva." (dismiss)="$dismiss.emit()">
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Dirección" for="location-label">
          <input
            app-input
            id="location-label"
            maxlength="300"
            autocomplete="off"
            enterkeyhint="done"
            placeholder="Calle y número, comuna"
            [value]="$label()"
            (input)="typeLabel($any($event.target).value)" />
        </app-field>
        @if ($options().length) {
          <ul class="-mt-2 flex flex-col gap-1" aria-label="Direcciones encontradas">
            @for (option of $options(); track option.id) {
              <li>
                <button type="button" class="hover:bg-muted min-h-touch flex w-full items-center gap-2 rounded-lg px-3 text-left" (click)="pick(option)">
                  <app-icon name="map-pin" [size]="18" class="text-muted-foreground" />
                  <span class="grow">{{ option.label }}</span>
                  @if (option.corrected) {
                    <span class="text-caption text-muted-foreground">corregida por el cuerpo</span>
                  }
                </button>
              </li>
            }
          </ul>
        }

        <div class="flex flex-col gap-2">
          <span class="text-body font-bold">Punto en el mapa</span>
          @if ($target()) {
            <app-map [fullscreen]="false"
              class="rounded-card border-border h-72 border"
              label="Mapa para marcar la ubicación"
              [tilesUrl]="tilesUrl"
              [dark]="$dark()"
              [center]="$center()"
              [zoom]="16"
              [fit]="false"
              [markers]="$markers()"
              [focus]="$point()"
              [pickable]="true"
              (pick)="mark($event)" />
          }
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-caption text-muted-foreground grow">
              {{ $point() ? ($source() === 'MAP' ? 'Marcado en el mapa.' : 'Punto de la dirección.') + ' Toca el mapa para moverlo.' : 'Toca el mapa para marcar el punto.' }}
            </span>
            @if ($point()) {
              <button app-button type="button" variant="text" (click)="clearPoint()">Quitar el punto</button>
            }
          </div>
        </div>

        <app-field label="Referencia" for="location-reference">
          <input app-input id="location-reference" maxlength="300" autocomplete="off" placeholder="Casa interior, block, color del portón…" [value]="$reference()" (input)="$reference.set($any($event.target).value)" />
        </app-field>
        <app-field label="Por qué cambia (opcional)" for="location-note" hint="Queda en la bitácora interna.">
          <input app-input id="location-note" maxlength="500" autocomplete="off" placeholder="Por ejemplo: era en el pasaje de atrás" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>

        @if (!$point()) {
          <app-notice variant="warning" icon="map-pin-off">La emergencia quedará sin punto en el mapa: no habrá carros cercanos, grifos, DEA ni rutas.</app-notice>
        }
        @if ($problem()) {
          <app-notice variant="critical">{{ $problem() }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Volver</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">{{ $point() ? 'Guardar ubicación' : 'Guardar sin punto' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class IncidentLocationSheetComponent {
  /** Inyectado aquí (no en un servicio raíz): en la tablet de mando usa el cliente de la ruta, con la sesión del oficial. */
  readonly #api = inject(OperationsApi);
  readonly #toast = inject(ToastService);
  readonly #theme = inject(ThemeService);

  /** La emergencia a corregir; `null` cierra la hoja. */
  readonly $target = input<IncidentLocationTarget | null>(null, { alias: 'target' });
  /** Dónde centrar el mapa si la emergencia no tiene punto (los cuarteles del cuerpo). */
  readonly $near = input<MapPoint | null>(null, { alias: 'near' });
  readonly $saved = output<IncidentDetailResponseDto>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');

  protected readonly $label = signal('');
  protected readonly $reference = signal('');
  protected readonly $note = signal('');
  protected readonly $point = signal<MapPoint | null>(null);
  protected readonly $source = signal<IncidentLocationSource>('MAP');
  protected readonly $communeId = signal<number | null>(null);
  protected readonly $placeId = signal<string | null>(null);
  /** Escrita o movida a mano: el backend la guarda en las direcciones corregidas del cuerpo. */
  protected readonly $corrected = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $problem = signal<string | null>(null);
  /** El texto que se buscó por última vez al elegir: no se vuelve a buscar. */
  readonly #picked = signal<string | null>(null);

  protected readonly $center = computed<MapPoint>(() => this.$point() ?? this.$target()?.location ?? this.$near() ?? environment.mapDefaultCenter);
  protected readonly $markers = computed<MapMarker[]>(() => {
    const point = this.$point();
    return point ? [{ id: 'location', kind: 'incident', point, label: '', title: 'Ubicación de la emergencia', tone: 'alarm', selected: true }] : [];
  });

  readonly #query = toSignal(
    toObservable(computed(() => {
      const text = this.$label().trim();
      return text === this.#picked() ? '' : text;
    })).pipe(debounceTime(300), distinctUntilChanged()),
    { initialValue: '' },
  );
  readonly #search = rxResource({
    params: () => this.#query(),
    stream: ({ params }) =>
      params.length >= 3
        ? this.#api.invoke(autocompleteAddress, { q: params, lat: this.$point()?.lat, lng: this.$point()?.lng }).pipe(
            map((result) => result.results),
            catchError(() => of<AddressCandidateResponseDto[]>([])),
          )
        : of<AddressCandidateResponseDto[]>([]),
  });
  protected readonly $options = computed(() => (this.#query() ? (this.#search.value() ?? []) : []));

  constructor() {
    effect(() => {
      const target = this.$target();
      if (!target) return;
      untracked(() => {
        this.$label.set(target.label ?? '');
        this.$reference.set(target.reference ?? '');
        this.$note.set('');
        this.$point.set(target.location);
        this.$source.set(target.locationSource ?? 'GEOCODING');
        this.$communeId.set(target.communeId);
        this.$placeId.set(null);
        this.$corrected.set(false);
        this.$problem.set(null);
        this.#picked.set(target.label?.trim() ?? null);
      });
    });
  }

  protected typeLabel(value: string) {
    this.$label.set(value);
    this.$placeId.set(null);
    this.$corrected.set(true);
    this.$problem.set(null);
  }

  protected pick(option: AddressCandidateResponseDto) {
    this.#picked.set(option.label.trim());
    this.$label.set(option.label);
    this.$communeId.set(option.communeId);
    this.$placeId.set(option.id);
    this.$corrected.set(option.corrected);
    this.$problem.set(null);
    if (option.location) {
      this.$point.set(option.location);
      this.$source.set('GEOCODING');
      return;
    }
    this.#api.invoke(findAddressPlace, { id: option.id }).subscribe({
      next: (place) => {
        if (this.$placeId() !== option.id || !place.location) return;
        this.$point.set(place.location);
        this.$source.set('GEOCODING');
      },
      error: () => this.$problem.set('No encontramos el punto de esa dirección. Márcalo en el mapa.'),
    });
  }

  protected mark(point: MapPoint) {
    this.$point.set(point);
    this.$source.set('MAP');
    this.$corrected.set(true);
    this.$problem.set(null);
  }

  protected clearPoint() {
    this.$point.set(null);
  }

  protected save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    const label = this.$label().trim();
    const point = this.$point();
    if (!label && !point) {
      this.$problem.set(locationErrorText('ADDRESS_REQUIRED', 422));
      return;
    }
    this.$saving.set(true);
    this.$problem.set(null);
    this.#api
      .invoke(updateIncidentAddress, {
        id: target.id,
        body: {
          label: label || undefined,
          communeId: this.$communeId() ?? undefined,
          location: point ?? undefined,
          locationSource: point ? this.$source() : undefined,
          reference: this.$reference().trim() || undefined,
          placeId: this.$placeId() ?? undefined,
          corrected: this.$corrected() || this.$source() === 'MAP',
          note: this.$note().trim() || undefined,
          occurredAt: new Date().toISOString(),
        },
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (incident) => {
          this.#toast.show(incident.location ? 'Ubicación guardada. Los carros en camino reciben la nueva.' : 'Dirección guardada, sin punto en el mapa.', 'success');
          this.$saved.emit(incident);
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.$problem.set(locationErrorText(code, status));
        },
      });
  }
}
