import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { VEHICLE_STATUS_LABELS } from 'src/app/modules/alerts/data-access';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { minutesUntil } from 'src/app/shared/routing';
import { ButtonComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { BoardUnit, taskText } from './command-board';

const DOTS: Record<string, string> = { ON_SCENE: 'bg-accent', EN_ROUTE: 'bg-warning', ALERTED: 'bg-warning', LEAVING_SCENE: 'bg-info' };

/**
 * «Unidades y tareas» del tablero de mando (columna izquierda de `tablet-comando-01`): cada carro con su estado, su gente
 * y su tarea. Tocar un carro abre su tarea; al que no tiene, «Asignar tarea a Q-1». Abajo, «Pedir otra unidad».
 */
@Component({
  selector: 'app-board-units',
  imports: [ButtonComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex items-baseline justify-between gap-2">
      <app-section-label>Unidades y tareas</app-section-label>
      <span class="text-body text-muted-foreground">{{ $units().length }} {{ $units().length === 1 ? 'unidad' : 'unidades' }}</span>
    </div>
    <ul class="flex flex-col gap-3">
      @for (unit of $units(); track unit.dispatchId) {
        <li class="bg-card border-border rounded-card flex flex-col gap-1.5 border p-4" [class.border-warning]="!unit.task && unit.vehicleStatus !== 'LEAVING_SCENE'">
          <button type="button" class="flex flex-col gap-1 text-left disabled:cursor-default" [disabled]="!$editable()" [attr.aria-label]="unit.vehicleCode + ': ' + text(unit.task) + ($editable() ? '. Cambiar tarea' : '')" (click)="$pick.emit(unit)">
            <span class="flex items-center gap-2">
              <span class="size-2.5 shrink-0 rounded-full" [class]="dot(unit)" aria-hidden="true"></span>
              <span class="text-body-lg font-mono font-semibold">{{ unit.vehicleCode }}</span>
              @if (unit.commandPost) {
                <span class="text-caption bg-info-muted text-info inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold"><app-icon name="flag" [size]="12" />Puesto de mando</span>
              }
              <span class="text-body text-muted-foreground ml-auto inline-flex items-center gap-1" [attr.aria-label]="unit.crewCount + ' a bordo'">
                <app-icon name="users" [size]="16" />
                {{ unit.crewCount }}
              </span>
            </span>
            <span class="text-body-lg font-bold">{{ unit.task?.label ?? 'Sin tarea' }}{{ unit.task ? '' : ' · ' + status(unit) }}</span>
            @if (detail(unit); as detail) {
              <span class="text-body text-muted-foreground">{{ detail }}</span>
            }
          </button>
          @if (!unit.task && $editable()) {
            <button app-button type="button" size="lg" variant="alarm" class="mt-1" (click)="$pick.emit(unit)">
              <app-icon name="flag" [size]="20" />
              Asignar tarea a {{ unit.vehicleCode }}
            </button>
          }
        </li>
      } @empty {
        <li class="text-body text-muted-foreground">No hay carros en esta emergencia.</li>
      }
    </ul>
    @if ($editable()) {
      <button app-button type="button" variant="tonal" size="lg" (click)="$moreUnits.emit()">
        <app-icon name="plus" [size]="20" />
        Pedir otra unidad
      </button>
    }
  `,
})
export class BoardUnitsComponent {
  readonly $units = input.required<readonly BoardUnit[]>({ alias: 'units' });
  readonly $editable = input(false, { alias: 'editable' });
  readonly $pick = output<BoardUnit>({ alias: 'pick' });
  readonly $moreUnits = output<void>({ alias: 'moreUnits' });

  protected readonly text = taskText;

  protected dot(unit: BoardUnit): string {
    return DOTS[unit.vehicleStatus] ?? 'bg-inactive';
  }

  protected status(unit: BoardUnit): string {
    return (VEHICLE_STATUS_LABELS[unit.vehicleStatus] ?? unit.vehicleStatus).toLowerCase();
  }

  /** «1er piso · sector A · desde 01:31» o, en ruta, «Llega en 3 min». */
  protected detail(unit: BoardUnit): string | null {
    if (unit.task) return [unit.task.detail, unit.task.sector ? `sector ${unit.task.sector}` : null, `desde ${clockTime(unit.task.assignedAt)}`].filter(Boolean).join(' · ');
    if (unit.vehicleStatus === 'EN_ROUTE') {
      const minutes = minutesUntil(unit.arrivalAt) ?? unit.etaMinutes;
      return minutes === null ? null : `Llega en ${minutes} min`;
    }
    return null;
  }
}
