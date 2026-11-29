import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AvatarComponent, ChipComponent } from 'src/ui';
import { guardPending, PERSON_TAG_LABELS, presenceLine, PRESENCE_TONE, StationPerson } from '../data-access';

const RING: Record<string, string> = {
  success: 'border-success',
  info: 'border-info',
  warning: 'border-warning',
  inactive: 'border-inactive border-dashed',
};
const TEXT: Record<string, string> = {
  success: 'text-success',
  info: 'text-info',
  warning: 'text-warning',
  inactive: 'text-muted-foreground',
};

/**
 * Persona en el marcador (lienzo-central/07): compañía, iniciales con anillo por estado, nombre, cargo y estado.
 * Es un botón: tocarla abre el PIN de esa persona.
 */
@Component({
  selector: 'button[app-person-tile]',
  imports: [AvatarComponent, ChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    class:
      'bg-card border-border rounded-card active:bg-muted hover:border-foreground focus-visible:outline-foreground flex flex-col items-center gap-1.5 border px-3 py-3.5 text-center focus-visible:outline-3 aria-pressed:border-foreground aria-pressed:border-2',
    '[attr.aria-label]': "'Marcar a ' + $person().name + '. ' + $line()",
  },
  template: `
    @let person = $person();
    <app-chip mono>{{ person.companyNumber }}ª</app-chip>
    <span class="rounded-full border-3 p-0.5" [class]="$ring()">
      <app-avatar [name]="person.name" size="l" />
    </span>
    <span class="text-body-lg font-bold" [class.text-muted-foreground]="person.state === 'OFF_DUTY'">{{ person.name }}</span>
    @if (person.tags.length) {
      <span class="flex flex-wrap justify-center gap-1">
        @for (tag of person.tags; track tag) {
          <app-chip>{{ tagLabels[tag] }}</app-chip>
        }
      </span>
    }
    <span class="text-caption mt-auto" [class]="$text()">{{ $line() }}</span>
  `,
})
export class PersonTileComponent {
  readonly $person = input.required<StationPerson>({ alias: 'person' });

  protected readonly tagLabels = PERSON_TAG_LABELS;
  protected readonly $ring = computed(() => RING[PRESENCE_TONE[this.$person().state]]);
  protected readonly $text = computed(() => (guardPending(this.$person()) ? 'text-warning' : TEXT[PRESENCE_TONE[this.$person().state]]));
  protected readonly $line = computed(() => presenceLine(this.$person()));
}
