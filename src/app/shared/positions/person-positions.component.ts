import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { PersonPosition, PersonPositions, shortDay } from './positions';

/**
 * Los cargos de una persona (contrato 47): los vigentes, con «Subrogante» y su período; los que empiezan pronto; y el
 * historial a pedido («Capitán de la 1ª · 2024 a 2026»). En «Mis cargos» del perfil y en la hoja de servicios.
 */
@Component({
  selector: 'app-person-positions',
  imports: [ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4' },
  template: `
    @let positions = $positions();
    <div class="flex items-center gap-2">
      <app-icon name="shield-check" [size]="20" class="text-muted-foreground" />
      <app-section-label class="grow">{{ $self() ? 'Mis cargos' : 'Cargos' }}</app-section-label>
    </div>
    @for (position of positions.current; track position.assignmentId) {
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-body min-w-0 grow"><b>{{ label(position) }}</b></span>
        @if (position.acting) {
          <app-chip variant="warning"><app-icon name="user-check" [size]="14" />Subrogante</app-chip>
        }
        <span class="text-caption text-muted-foreground w-full">{{ period(position) }}{{ position.reason ? ' · ' + position.reason : '' }}</span>
      </div>
    } @empty {
      <span class="text-body text-muted-foreground">{{ $self() ? 'No tienes cargos vigentes.' : 'Sin cargos vigentes.' }}</span>
    }
    @if (positions.upcoming.length) {
      <span class="text-caption text-muted-foreground mt-1 font-bold">Próximos</span>
      @for (position of positions.upcoming; track position.assignmentId) {
        <span class="text-body">{{ label(position) }}{{ position.acting ? ' (subrogante)' : '' }} · {{ period(position) }}</span>
      }
    }
    @if (positions.history.length) {
      <button app-button type="button" variant="text" class="self-start" [attr.aria-expanded]="$open()" (click)="$open.set(!$open())">
        <app-icon [name]="$open() ? 'chevron-down' : 'chevron-right'" [size]="18" />
        Historial · {{ positions.history.length }}
      </button>
      @if ($open()) {
        @for (position of $history(); track position.assignmentId) {
          <span class="text-caption text-muted-foreground">{{ label(position) }}{{ position.acting ? ' (subrogante)' : '' }} · {{ period(position) }}</span>
        }
      }
    }
  `,
})
export class PersonPositionsComponent {
  readonly $positions = input.required<PersonPositions>({ alias: 'positions' });
  readonly $self = input(false, { alias: 'self', transform: booleanAttribute });

  protected readonly $open = signal(false);
  protected readonly $history = computed(() => [...this.$positions().history].sort((a, b) => b.from.localeCompare(a.from)));

  /** «Capitán · 1ª Compañía». */
  protected label(position: PersonPosition): string {
    return position.companyNumber ? `${position.name} · ${position.companyNumber}ª Compañía` : position.name;
  }

  protected period(position: PersonPosition): string {
    return position.to ? `${shortDay(position.from)} al ${shortDay(position.to)}` : `desde el ${shortDay(position.from)}`;
  }
}
