import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { HeadingComponent, SectionLabelComponent } from 'src/ui';
import { FACT_REASON_LABELS, IncidentFact, IncidentPriority, IncidentTypeRef, PRIORITY_LABELS } from '../../../../data-access';

/**
 * «Clasificación sugerida»: clave y nombre, por qué hechos, prioridad y alternativas.
 * La prioridad es un botón (cambiarla); «Cambiar…» abre el árbol de claves del cuerpo.
 */
@Component({
  selector: 'app-suggested-type-card',
  imports: [HeadingComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4', role: 'region', 'aria-label': 'Clasificación sugerida' },
  template: `
    <app-section-label>{{ $chosen() ? 'Clasificación elegida' : 'Clasificación sugerida' }}</app-section-label>

    @if ($type(); as type) {
      <div class="flex items-center gap-3">
        <span app-heading level="alarm-title" class="text-accent whitespace-nowrap">{{ type.code }}</span>
        <div class="flex min-w-0 grow flex-col">
          <h2 app-heading level="card-title">{{ type.name }}</h2>
          @if ($reason()) {
            <span class="text-caption text-muted-foreground">Por: {{ $reason() }}</span>
          }
        </div>
        @if ($priority(); as priority) {
          <button
            type="button"
            class="text-body min-h-touch shrink-0 rounded-full px-3.5 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            [class]="priority === 'LIFE_THREAT' || priority === 'HIGH' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'"
            [attr.aria-label]="'Prioridad ' + priorityLabel(priority) + '. Cambiar prioridad'"
            (click)="$changePriority.emit()">
            Prioridad {{ priorityLabel(priority) }}
          </button>
        }
      </div>
    } @else if ($loading()) {
      <p class="text-body text-muted-foreground" role="status">Buscando la clave…</p>
    } @else {
      <p class="text-body text-muted-foreground">Marca los hechos clave o elige la clave.</p>
    }

    <div class="flex flex-wrap gap-1.5">
      @for (alternative of $alternatives(); track alternative.id) {
        <button type="button" class="text-body min-h-touch border-border text-muted-foreground active:bg-muted rounded-full border px-3.5" (click)="$pick.emit(alternative)">
          <span class="font-mono">{{ alternative.code }}</span> {{ alternative.name }}
        </button>
      }
      <button type="button" class="text-body min-h-touch border-border text-muted-foreground active:bg-muted rounded-full border px-3.5" (click)="$changeType.emit()">Cambiar…</button>
    </div>
  `,
})
export class SuggestedTypeCardComponent {
  readonly $type = input<IncidentTypeRef | null>(null, { alias: 'type' });
  readonly $matchedFacts = input<readonly IncidentFact[]>([], { alias: 'matchedFacts' });
  readonly $priority = input<IncidentPriority | null>(null, { alias: 'priority' });
  readonly $alternatives = input<readonly IncidentTypeRef[]>([], { alias: 'alternatives' });
  /** La clave la eligió la central (no la sugirió el sistema). */
  readonly $chosen = input<boolean>(false, { alias: 'chosen' });
  readonly $loading = input<boolean>(false, { alias: 'loading' });

  readonly $pick = output<IncidentTypeRef>({ alias: 'pick' });
  readonly $changeType = output<void>({ alias: 'changeType' });
  readonly $changePriority = output<void>({ alias: 'changePriority' });

  protected readonly $reason = computed(() => this.$matchedFacts().map((fact) => FACT_REASON_LABELS[fact]).join(' + '));

  protected priorityLabel(priority: IncidentPriority): string {
    return PRIORITY_LABELS[priority].toLowerCase();
  }
}
