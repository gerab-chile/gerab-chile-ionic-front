import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HYDRANT_STATUS_TEXT, HydrantMarkComponent, HydrantMarkStatus, IconComponent, SectionLabelComponent } from '../../atoms';

export type NearbyHydrant = Readonly<{ id: string; code: string; status: HydrantMarkStatus; statusNote: string | null; lastInspectedOn: string | null; distanceMeters: number }>;
export type NearbyHydrants = Readonly<{ radiusMeters: number; hydrants: readonly NearbyHydrant[]; nearestOutside: NearbyHydrant | null }>;

/**
 * Grifos cercanos a la emergencia (contrato 20): la tarjeta de ataque del mockup `tablet-carro-02` («Grifo G-114 a
 * 40 m · Presión OK · revisado 12/09»), encima de las primeras medidas. Cada grifo con su forma y el texto de su estado.
 * Sin grifos en el radio, lo dice y muestra el más cercano con su distancia. Con `actionable`, cada fila es un botón
 * (`picked`) para cambiar su estado. `null` (emergencia sin ubicación) no muestra nada.
 */
@Component({
  selector: 'app-nearby-hydrants',
  imports: [NgTemplateOutlet, HydrantMarkComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'empty:hidden' },
  template: `
    @if ($nearby(); as nearby) {
      <section class="flex flex-col gap-2" aria-labelledby="nearby-hydrants-title">
        <h2 id="nearby-hydrants-title"><app-section-label>Grifos cercanos</app-section-label></h2>
        <ul class="flex flex-col gap-1">
          @for (hydrant of nearby.hydrants; track hydrant.id) {
            <li><ng-container *ngTemplateOutlet="row; context: { $implicit: hydrant }" /></li>
          } @empty {
            <li class="text-body text-muted-foreground flex items-center gap-2 py-1">
              <app-icon name="info" [size]="18" />
              Sin grifos a menos de {{ distance(nearby.radiusMeters) }}.
            </li>
            @if (nearby.nearestOutside; as nearest) {
              <li><ng-container *ngTemplateOutlet="row; context: { $implicit: nearest }" /></li>
            }
          }
        </ul>
      </section>
    }

    <ng-template #row let-hydrant>
      @if ($actionable()) {
        <button type="button" class="min-h-touch active:bg-muted -mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-1.5 text-left" [attr.aria-label]="label(hydrant) + '. Cambiar su estado'" (click)="$picked.emit(hydrant.id)">
          <ng-container *ngTemplateOutlet="content; context: { $implicit: hydrant }" />
          <app-icon name="chevron-right" [size]="18" class="text-muted-foreground self-center" />
        </button>
      } @else {
        <div class="flex items-start gap-3 py-1.5" [attr.aria-label]="label(hydrant)">
          <ng-container *ngTemplateOutlet="content; context: { $implicit: hydrant }" />
        </div>
      }
    </ng-template>

    <ng-template #content let-hydrant>
      <app-hydrant-mark class="pt-0.5" [status]="hydrant.status" [size]="$compact() ? 20 : 24" />
      <span class="flex min-w-0 grow flex-col" aria-hidden="true">
        <span class="font-bold" [class]="$compact() ? 'text-body' : 'text-body-lg'"><span class="font-mono">{{ hydrant.code }}</span> a {{ distance(hydrant.distanceMeters) }}</span>
        <span class="text-muted-foreground" [class]="$compact() ? 'text-caption' : 'text-body'">{{ detail(hydrant) }}</span>
      </span>
    </ng-template>
  `,
})
export class NearbyHydrantsComponent {
  readonly $nearby = input.required<NearbyHydrants | null>({ alias: 'nearby' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $actionable = input(false, { alias: 'actionable', transform: booleanAttribute });
  readonly $picked = output<string>({ alias: 'picked' });

  protected distance(meters: number): string {
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
  }

  protected detail(hydrant: NearbyHydrant): string {
    const parts = [HYDRANT_STATUS_TEXT[hydrant.status]];
    if (hydrant.statusNote) parts.push(hydrant.statusNote);
    if (hydrant.lastInspectedOn) {
      const [, month, day] = hydrant.lastInspectedOn.split('-');
      parts.push(`revisado ${day}/${month}`);
    }
    return parts.join(' · ');
  }

  protected label(hydrant: NearbyHydrant): string {
    return `Grifo ${hydrant.code} a ${this.distance(hydrant.distanceMeters)}, ${this.detail(hydrant)}`;
  }
}
