import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { VehicleLogsApi } from 'src/app/modules/dispatch/data-access/vehicle-logs.api';
import { VehicleLogDetailComponent } from 'src/app/modules/dispatch/pages/vehicle-logs/ui/vehicle-log-detail.component';
import { reviewError, VehicleLogReview, VehicleLogReviewComponent } from 'src/app/modules/dispatch/pages/vehicle-logs/ui/vehicle-log-review.component';
import { ButtonComponent, HeadingComponent, NoticeComponent, ToastService, TopBarComponent, SKELETONS} from 'src/ui';

/**
 * Validar una bitácora desde el celular del oficial (contrato 11): el mismo detalle que ve la central (Material mayor ›
 * Bitácoras) con «Aprobar» y «Devolver con observaciones». Devuelta, la tripulación la ve por cerrar en la tablet.
 */
@Component({
  selector: 'app-officer-vehicle-log',
  imports: [...SKELETONS, ButtonComponent, HeadingComponent, NoticeComponent, TopBarComponent, VehicleLogDetailComponent, VehicleLogReviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    @let draft = $draft();
    <app-top-bar [title]="draft ? 'Bitácora ' + draft.vehicleCode : 'Bitácora'" backLabel="Panel" (back)="back()" />

    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-3.5 pb-8">
        @if (draft) {
          <div class="flex flex-col">
            <h2 app-heading level="card-title"><span class="font-mono">{{ draft.vehicleCode }}</span> · Emergencia N° {{ draft.incidentNumber }}</h2>
            @if (draft.incidentType; as type) {
              <p class="text-body text-muted-foreground">{{ type.code }} · {{ type.name }}</p>
            }
          </div>
          @if (draft.vehicleLog; as log) {
            <section class="bg-card border-border rounded-card flex flex-col gap-4 border p-4">
              <app-vehicle-log-detail [draft]="draft" [log]="log" />
            </section>
            @if (log.status === 'PENDING_VALIDATION') {
              <app-vehicle-log-review stacked [logId]="log.id" [saving]="$saving()" [error]="$error()" (reviewed)="review(log.id, draft.vehicleCode, $event)" />
            }
          } @else {
            <app-notice variant="info">{{ draft.vehicleCode }} todavía no cierra su bitácora. Se cierra en la tablet del carro o en la central.</app-notice>
          }
        } @else if (draftResource.error()) {
          <app-notice variant="critical">No pudimos cargar la bitácora. Vuelve a intentarlo.</app-notice>
          <button app-button variant="tonal" type="button" class="self-start" (click)="draftResource.reload()">Reintentar</button>
        } @else {
          <app-skeleton size="xs" class="w-2/3" />
          <div class="bg-card border-border rounded-card border p-4"><app-list-skeleton [rows]="7" label="Cargando la bitácora…" /></div>
        }
      </div>
    </div>
  `,
})
export class OfficerVehicleLogComponent {
  readonly #api = inject(VehicleLogsApi);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #toast = inject(ToastService);

  readonly dispatchId = input.required<string>();

  protected readonly draftResource = rxResource({ params: () => this.dispatchId(), stream: ({ params }) => this.#api.draft(params) });
  protected readonly $draft = computed(() => (this.draftResource.hasValue() ? this.draftResource.value() : null));
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  readonly #id = crypto.randomUUID();

  back() {
    void this.#router.navigate(['../..'], { relativeTo: this.#route });
  }

  review(vehicleLogId: string, vehicleCode: string, review: VehicleLogReview) {
    this.$saving.set(true);
    this.$error.set(null);
    const request =
      review.action === 'approve'
        ? this.#api.approve(vehicleLogId, { id: this.#id, ...(review.note ? { note: review.note } : {}) })
        : this.#api.returnLog(vehicleLogId, { id: this.#id, reason: review.reason });
    request.subscribe({
      next: () => {
        this.$saving.set(false);
        this.#toast.show(review.action === 'approve' ? `Bitácora de ${vehicleCode} aprobada.` : `Bitácora de ${vehicleCode} devuelta. La tripulación la ve en la tablet.`, 'success');
        this.back();
      },
      error: (error) => {
        this.$saving.set(false);
        const { text, taken } = reviewError(error);
        this.$error.set(text);
        if (taken) this.draftResource.reload();
      },
    });
  }
}
