import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, Observable, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { TacticalMap, TacticalMark, TacticalMarkDraft, TacticalWindInput } from './tactical-map';
import { TacticalMapApi } from './tactical-map.api';

const POLL_MS = 30_000;

/**
 * El mapa táctico de una emergencia para la central y el oficial (contrato 32): se pide al abrir y con cada
 * `tactical-map.updated` de la sala `incident:<id>`. Lo guardado se ve al instante; un `409 STALE_TACTICAL_MARK` trae
 * la marca actual y la deja en su lugar. Se provee en la pantalla: `providers: [TacticalMapStore]` y `connect(id)`.
 */
@Injectable()
export class TacticalMapStore {
  readonly #api = inject(TacticalMapApi);
  readonly #incidentId = signal<string | null>(null);
  readonly $map = signal<TacticalMap | null>(null);
  /** Sin permiso o sin red al abrir: el mapa sigue sin marcas. */
  readonly $failed = signal(false);

  constructor() {
    inject(RealtimeService)
      .watch({ rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''], types: ['tactical-map.updated'], pollMs: POLL_MS })
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$map.set(null);
    this.#load().subscribe();
  }

  save(draft: TacticalMarkDraft): Observable<TacticalMark> {
    return this.#api.save(this.#id(), draft).pipe(
      tap({
        next: (mark) => this.#put(mark),
        error: (error) => {
          const { code, details } = readApiError(error);
          if (code === 'STALE_TACTICAL_MARK' && details['mark']) this.#put(details['mark'] as TacticalMark);
          if (code === 'TACTICAL_MARK_NOT_FOUND') this.#drop(draft.id);
        },
      }),
    );
  }

  remove(markId: string): Observable<void> {
    return this.#api.remove(this.#id(), markId).pipe(tap(() => this.#drop(markId)));
  }

  wind(wind: TacticalWindInput | null): Observable<unknown> {
    return this.#api.wind(this.#id(), wind).pipe(tap(() => this.#load().subscribe()));
  }

  #id(): string {
    const id = this.#incidentId();
    if (!id) throw new Error('TacticalMapStore sin emergencia');
    return id;
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((map) => {
        if (map.incidentId !== this.#incidentId()) return;
        this.$map.set(map);
        this.$failed.set(false);
      }),
      catchError(() => {
        this.$failed.set(true);
        return EMPTY;
      }),
    );
  }

  #put(mark: TacticalMark) {
    this.$map.update((map) => map && { ...map, marks: map.marks.some((item) => item.id === mark.id) ? map.marks.map((item) => (item.id === mark.id ? mark : item)) : [...map.marks, mark] });
  }

  #drop(markId: string) {
    this.$map.update((map) => map && { ...map, marks: map.marks.filter((item) => item.id !== markId) });
  }
}
