import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toAttackCard } from 'src/app/shared/premises';
import { InterfaceZonesCardComponent } from 'src/app/shared/wildfire-prealert';
import { minutesUntil } from 'src/app/shared/routing';
import { toMissingPersonCard } from 'src/app/shared/missing-persons';
import { AttackCardComponent, ToastService, DrillBannerComponent, FirstActionsComponent, IconComponent, MissingPersonCardComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, SectionLabelComponent, StatusDotComponent, StatusDotState } from 'src/ui';
import { clockTime, DISPATCH_STATUS_LABELS, TabletDispatch, UnitAeds, UnitHydrants, UnitTacticalMap, VehicleTabletApi } from '../data-access';

const DOT: Record<string, StatusDotState> = { ALERTED: 'en-route', EN_ROUTE: 'en-route', ON_SCENE: 'on-scene', LEAVING_SCENE: 'route', IN_STATION: 'available', OUT_OF_SERVICE: 'inactive' };

/** Lo que marca el mando o la central sobre la emergencia; el carro solo lo muestra (los hitos son del oficial a cargo). */
const INCIDENT_NEWS: Record<string, { text: string; variant: 'success' | 'info' }> = {
  CONTROLLED: { text: 'Emergencia controlada · informado por el mando.', variant: 'success' },
  WITHDRAWING: { text: 'El mando ordenó el retiro de las unidades.', variant: 'info' },
  OPERATIONALLY_CLOSED: { text: 'La central dio el cierre operativo de la emergencia.', variant: 'info' },
  CLOSED: { text: 'La central cerró la emergencia.', variant: 'info' },
};

/**
 * Lo que llega de la emergencia mientras el carro va o está en el lugar: su estado según el mando, los avisos críticos,
 * la persona buscada (contrato 23), los grifos cercanos (contrato 20, tocar uno cambia su estado), la ficha del lugar (contrato 30), las primeras medidas de la clave (contrato 18) y los otros carros. En ruta va completo en la columna derecha; en el lugar, `compact`, con los carros en una línea.
 */
@Component({
  selector: 'app-unit-incident-news',
  imports: [InterfaceZonesCardComponent, AttackCardComponent, DrillBannerComponent, FirstActionsComponent, IconComponent, MissingPersonCardComponent, NearbyAedsComponent, NearbyHydrantsComponent, NoticeComponent, SectionLabelComponent, StatusDotComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let dispatch = $dispatch();
    @if (dispatch.incident.isDrill) {
      <app-drill-banner [compact]="$compact()" text="Es un ejercicio: trabaja como en una emergencia real." />
    }
    @if ($news(); as news) {
      <app-notice [variant]="news.variant">{{ news.text }}</app-notice>
    }

    @for (event of dispatch.criticalEvents; track event.id) {
      <div class="border-accent bg-primary-muted rounded-card flex flex-col gap-1.5 border" [class]="$compact() ? 'p-3' : 'p-4'" role="note">
        <p class="text-label text-accent flex items-center gap-2 tracking-widest uppercase">
          <app-icon name="triangle-alert" [size]="18" />
          Crítico · {{ clock(event.occurredAt) }}
        </p>
        <p [class]="$compact() ? 'text-body' : 'text-body-lg'">{{ event.text }}</p>
      </div>
    }

    @for (person of dispatch.incident.missingPersons ?? []; track person.id) {
      <app-missing-person-card [person]="card(person)" [compact]="$compact()" />
    }

    <app-nearby-hydrants actionable [nearby]="dispatch.incident.nearbyHydrants" [compact]="$compact()" (picked)="catalog.select($event)" />

    <app-nearby-aeds actionable [nearby]="dispatch.incident.nearbyAeds" [compact]="$compact()" (picked)="aedCatalog.select($event)" />

    <app-attack-card noteAction [card]="$attackCard()" [compact]="$compact()" (addNote)="$addNote.emit()" (fileOpened)="openFile($event)" />

    <!-- Contrato 55: la zona de interfaz con su pre-plan (del mapa táctico guardado en el equipo, sin señal). -->
    <app-interface-zones-card [zones]="dispatch.incident.interfaceZones ?? []" [preplans]="$preplans()" [compact]="$compact()" />

    <app-first-actions [actions]="dispatch.incident.firstActions" [compact]="$compact()" />

    @if (dispatch.otherVehicles.length) {
      <section class="flex flex-col gap-2" aria-labelledby="other-vehicles">
        <h2 id="other-vehicles"><app-section-label>Otros carros</app-section-label></h2>
        <ul class="flex gap-x-6 gap-y-2" [class]="$compact() ? 'flex-row flex-wrap' : 'flex-col'">
          @for (other of dispatch.otherVehicles; track other.code) {
            <li class="flex items-center gap-3" [class]="$compact() ? 'text-body' : 'text-body-lg'">
              <app-status-dot [state]="dot[other.status] ?? 'inactive'" />
              <span class="font-mono" [class.w-14]="!$compact()">{{ other.code }}</span>
              <span class="text-muted-foreground">{{ statusLabels[other.status] }} · {{ eta(other) ?? clock(other.statusAt) }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class UnitIncidentNewsComponent {
  readonly $dispatch = input.required<TabletDispatch>({ alias: 'dispatch' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });

  /** «Agregar nota del lugar» (contrato 30): la abre la pantalla que contiene la hoja. */
  readonly $addNote = output<void>({ alias: 'addNote' });

  protected readonly catalog = inject(UnitHydrants);
  protected readonly aedCatalog = inject(UnitAeds);
  readonly #api = inject(VehicleTabletApi);
  readonly #tacticalMap = inject(UnitTacticalMap);
  protected readonly $preplans = computed(() => this.#tacticalMap.$map()?.interfaceZones ?? []);
  readonly #toast = inject(ToastService);
  protected readonly $attackCard = computed(() => toAttackCard(this.$dispatch().incident.attackCard));
  protected readonly clock = clockTime;
  /** Persona buscada (contrato 23): la ficha sin datos sensibles, arriba de los grifos. */
  protected readonly card = toMissingPersonCard;
  protected readonly dot = DOT;
  protected readonly statusLabels = DISPATCH_STATUS_LABELS;
  /** «2 min» de un carro en ruta, descontado desde su hora de llegada; sin ruta, la hora de su estado. */
  protected eta(other: TabletDispatch['otherVehicles'][number]): string | null {
    if (other.status !== 'EN_ROUTE' && other.status !== 'ALERTED') return null;
    const minutes = minutesUntil(other.arrivalAt) ?? other.etaMinutes;
    return minutes === null ? null : `${minutes} min`;
  }

  /** Plano o foto de la ficha: la URL firmada se pide al abrirlo (solo los de la tarjeta de esta emergencia). */
  protected openFile(fileId: string) {
    const target = window.open('', '_blank');
    firstValueFrom(this.#api.fileUrl(fileId)).then(
      ({ url }: { url: string }) => {
        if (target) target.location.href = url;
      },
      () => {
        target?.close();
        this.#toast.show('El archivo no está disponible sin conexión o ya no está en la ficha.', 'warning');
      },
    );
  }

  protected readonly $news = computed(() => INCIDENT_NEWS[this.$dispatch().incident.status] ?? null);
}
