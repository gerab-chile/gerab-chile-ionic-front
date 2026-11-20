import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { RouterLink } from '@angular/router';
import { ButtonComponent, EmptyStateComponent, HeadingComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent } from 'src/ui';
import { CompanyApi, dayAndTime, errorText, INCIDENT_RANGES, IncidentRange, MyIncident, rangeDates } from '../../data-access';
import { MyIncidentRowComponent } from '../../ui/my-incident-row.component';

const PER_PAGE = 25;

/**
 * Pestaña «Emergencias» del celular (contrato 14): las de mi compañía y las que respondí, de la más nueva a la más
 * antigua. Por defecto, los últimos 30 días (hasta un año).
 */
@Component({
  selector: 'app-incidents',
  imports: [RouterLink, HeadingComponent, SegmentedComponent, NoticeComponent, EmptyStateComponent, ListSkeletonComponent, ButtonComponent, MyIncidentRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-col gap-0.5">
      <h1 app-heading>Emergencias</h1>
      <p class="text-body text-muted-foreground">Las de tu compañía y las que respondiste.</p>
    </div>

    <app-segmented label="Período" [options]="ranges" [(value)]="$range" />

    @if ($error(); as error) {
      <app-notice [variant]="error.offline ? 'warning' : 'info'">{{ error.text }}</app-notice>
    }

    @if ($incidents(); as incidents) {
      @if (incidents.length) {
        <section class="bg-card border-border rounded-card flex flex-col border px-4 material:border-0 material:shadow-xs" aria-label="Emergencias">
          @for (incident of incidents; track incident.incidentId) {
            <a app-my-incident-row [routerLink]="['/incidents', incident.incidentId]" [incident]="incident" [attr.aria-label]="rowLabel(incident)"></a>
          }
        </section>
        @if ($hasMore()) {
          <button app-button variant="tonal" type="button" class="self-center" [disabled]="$loading()" (click)="more()">
            {{ $loading() ? 'Cargando…' : 'Ver más' }}
          </button>
        }
      } @else {
        <app-empty-state icon="siren" title="Sin emergencias en este período" description="Aquí aparecen las de tu compañía y las que respondiste." />
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando emergencias…" />
    }
  `,
})
export class IncidentsComponent {
  readonly #api = inject(CompanyApi);

  protected readonly ranges = [...INCIDENT_RANGES];
  protected readonly $range = signal<IncidentRange>('30');
  /** null mientras carga la primera página. */
  protected readonly $incidents = signal<MyIncident[] | null>(null);
  protected readonly $loading = signal(false);
  protected readonly $hasMore = signal(false);
  protected readonly $error = signal<{ text: string; offline: boolean } | null>(null);
  #page = 1;

  constructor() {
    registerPullToRefresh(() => this.#refresh());
    effect(() => {
      this.$range();
      this.#page = 1;
      this.$incidents.set(null);
      this.#load();
    });
  }

  /** «10-0 Llamado estructural, N° 43, 10 nov · 01:25». */
  protected rowLabel(incident: MyIncident): string {
    const type = incident.type ? `${incident.type.code} ${incident.type.name}` : 'Sin clave';
    return `${type}, ${incident.isDrill ? 'simulacro S-' : 'N° '}${incident.number}, ${dayAndTime(incident.receivedAt)}`;
  }

  more() {
    this.#page += 1;
    this.#load();
  }

  /** Deslizar hacia abajo: vuelve a la primera página, sin vaciar la lista mientras carga. */
  #refresh(): Promise<void> {
    this.#page = 1;
    return new Promise((done) => this.#load(done));
  }

  #load(done?: () => void) {
    const page = this.#page;
    this.$loading.set(true);
    this.$error.set(null);
    this.#api.incidents(rangeDates(Number(this.$range())), page, PER_PAGE).pipe(finalize(() => done?.())).subscribe({
      next: (result) => {
        this.$loading.set(false);
        this.$incidents.update((current) => (page === 1 ? result.data : [...(current ?? []), ...result.data]));
        this.$hasMore.set(!!result.pagination && result.pagination.page < result.pagination.totalPages);
      },
      error: (error) => {
        this.$loading.set(false);
        this.$error.set(errorText(error));
        if (page > 1) this.#page -= 1;
      },
    });
  }
}
