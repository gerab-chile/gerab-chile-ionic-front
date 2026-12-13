import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, filter, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { RealtimeService } from 'src/app/core/services/realtime';
import { DispatchBoardApi, IncidentDetail } from 'src/app/modules/dispatch/data-access/dispatch-board.api';
import { OfficerApi } from 'src/app/modules/officer/data-access/officer.api';
import { coverageShapes, flightShapes, photoMarkers, ringShapes, SearchAerial, SearchBoard, SearchSuggestions, SearchCoverage, SearchCoverageGrid, SearchCoverageWindow, SearchesApi, SearchTeamPositions } from 'src/app/shared/searches';

/** Sin conexión en vivo, el tablero se vuelve a pedir cada 15 s (casi siempre 304). */
const POLL_MS = 15_000;

/**
 * El tablero de una búsqueda (contrato 24) con su emergencia: la central lee el detalle (`GET /incidents/{id}`); el
 * oficial y quien dirige búsquedas, su panel (`command-panel`), que trae lo mismo. Se vuelve a pedir con cada
 * `search.updated` o `incident.updated` de la sala de la emergencia. Se provee en la página.
 */
@Injectable()
export class SearchBoardStore {
  readonly #searches = inject(SearchesApi);
  readonly #dispatch = inject(DispatchBoardApi);
  readonly #officer = inject(OfficerApi);
  readonly #central = inject(AccessService).can(PERMISSIONS.DISPATCH_CENTER.OPERATE);

