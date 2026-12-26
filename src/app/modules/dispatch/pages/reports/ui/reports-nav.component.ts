import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { IconComponent } from 'src/ui';

/**
 * Las secciones de Informes: tiempos y emergencias (contrato 12, `reports:see`), y las revisiones post-emergencia y
 * sus tareas de mejora (contrato 39, también para quien firma el parte).
 */
@Component({
  selector: 'app-reports-nav',
  imports: [IconComponent, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav class="bg-card border-border rounded-card flex flex-col gap-1 border p-2" aria-label="Secciones de Informes">
      @for (link of $links(); track link.route) {
        <a
          class="text-body hover:bg-muted min-h-touch flex items-center gap-3 rounded-lg px-3"
          [routerLink]="link.route"
          routerLinkActive="bg-muted font-bold"
          [routerLinkActiveOptions]="{ exact: link.exact }"
          ariaCurrentWhenActive="page">
          <app-icon [name]="link.icon" [size]="20" />
          {{ link.label }}
        </a>
      }
    </nav>
  `,
})
export class ReportsNavComponent {
  readonly #whoami = inject(WhoamiService);
  protected readonly $links = computed(() => {
    const permissions = this.#whoami.$permissions();
    return [
      ...(permissions.has('reports:see') ? [{ label: 'Tiempos y emergencias', icon: 'clock', route: '/dispatch/reports', exact: true }] : []),
      { label: 'Revisiones', icon: 'clipboard-check', route: '/dispatch/reports/reviews', exact: false },
      { label: 'Tareas de mejora', icon: 'list-checks', route: '/dispatch/reports/tasks', exact: true },
      // Contrato 56: los informes de los incendios forestales.
      { label: 'Incendios forestales', icon: 'flame', route: '/dispatch/reports/wildfires', exact: false },
      // Contrato 70: los indicadores de la salud del bombero, sin nombres.
      ...(permissions.has('reports:see') ? [{ label: 'Salud del bombero', icon: 'heart-pulse', route: '/dispatch/reports/responder-health', exact: true }] : []),
    ];
  });
}
