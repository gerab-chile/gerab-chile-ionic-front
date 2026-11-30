import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent } from '../../atoms';

/** `badge`: cuántos pendientes tiene la pestaña (por ejemplo, citaciones sin responder). */
export type TabBarItem = Readonly<{ label: string; icon: string; route: string; badge?: number }>;
/** Acción del centro (por ejemplo, «Escanear»): botón redondo rojo entre las pestañas. */
export type TabBarAction = Readonly<{ label: string; icon: string }>;

/**
 * Barra de pestañas inferior del celular. Sin efecto vidrio.
 * iOS: ícono relleno y texto rojo en la activa. Android y web: píldora tonal detrás del ícono.
 * Con `center`, un botón redondo rojo al medio (la mitad de las pestañas a cada lado) que emite `centerAction`.
 */
@Component({
  selector: 'app-tab-bar',
  imports: [RouterLink, RouterLinkActive, IconComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0' },
  template: `
    <nav
      class="pb-safe bg-muted ios:bg-background ios:border-t ios:border-border flex justify-around px-1"
      aria-label="Navegación principal">
      @for (item of $left(); track item.route) {
        <ng-container *ngTemplateOutlet="tab; context: { $implicit: item }" />
      }
      @if ($center(); as center) {
        <button
          type="button"
          class="text-micro text-foreground ios:pt-1.5 ios:pb-1 ios:gap-0.5 flex min-h-touch w-19 flex-col items-center justify-center gap-1 py-2 font-bold"
          [attr.aria-label]="center.label"
          (click)="$centerAction.emit()">
          <span class="bg-primary text-primary-foreground flex size-12 items-center justify-center rounded-full active:brightness-95">
            <app-icon [name]="center.icon" [size]="26" [strokeWidth]="2" />
          </span>
          {{ center.label }}
        </button>
      }
      @for (item of $right(); track item.route) {
        <ng-container *ngTemplateOutlet="tab; context: { $implicit: item }" />
      }
    </nav>

    <ng-template #tab let-item>
      <a
        [routerLink]="item.route"
        routerLinkActive
        #rla="routerLinkActive"
        [attr.aria-current]="rla.isActive ? 'page' : null"
        class="text-micro text-muted-foreground ios:pt-1.5 ios:pb-1 ios:gap-0.5 flex min-h-touch w-19 flex-col items-center justify-center gap-1 py-3"
        [class]="rla.isActive ? 'text-foreground ios:text-accent font-bold' : ''">
        <span
          class="ios:h-auto ios:w-auto ios:bg-transparent relative flex h-8 w-16 items-center justify-center rounded-full"
          [class.bg-primary-muted]="rla.isActive"
          [class.text-primary-muted-foreground]="rla.isActive">
          <app-icon [name]="item.icon" [size]="24" [strokeWidth]="rla.isActive ? 2.4 : 1.8" />
          @if (item.badge) {
            <span class="bg-alarm text-alarm-foreground text-micro absolute -top-1 right-2 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-bold">{{ item.badge > 9 ? '9+' : item.badge }}</span>
          }
        </span>
        {{ item.label }}
        @if (item.badge) {
          <span class="sr-only">, {{ item.badge }} pendientes</span>
        }
      </a>
    </ng-template>
  `,
})
export class TabBarComponent {
  readonly $items = input.required<TabBarItem[]>({ alias: 'items' });
  readonly $center = input<TabBarAction | null>(null, { alias: 'center' });
  readonly $centerAction = output<void>({ alias: 'centerAction' });

  /** Con acción central, la mitad de las pestañas a cada lado (la izquierda se lleva la sobrante). */
  protected readonly $left = computed(() => (this.$center() ? this.$items().slice(0, Math.ceil(this.$items().length / 2)) : this.$items()));
  protected readonly $right = computed(() => (this.$center() ? this.$items().slice(Math.ceil(this.$items().length / 2)) : []));
}