  readonly $incidentId = signal<string | null>(null);
  readonly $board = signal<SearchBoard | null>(null);
  /** Posición y recorrido de cada equipo (contrato 25): ruta aparte, con su propio aviso en vivo. */
  readonly $positions = signal<readonly SearchTeamPositions[]>([]);
  readonly $incident = signal<IncidentDetail | null>(null);
  readonly $error = signal<'NOT_FOUND' | 'OFFLINE' | null>(null);
  readonly $canCommand = computed(() => !!this.$board()?.me.canCommand);
  /** Contrato 59: la cobertura por sector y su cuadrícula, con el rango elegido («todo» o «últimas 6 horas»). */
  readonly $window = signal<SearchCoverageWindow>('ALL');
  readonly $coverage = signal<SearchCoverage | null>(null);
  readonly $grid = signal<SearchCoverageGrid | null>(null);
  readonly $coverageShapes = computed(() => coverageShapes(this.$grid()));
  /** sectorId → su cobertura. */
  readonly $sectorCoverage = computed(() => new Map((this.$coverage()?.sectors ?? []).map((sector) => [sector.sectorId, sector])));
  /**
   * Contrato 64: «Dónde buscar». `null` mientras carga o si no corresponde (sin permiso, la búsqueda de apoyo de otro
   * cuerpo o una emergencia que no es búsqueda): entonces no se muestra.
   */
  readonly $suggestions = signal<SearchSuggestions | null>(null);
  readonly $ringShapes = computed(() => ringShapes(this.$suggestions()?.suggestions ?? []));
  /**
   * Contrato 65: el material aéreo (drones, vuelos con su recorrido, fotos con punto). `null` mientras carga o sin
   * permiso para leerlo (403): entonces no se muestra la sección.
   */
  readonly $aerial = signal<SearchAerial | null>(null);
  readonly $aerialDenied = signal(false);
  readonly $flightShapes = computed(() => flightShapes(this.$aerial()?.flights ?? []));
  readonly $photoMarkers = computed(() => photoMarkers(this.$aerial()?.photoPoints ?? []));
  /** «Detener vuelos»: lo más nuevo entre el tablero y el material (llegan por avisos distintos). */
  readonly $airspace = computed(() => this.$aerial()?.airspace ?? this.$board()?.aerial.airspace ?? null);

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.updated', 'incident.updated', 'search.airspace.updated'],
      pollMs: POLL_MS,
    });
    const positionTicks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.positions.updated'],
      pollMs: 60_000,
    });
    toObservable(this.$incidentId)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) => positionTicks.pipe(switchMap(() => this.#searches.teamPositions(id).pipe(catchError(() => EMPTY))))),
        takeUntilDestroyed(),
      )
      .subscribe((positions) => this.$positions.set(positions));
    // Contrato 59: se calcula en el servidor como mucho una vez por minuto y avisa con `search.coverage.updated`.
    const coverageTicks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.coverage.updated'],
      pollMs: 60_000,
    });
    combineLatest([toObservable(this.$incidentId), toObservable(this.$window)])
      .pipe(
        filter((pair): pair is [string, SearchCoverageWindow] => !!pair[0]),
        switchMap(([id, window]) =>
          coverageTicks.pipe(
            switchMap(() =>
              forkJoin({ coverage: this.#searches.coverage(id, window), grid: this.#searches.coverageGrid(id, window) }).pipe(
                // Sin permiso o sin señal: queda lo último.
                catchError(() => EMPTY),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ coverage, grid }) => {
        this.$coverage.set(coverage);
        this.$grid.set(grid);
      });
    // Contrato 64: se recalcula en el servidor como mucho una vez por minuto y avisa con `search.suggestion.updated`.
    const suggestionTicks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.suggestion.updated'],
      pollMs: 60_000,
    });
    toObservable(this.$incidentId)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) =>
          suggestionTicks.pipe(
            switchMap(() =>
              this.#searches.suggestions(id).pipe(
                catchError((error) => {
                  // 403, 404, 409 (apoyo) o 422 (no es búsqueda): no se muestra. Sin señal: queda lo último.
                  if (error?.status >= 400 && error?.status < 500) this.$suggestions.set(null);
                  return EMPTY;
                }),
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((suggestions) => this.$suggestions.set(suggestions));
    // Contrato 65: como mucho un aviso cada 5 s; «Detener vuelos» llega al instante.
    const aerialTicks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.aerial.updated', 'search.airspace.updated'],
      pollMs: 60_000,
    });
    toObservable(this.$incidentId)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) => aerialTicks.pipe(switchMap(() => this.#loadAerial(id)))),
        takeUntilDestroyed(),
      )
      .subscribe();
    toObservable(this.$incidentId)
      .pipe(
        filter((id): id is string => !!id),
        switchMap((id) => ticks.pipe(switchMap(() => this.#load(id)))),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  refresh() {
    const id = this.$incidentId();
    if (id) this.#load(id).subscribe();
  }

  /** Después de cambiar el punto de partida o decidir: se vuelve a leer la sugerencia sin esperar el aviso. */
  refreshSuggestions() {
    const id = this.$incidentId();
    if (id) this.#searches.suggestions(id).pipe(catchError(() => EMPTY)).subscribe((suggestions) => this.$suggestions.set(suggestions));
  }

  /** Después de despegar, aterrizar, subir o revisar: el material y el tablero, sin esperar el aviso. */
  refreshAerial() {
    const id = this.$incidentId();
    if (!id) return;
    this.#loadAerial(id).subscribe();
    this.#load(id).subscribe();
  }

  #loadAerial(id: string): Observable<void> {
    return this.#searches.aerial(id).pipe(
      map((aerial) => {
        if (this.$incidentId() !== id) return;
        this.$aerial.set(aerial);
        this.$aerialDenied.set(false);
      }),
      catchError((error) => {
        // 403 (sin permiso), 404 o 422 (no es búsqueda): no se muestra. Sin señal: queda lo último.
        if (error?.status >= 400 && error?.status < 500) {
          this.$aerial.set(null);
          this.$aerialDenied.set(true);
        }
        return EMPTY;
      }),
    );
  }

  #load(id: string): Observable<void> {
    const incident$: Observable<IncidentDetail | null> = (this.#central ? this.#dispatch.incident(id) : this.#officer.panel(id).pipe(map((panel) => panel.incident as IncidentDetail))).pipe(
      catchError(() => of(this.$incident())),
    );
    return forkJoin({ board: this.#searches.board(id), incident: incident$ }).pipe(
      map(({ board, incident }) => {
        if (this.$incidentId() !== id) return;
        this.$board.set(board);
        this.$incident.set(incident);
        this.$error.set(null);
      }),
      catchError((error) => {
        this.$error.set(error?.status === 404 || error?.status === 403 ? 'NOT_FOUND' : 'OFFLINE');
        return EMPTY;
      }),
    );
  }
}
