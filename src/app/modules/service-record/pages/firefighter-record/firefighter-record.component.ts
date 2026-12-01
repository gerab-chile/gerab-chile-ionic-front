import { ChangeDetectionStrategy, Component, inject, input, numberAttribute, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, firstValueFrom, forkJoin, of, switchMap, tap } from 'rxjs';
import { PersonPositions, PersonPositionsComponent, PositionsApi } from 'src/app/shared/positions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { ServiceAct, ServiceRecord, ServiceRecordApi, serviceRecordErrorText, ServiceRecordViewComponent } from 'src/app/shared/service-record';
import { ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent } from 'src/ui';

/**
 * La hoja de servicios de un voluntario, de solo lectura, para quien lleva la asistencia de su compañía (contrato 44).
 * Fuera del alcance responde 403.
 */
@Component({
  selector: 'app-firefighter-record',
  imports: [PersonPositionsComponent, ButtonComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, RouterLink, ServiceRecordViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2' },
  template: `
    <div class="col-span-full flex flex-col gap-1">
      <a app-button variant="text" class="self-start" routerLink="/attendance">
        <app-icon name="arrow-left" [size]="20" />
        Asistencia
      </a>
      <h1 app-heading>Hoja de servicios</h1>
    </div>

    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }
    @if ($record(); as record) {
      <app-service-record-view [record]="record" [acts]="$acts()" [hasMore]="!!$cursor()" [loadingMore]="$loadingMore()" (yearChange)="$year.set($event)" (loadMore)="more()" />
      @if ($positions(); as positions) {
        <app-person-positions class="@2xl:col-span-2" [positions]="positions" />
      }
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="5" label="Cargando la hoja de servicios…" />
    }
  `,
})
export class FirefighterRecordComponent {
  readonly #api = inject(ServiceRecordApi);

  /** Ruta `:id` y `?year=` (withComponentInputBinding). */
  readonly $id = input.required<string>({ alias: 'id' });
  readonly $yearParam = input(undefined, { alias: 'year', transform: (value: unknown) => (value ? numberAttribute(value) : undefined) });

  protected readonly $year = signal(new Date().getFullYear());
  protected readonly $record = signal<ServiceRecord | null>(null);
  protected readonly $acts = signal<readonly ServiceAct[] | null>(null);
  protected readonly $cursor = signal<string | null>(null);
  protected readonly $loadingMore = signal(false);
  protected readonly $error = signal<string | null>(null);

  /** Los cargos de la persona (contrato 47). */
  protected readonly $positions = signal<PersonPositions | null>(null);
  readonly #positions = inject(PositionsApi);

  constructor() {
    toObservable(this.$yearParam)
      .pipe(takeUntilDestroyed())
      .subscribe((year) => year && this.$year.set(year));
    combineLatest([toObservable(this.$id), toObservable(this.$year)])
      .pipe(
        tap(() => this.$acts.set(null)),
        switchMap(([id, year]) => this.#load(id, year)),
        takeUntilDestroyed(),
      )
      .subscribe();
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#positions.ofFirefighter(id).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((positions) => this.$positions.set(positions));
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$id(), this.$year()), { defaultValue: null }));
  }

  protected more() {
    const cursor = this.$cursor();
    if (!cursor || this.$loadingMore()) return;
    this.$loadingMore.set(true);
    this.#api
      .firefighterActs(this.$id(), this.$year(), cursor)
      .pipe(finalize(() => this.$loadingMore.set(false)))
      .subscribe({
        next: (page) => {
          this.$acts.update((acts) => [...(acts ?? []), ...page.items]);
          this.$cursor.set(page.nextCursor);
        },
        error: (error) => this.#fail(error),
      });
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.$error.set(serviceRecordErrorText(code, status, details));
  }

  #load(id: string, year: number) {
    return forkJoin([this.#api.firefighter(id, year), this.#api.firefighterActs(id, year)]).pipe(
      tap(([record, acts]) => {
        this.$error.set(null);
        this.$record.set(record);
        this.$acts.set(acts.items);
        this.$cursor.set(acts.nextCursor);
      }),
      catchError((error) => {
        this.#fail(error);
        return EMPTY;
      }),
    );
  }
}
