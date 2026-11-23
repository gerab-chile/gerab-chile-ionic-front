import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AedMarkComponent, AedMarkState, IconComponent, SectionLabelComponent } from '../../atoms';

export type NearbyAed = Readonly<{
  id: string;
  name: string;
  locationDetail: string | null;
  access: 'PUBLIC' | 'RESTRICTED';
  /** `true` abierto (o a toda hora), `false` cerrado ahora, `null` sin horario. */
  openNow: boolean | null;
  status: 'AVAILABLE' | 'OUT_OF_SERVICE' | 'UNKNOWN';
  contactPhone: string | null;
  distanceMeters: number;
}>;
export type NearbyAeds = Readonly<{ radiusMeters: number; aeds: readonly NearbyAed[]; nearestOutside: NearbyAed | null }>;

/** La marca de un DEA según si se puede usar ahora. */
export function aedMarkState(aed: Readonly<{ status: NearbyAed['status']; openNow: boolean | null }>): AedMarkState {
  if (aed.status === 'OUT_OF_SERVICE') return 'OUT';
  return aed.openNow === false ? 'CLOSED' : 'OPEN';
}

/** «Abierto ahora», «Cerrado ahora» u «Horario no informado». */
export function aedOpenText(openNow: boolean | null): string {
  if (openNow === null) return 'Horario no informado';
  return openNow ? 'Abierto ahora' : 'Cerrado ahora';
}

/**
 * Desfibriladores cercanos a la emergencia (contrato 31), en la tarjeta de ataque debajo de los grifos: «Farmacia Cruz
 * Verde a 120 m · Abierto ahora · Junto a la caja». Cada uno con su marca y el texto de si se puede usar ahora. Sin DEA
 * en el radio, lo dice y muestra el más cercano. `phone` suma el teléfono del lugar (la central se lo dice a quien
 * llama). Con `actionable`, cada fila es un botón (`picked`) para marcarlo fuera de servicio. `null` no muestra nada.
 */
@Component({
  selector: 'app-nearby-aeds',
  imports: [NgTemplateOutlet, AedMarkComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'empty:hidden' },
  template: `
    @if ($nearby(); as nearby) {
      <section class="flex flex-col gap-2" aria-labelledby="nearby-aeds-title">
        <h2 id="nearby-aeds-title"><app-section-label>Desfibriladores (DEA)</app-section-label></h2>
        <ul class="flex flex-col gap-1">
          @for (aed of nearby.aeds; track aed.id) {
            <li><ng-container *ngTemplateOutlet="row; context: { $implicit: aed }" /></li>
          } @empty {
            <li class="text-body text-muted-foreground flex items-center gap-2 py-1">
              <app-icon name="info" [size]="18" />
              Sin DEA a menos de {{ distance(nearby.radiusMeters) }}.
            </li>
            @if (nearby.nearestOutside; as nearest) {
              <li><ng-container *ngTemplateOutlet="row; context: { $implicit: nearest }" /></li>
            }
          }
        </ul>
      </section>
    }

    <ng-template #row let-aed>
      @if ($actionable()) {
        <button type="button" class="min-h-touch active:bg-muted -mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-1.5 text-left" [attr.aria-label]="label(aed) + '. Cambiar su estado'" (click)="$picked.emit(aed.id)">
          <ng-container *ngTemplateOutlet="content; context: { $implicit: aed }" />
          <app-icon name="chevron-right" [size]="18" class="text-muted-foreground self-center" />
        </button>
      } @else {
        <div class="flex items-start gap-3 py-1.5" [attr.aria-label]="label(aed)">
          <ng-container *ngTemplateOutlet="content; context: { $implicit: aed }" />
        </div>
      }
    </ng-template>

    <ng-template #content let-aed>
      <app-aed-mark class="pt-0.5" [state]="state(aed)" [size]="$compact() ? 20 : 24" />
      <span class="flex min-w-0 grow flex-col" aria-hidden="true">
        <span class="font-bold" [class]="$compact() ? 'text-body' : 'text-body-lg'">{{ aed.name }} a {{ distance(aed.distanceMeters) }}</span>
        <span class="text-muted-foreground" [class]="$compact() ? 'text-caption' : 'text-body'">{{ detail(aed) }}</span>
        @if ($phone() && aed.contactPhone) {
          <span class="text-body flex items-center gap-1.5"><app-icon name="phone" [size]="16" /><span class="font-mono">{{ aed.contactPhone }}</span></span>
        }
      </span>
    </ng-template>
  `,
})
export class NearbyAedsComponent {
  readonly $nearby = input.required<NearbyAeds | null>({ alias: 'nearby' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $actionable = input(false, { alias: 'actionable', transform: booleanAttribute });
  readonly $phone = input(false, { alias: 'phone', transform: booleanAttribute });
  readonly $picked = output<string>({ alias: 'picked' });

  protected readonly state = aedMarkState;

  protected distance(meters: number): string {
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`;
  }

  protected detail(aed: NearbyAed): string {
    const parts = [aedOpenText(aed.openNow)];
    if (aed.access === 'RESTRICTED') parts.push('hay que pedirlo');
    if (aed.status === 'UNKNOWN') parts.push('sin revisar');
    if (aed.locationDetail) parts.push(aed.locationDetail);
    return parts.join(' · ');
  }

  protected label(aed: NearbyAed): string {
    return `Desfibrilador ${aed.name} a ${this.distance(aed.distanceMeters)}, ${this.detail(aed)}${this.$phone() && aed.contactPhone ? `, teléfono ${aed.contactPhone}` : ''}`;
  }
}
