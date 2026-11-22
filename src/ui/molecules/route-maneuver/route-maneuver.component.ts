import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../../atoms';

export type RouteManeuverAction =
  | 'DEPART'
  | 'ARRIVE'
  | 'CONTINUE'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'SLIGHT_LEFT'
  | 'SLIGHT_RIGHT'
  | 'SHARP_LEFT'
  | 'SHARP_RIGHT'
  | 'U_TURN'
  | 'KEEP_LEFT'
  | 'KEEP_RIGHT'
  | 'ROUNDABOUT'
  | 'EXIT'
  | 'OTHER';

const ICONS: Record<RouteManeuverAction, string> = {
  DEPART: 'arrow-up',
  ARRIVE: 'flag',
  CONTINUE: 'arrow-up',
  TURN_LEFT: 'corner-up-left',
  TURN_RIGHT: 'corner-up-right',
  SLIGHT_LEFT: 'arrow-up-left',
  SLIGHT_RIGHT: 'arrow-up-right',
  SHARP_LEFT: 'corner-up-left',
  SHARP_RIGHT: 'corner-up-right',
  U_TURN: 'undo-2',
  KEEP_LEFT: 'arrow-up-left',
  KEEP_RIGHT: 'arrow-up-right',
  ROUNDABOUT: 'rotate-ccw',
  EXIT: 'arrow-up-right',
  OTHER: 'navigation',
};

/**
 * Próxima indicación de la ruta sobre el mapa de la tablet en ruta (contrato 30, mockup `tablet-carro-02`): «300 m ·
 * Gira a la derecha en [CALLE A]». La indicación llega en español desde el backend; la distancia la calcula la tablet
 * con su GPS. Es solo una ayuda: la navegación completa sigue en Waze.
 */
@Component({
  selector: 'app-route-maneuver',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-info-muted text-foreground border-info rounded-card flex items-center gap-4 border px-5 py-3 shadow', role: 'status' },
  template: `
    <app-icon class="text-info" [name]="$icon()" [size]="36" [strokeWidth]="2.4" />
    <span class="flex min-w-0 flex-col">
      <span class="text-card-title font-mono">{{ $distance() }}</span>
      <span class="text-body-lg font-bold">{{ $instruction() }}</span>
    </span>
  `,
})
export class RouteManeuverComponent {
  readonly $action = input.required<RouteManeuverAction>({ alias: 'action' });
  readonly $instruction = input.required<string>({ alias: 'instruction' });
  readonly $distanceMeters = input.required<number>({ alias: 'distanceMeters' });

  protected readonly $icon = computed(() => ICONS[this.$action()] ?? 'navigation');
  protected readonly $distance = computed(() => {
    const meters = this.$distanceMeters();
    if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
    return `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
  });
}
