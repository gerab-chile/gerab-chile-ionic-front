import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, filter, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { RealtimeService } from 'src/app/core/services/realtime';
import { DispatchBoardApi, IncidentDetail } from 'src/app/modules/dispatch/data-access/dispatch-board.api';
import { OfficerApi } from 'src/app/modules/officer/data-access/officer.api';
import { coverageShapes, SearchBoard, SearchCoverage, SearchCoverageGrid, SearchCoverageWindow, SearchesApi, SearchTeamPositions } from 'src/app/shared/searches';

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

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({
      rooms: () => {
        const id = this.$incidentId();
        return id ? [`incident:${id}`] : [];
      },
      types: ['search.updated', 'incident.updated'],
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
