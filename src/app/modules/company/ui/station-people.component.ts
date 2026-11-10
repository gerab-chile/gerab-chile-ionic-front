import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AvatarComponent, ChipComponent, SectionLabelComponent } from 'src/ui';
import { clock, MyStationPerson } from '../data-access';

/** Quién marcó entrada en el cuartel ahora: nombre corto, desde qué hora y si es maquinista u oficial (sin datos sensibles). */
@Component({
  selector: 'app-station-people',
  imports: [SectionLabelComponent, AvatarComponent, ChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex min-w-0 flex-col gap-3 border p-4 material:border-0 material:shadow-xs' },
  template: `
    <h2><app-section-label>En el cuartel ahora · {{ $people().length }}</app-section-label></h2>
    <ul class="flex flex-col">
      @for (person of $people(); track person.firefighterId) {
        <li class="border-border flex min-h-touch items-center gap-3 border-t py-2">
          <app-avatar [name]="person.shortName" size="s" />
          <span class="flex min-w-0 grow flex-col">
            <span class="text-body truncate">{{ person.shortName }}</span>
            <span class="text-caption text-muted-foreground truncate">
              Desde las <span class="font-mono">{{ time(person.since) }}</span>{{ person.support ? ' · apoyo ' + person.companyNumber + 'ª' : '' }}
            </span>
          </span>
          <span class="flex shrink-0 flex-wrap justify-end gap-1">
            @if (person.isOfficer) {
              <app-chip>Oficial</app-chip>
            }
            @if (person.isDriver) {
              <app-chip variant="warning">Maquinista</app-chip>
            }
          </span>
        </li>
      } @empty {
        <li class="text-body text-muted-foreground border-border border-t pt-2.5">Nadie ha marcado entrada.</li>
      }
    </ul>
  `,
})
export class StationPeopleComponent {
  readonly $people = input.required<readonly MyStationPerson[]>({ alias: 'people' });

  protected time(since: string | null): string {
    return clock(since) || '—';
  }
}
