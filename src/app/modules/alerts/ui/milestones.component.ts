import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from 'src/ui';

export type Milestone = Readonly<{ label: string; detail: string; state: 'done' | 'now' | 'todo' }>;

const DOT: Record<Milestone['state'], string> = {
  done: 'bg-success text-background',
  now: 'bg-card border-3 border-info',
  todo: 'bg-card border-2 border-inactive',
};

/** Hitos del voluntario en camino (celular *-04): alarma, voy en camino, llegada al cuartel, salida en carro. */
@Component({
  selector: 'app-milestones',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ol class="flex" aria-label="Hitos">
      @for (milestone of $milestones(); track milestone.label; let last = $last; let i = $index) {
        <li class="flex flex-1 flex-col gap-1.5" [attr.aria-current]="milestone.state === 'now' ? 'step' : null">
          <span class="flex items-center">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-full" [class]="dot(milestone)" aria-hidden="true">
              @if (milestone.state === 'done') {
                <app-icon name="check" [size]="14" [strokeWidth]="3" />
              }
            </span>
            @if (!last) {
              <span class="h-0.5 grow" [class]="$milestones()[i + 1].state === 'todo' ? 'bg-border' : 'bg-success'" aria-hidden="true"></span>
            }
          </span>
          <span class="text-caption pr-1.5 font-bold">{{ milestone.label }}</span>
          <span class="text-micro text-muted-foreground font-mono">{{ milestone.detail }}</span>
          <span class="sr-only">{{ milestone.state === 'done' ? 'hecho' : milestone.state === 'now' ? 'ahora' : 'pendiente' }}</span>
        </li>
      }
    </ol>
  `,
})
export class MilestonesComponent {
  readonly $milestones = input.required<readonly Milestone[]>({ alias: 'milestones' });

  protected dot(milestone: Milestone): string {
    return DOT[milestone.state];
  }
}
