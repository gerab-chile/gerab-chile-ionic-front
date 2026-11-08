import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonComponent, HeadingComponent, IconComponent } from 'src/ui';
import { MyAlert } from 'src/app/modules/alerts/data-access';

/**
 * Preaviso «Posible salida» (contrato 08): la central todavía toma el llamado. Sin respuestas: solo prepararse.
 * Si la central da la alarma, esta tarjeta se reemplaza por la emergencia en curso.
 */
@Component({
  selector: 'app-pre-alert-card',
  imports: [ButtonComponent, HeadingComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-alarm text-alarm-foreground rounded-card flex flex-col gap-2 p-4', role: 'region', 'aria-label': 'Posible salida' },
  template: `
    @let alert = $alert();
    <span class="text-micro flex items-center gap-2 font-bold tracking-wide uppercase">
      <app-icon name="triangle-alert" [size]="16" />
      Posible salida · {{ alert.company.number }}ª Cía
    </span>
    <div class="flex flex-wrap items-baseline gap-x-2.5">
      @if (alert.incident.type) {
        <span app-heading level="card-title" class="whitespace-nowrap">{{ alert.incident.type.code }}</span>
      }
      <h2 app-heading level="card-title">{{ alert.incident.type?.name ?? 'Emergencia en evaluación' }}</h2>
    </div>
    <p class="text-body">{{ alert.incident.address.label ?? 'Dirección por confirmar' }}</p>
    <p class="text-body font-bold">Prepárate: si la central da la alarma, te llegará con sonido.</p>
    <button app-button variant="outline" type="button" class="self-start" (click)="$view.emit()">Ver</button>
  `,
})
export class PreAlertCardComponent {
  readonly $alert = input.required<MyAlert>({ alias: 'alert' });
  readonly $view = output<void>({ alias: 'view' });
}
