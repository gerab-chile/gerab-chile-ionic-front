import { inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Observable, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { CheckInCode, TaskForce } from './task-force';
import { TaskForceApi } from './task-force.api';

const POLL_MS = 30_000;

/**
 * La fuerza de tarea de una emergencia con sesión (contrato 53): se pide al abrir y con cada `task-force.updated`,
 * `task-force.check-in` o `command-board.updated` de la sala `incident:<id>`. Se provee en la pantalla y se conecta con
 * `connect(id)`. `$fetchedAt` es la hora de la lectura: las horas en terreno siguen corriendo desde ahí.
 */
@Injectable()
export class TaskForceStore {
  readonly #api = inject(TaskForceApi);
  readonly #incidentId = signal<string | null>(null);
  readonly #reload = new Subject<void>();
  readonly $taskForce = signal<TaskForce | null>(null);
  readonly $fetchedAt = signal(Date.now());
  readonly $failed = signal(false);

  constructor() {
    const ticks = inject(RealtimeService).watch({
      rooms: () => [this.#incidentId() ? `incident:${this.#incidentId()}` : ''],
      types: ['task-force.updated', 'task-force.check-in', 'command-board.updated', 'dispatch.status-changed', 'attendance.changed', 'wildfire.updated'],
      pollMs: POLL_MS,
    });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  connect(incidentId: string) {
    if (incidentId === this.#incidentId()) return;
    this.#incidentId.set(incidentId);
    this.$taskForce.set(null);
    this.#reload.next();
  }

  refresh() {
    this.#reload.next();
  }

  /** Lo que piden los botones de la vista: crear o cambiar el código, cerrarlo. */
  checkIn(action: 'create' | 'close'): Observable<unknown> {
    return action === 'create' ? this.createCheckIn() : this.closeCheckIn();
  }

  unitPage(unitId: string, open: boolean): Observable<unknown> {
    return open ? this.createUnitPage(unitId) : this.closeUnitPage(unitId);
  }

  createCheckIn(): Observable<CheckInCode> {
    return this.#api.createCheckIn(this.#id()).pipe(tap((checkIn) => this.$taskForce.update((taskForce) => taskForce && { ...taskForce, checkIn })));
  }

  closeCheckIn(): Observable<void> {
    return this.#api.closeCheckIn(this.#id()).pipe(tap(() => this.$taskForce.update((taskForce) => taskForce && { ...taskForce, checkIn: null })));
  }

  createUnitPage(unitId: string): Observable<string> {
    return this.#api.createUnitPage(this.#id(), unitId).pipe(tap((pageUrl) => this.#patchUnit(unitId, pageUrl)));
  }

  closeUnitPage(unitId: string): Observable<void> {
    return this.#api.closeUnitPage(this.#id(), unitId).pipe(tap(() => this.#patchUnit(unitId, null)));
  }

  #patchUnit(unitId: string, pageUrl: string | null) {
    this.$taskForce.update((taskForce) => taskForce && { ...taskForce, externalUnits: taskForce.externalUnits.map((unit) => (unit.id === unitId ? { ...unit, pageUrl } : unit)) });
  }

  #id(): string {
    const id = this.#incidentId();
    if (!id) throw new Error('TaskForceStore sin emergencia');
    return id;
  }

  #load(): Observable<unknown> {
    const id = this.#incidentId();
    if (!id) return EMPTY;
    return this.#api.get(id).pipe(
      tap((taskForce) => {
        if (taskForce.incidentId !== this.#incidentId()) return;
        this.$taskForce.set(taskForce);
        this.$fetchedAt.set(Date.now());
        this.$failed.set(false);
      }),
      catchError(() => {
        this.$failed.set(!this.$taskForce());
        return EMPTY;
      }),
    );
  }
}
