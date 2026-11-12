import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, firstValueFrom, switchMap, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { EmptyStateComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent } from 'src/ui';
import { CompanyApi, errorText, MyStation } from '../../data-access';
import { StationPeopleComponent } from '../../ui/station-people.component';
import { StationVehiclesComponent } from '../../ui/station-vehicles.component';

const REFRESH_MS = 30_000;

/**
 * Pestaña «Cuartel» del celular (contrato 14): quién está ahora en mi cuartel (también los de otra compañía, si es
 * compartido) y si cada carro puede salir. Se consulta cada 30 s con ETag.
 */
@Component({
  selector: 'app-station',
  imports: [HeadingComponent, NoticeComponent, EmptyStateComponent, ListSkeletonComponent, StationVehiclesComponent, StationPeopleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @4xl:grid-cols-2' },
  template: `
    @let station = $station();
    <div class="col-span-full flex flex-col gap-0.5">
      <h1 app-heading>Cuartel</h1>
      @if (station?.station; as ref) {
        <p class="text-body text-muted-foreground">{{ ref.name }} · {{ companies(ref.companyNumbers) }}</p>
      }
    </div>

    @if ($error(); as error) {
      <app-notice class="col-span-full" [variant]="error.offline ? 'warning' : 'info'">{{ error.text }}</app-notice>
    }

    @if (station) {
      @if (station.station) {
        <app-station-vehicles [vehicles]="station.vehicles" />
        <app-station-people [people]="station.present" />
      } @else {
        <app-empty-state class="col-span-full" icon="landmark" title="Tu compañía no tiene cuartel asignado" description="Pídele a tu cuerpo que lo registre en «Cuarteles»." />
      }
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="4" label="Cargando el cuartel…" />
    }
  `,
})
export class StationComponent {
  readonly #api = inject(CompanyApi);

  protected readonly $station = signal<MyStation | null>(null);
  protected readonly $error = signal<{ text: string; offline: boolean } | null>(null);

  constructor() {
    // Contrato 17: la sala de mi compañía avisa marcas y carros; sin conexión, cada 30 s como antes.
    if (!this.#api.$companyId()) this.#api.company().subscribe({ error: () => undefined });
    inject(RealtimeService)
      .watch({ rooms: () => [this.#api.$companyId() ? `company:${this.#api.$companyId()}` : ''], pollMs: REFRESH_MS })
      .pipe(
        switchMap(() => this.#load()),
        takeUntilDestroyed(),
      )
      .subscribe();
    registerPullToRefresh(() => firstValueFrom(this.#load(), { defaultValue: null }));
  }

  #load() {
    return this.#api.station().pipe(
      tap((station) => {
        this.$error.set(null);
        this.$station.set(station);
      }),
      catchError((error) => {
        this.$error.set(errorText(error));
        return EMPTY;
      }),
    );
  }

  /** «1ª Compañía», «1ª y 2ª Compañías». */
  protected companies(numbers: readonly number[]): string {
    return numbers.map((number) => `${number}ª`).join(' y ') + (numbers.length === 1 ? ' Compañía' : ' Compañías');
  }
}
