import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, interval, startWith, switchMap } from 'rxjs';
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
    interval(REFRESH_MS)
      .pipe(
        startWith(0),
        switchMap(() =>
          this.#api.station().pipe(
            catchError((error) => {
              this.$error.set(errorText(error));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((station) => {
        this.$error.set(null);
        this.$station.set(station);
      });
  }

  /** «1ª Compañía», «1ª y 2ª Compañías». */
  protected companies(numbers: readonly number[]): string {
    return numbers.map((number) => `${number}ª`).join(' y ') + (numbers.length === 1 ? ' Compañía' : ' Compañías');
  }
}
