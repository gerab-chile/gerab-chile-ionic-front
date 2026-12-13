import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { DispatchMutualAidResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { MutualAidView, MutualAidViewComponent } from 'src/app/shared/mutual-aid';
import { ButtonComponent, FormSheetComponent, IconComponent, NoticeComponent, ToastService } from 'src/ui';
import { VehicleTabletApi } from '../data-access';

/**
 * La tablet del carro enviado a apoyar a otro cuerpo (contrato 61): «Apoyo a Cuerpo A · Emergencia N° 211» con su
 * sector, su tarea, el canal y el mando de allá; «Ver la emergencia» abre lo que comparte ese cuerpo. Al liberarlo, lo dice.
 */
@Component({
  selector: 'app-unit-mutual-aid',
  imports: [ButtonComponent, FormSheetComponent, IconComponent, MutualAidViewComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let aid = $aid();
    <app-notice [variant]="aid.released ? 'success' : 'info'" icon="handshake" [title]="'Apoyo a ' + aid.fromTenantName + ' · Emergencia N° ' + aid.incidentNumber">
      <span class="flex flex-col gap-1">
        @if (aid.released) {
          <span><b>{{ aid.fromTenantName }} liberó a este carro.</b> Vuelve a tu cuerpo.</span>
        }
        <span>{{ line() }}</span>
        @if (aid.task; as task) {
          <span><b>Tarea:</b> {{ task.label }}{{ task.detail ? ' · ' + task.detail : '' }}</span>
        }
        @if (!aid.released) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="open()"><app-icon name="eye" [size]="20" />Ver la emergencia de {{ aid.fromTenantName }}</button>
        }
      </span>
    </app-notice>

    <app-form-sheet [open]="!!$view()" [title]="'Emergencia de ' + aid.fromTenantName" [autofocus]="false" (dismiss)="$view.set(null)">
      @if ($view(); as view) {
        <app-mutual-aid-view [view]="view" />
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" size="lg" (click)="$view.set(null)">Cerrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitMutualAidComponent {
  readonly #api = inject(VehicleTabletApi);
  readonly #toast = inject(ToastService);

  readonly $aid = input.required<Readonly<DispatchMutualAidResponseDto>>({ alias: 'aid' });

  protected readonly $view = signal<MutualAidView | null>(null);
  protected readonly $busy = signal(false);
  #etag: string | null = null;
  #last: MutualAidView | null = null;

  /** «Sector B · Norte · Canal 3 · jefe Tte. Muñoz · mando Cmdte. Soto». */
  protected line(): string {
    const aid = this.$aid();
    const sector = aid.sector;
    return [
      sector ? `Sector ${sector.code ? sector.code + ' · ' : ''}${sector.name}` : 'Sin sector todavía',
      sector?.radioChannel ?? aid.radioChannel,
      sector?.leaderName ? `jefe ${sector.leaderName}` : null,
      aid.commanderName ? `mando ${aid.commanderName}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected open() {
    this.$busy.set(true);
    this.#api.mutualAidView(this.#etag).subscribe({
      next: (result) => {
        this.$busy.set(false);
        if (result) {
          this.#etag = result.etag;
          this.#last = result.view;
        }
        if (this.#last) this.$view.set(this.#last);
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        const { status, code } = readApiError(error);
        const text = code === 'MUTUAL_AID_CLOSED' ? 'El apoyo ya terminó.' : status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : 'No se pudo abrir. Inténtalo de nuevo.';
        this.#toast.show(text, 'warning');
      },
    });
  }
}
