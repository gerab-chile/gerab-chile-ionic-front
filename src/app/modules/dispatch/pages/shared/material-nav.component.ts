import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessService, MATERIAL_ACCESS } from 'src/app/core/permissions';
import { ButtonComponent } from 'src/ui';

type Section = 'fleet' | 'logs' | 'equipment';

const SECTIONS: readonly Readonly<{ key: Section; label: string; link: string; access: readonly string[] }>[] = [
  { key: 'fleet', label: 'Flota', link: '/dispatch/material/fleet', access: MATERIAL_ACCESS.FLEET },
  { key: 'logs', label: 'Bitácoras', link: '/dispatch/material/logs', access: MATERIAL_ACCESS.LOGS },
  { key: 'equipment', label: 'Material', link: '/dispatch/material/equipment', access: MATERIAL_ACCESS.EQUIPMENT },
];

/** Secciones de Material mayor: la flota con su hoja de vida, las bitácoras y el material. Solo las que el cargo puede ver. */
@Component({
  selector: 'app-material-nav',
  imports: [ButtonComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap gap-2' },
  template: `
    <nav class="flex flex-wrap gap-2" aria-label="Material mayor">
      @for (section of $sections(); track section.key) {
        <a app-button [variant]="$active() === section.key ? 'tonal' : 'text'" [routerLink]="section.link" [attr.aria-current]="$active() === section.key ? 'page' : null">{{ section.label }}</a>
      }
    </nav>
  `,
})
export class MaterialNavComponent {
  readonly #access = inject(AccessService);
  readonly $active = input.required<Section>({ alias: 'active' });
  protected readonly $sections = computed(() => SECTIONS.filter((section) => this.#access.can(section.access)));
}
