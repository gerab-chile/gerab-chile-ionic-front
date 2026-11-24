import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { PersonnelSummary } from './personnel';

/**
 * «Personal en zona · 7» del tablero de mando (columna derecha de `tablet-comando-01`, contrato 35): cuántos hay en
 * zona y con ERA, el último control («hace 8 min», amarillo si está atrasado), quien quedó sin confirmar y el botón
 * «Control de personal».
 */
@Component({
  selector: 'app-personnel-summary',
  imports: [ButtonComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4', role: 'region', 'aria-label': 'Personal en zona' },
  template: `
    @let summary = $summary();
    <div class="flex items-center gap-3">
      <app-section-label class="grow">Personal en zona</app-section-label>
      <span class="text-status-code font-mono">{{ summary.inZone }}</span>
    </div>
    @if (summary.withEra) {
      <span class="text-body inline-flex items-center gap-1.5"><app-icon name="gauge" [size]="16" />{{ summary.withEra }} con ERA</span>
    }
    @if (summary.missing) {
      <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold">
        <app-icon name="octagon-alert" [size]="16" />
        {{ summary.missing === 1 ? '1 persona sin confirmar' : summary.missing + ' personas sin confirmar' }}
      </span>
    }
    @if ($check(); as check) {
      <span class="text-body inline-flex items-center gap-1.5" [class]="check.overdue ? 'text-warning font-bold' : 'text-muted-foreground'">
        <app-icon [name]="check.overdue ? 'triangle-alert' : 'clock'" [size]="16" />
        {{ check.text }}
      </span>
    }
    <button app-button type="button" variant="tonal" class="mt-1" (click)="$open.emit()">
      <app-icon name="users" [size]="18" />
      Control de personal
    </button>
  `,
})
export class PersonnelSummaryComponent {
  readonly $summary = input.required<PersonnelSummary>({ alias: 'summary' });
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $open = output<void>({ alias: 'open' });

  /** «Último control 01:33 · hace 8 min», «Control atrasado 3 min» o «Primer control en 4 min». */
  protected readonly $check = computed(() => {
    const summary = this.$summary();
    const now = this.$now().getTime();
    const overdue = summary.nextDueAt ? Math.floor((now - Date.parse(summary.nextDueAt)) / 60_000) : -1;
    if (summary.lastCheckAt) {
      const ago = Math.max(0, Math.floor((now - Date.parse(summary.lastCheckAt)) / 60_000));
      return { text: `Último control ${clockTime(summary.lastCheckAt)} · hace ${ago} min${overdue > 0 ? ` · atrasado ${overdue} min` : ''}`, overdue: overdue > 0 };
    }
    if (!summary.nextDueAt) return null;
    return overdue > 0 ? { text: `Sin control · atrasado ${overdue} min`, overdue: true } : { text: `Primer control en ${Math.max(0, -overdue)} min`, overdue: false };
  });
}
