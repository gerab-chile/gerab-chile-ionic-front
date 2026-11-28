import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, ChipComponent, IconComponent } from 'src/ui';
import { CATEGORY_ICONS, CATEGORY_LABELS, ImprovementTask, incidentNumber, TASK_STATUS_LABELS, taskDueText, taskOwner } from './reviews';

/**
 * Una tarea de mejora (contrato 39): título, categoría, responsable, fecha y estado, siempre con ícono y texto. «Hecha»
 * en un toque para su responsable o quien revisa; «Editar» solo para quien revisa. Con `showIncident`, la emergencia de
 * la que salió (en las listas de Informes y en «Mis tareas»).
 */
@Component({
  selector: 'app-improvement-task',
  imports: [ButtonComponent, ChipComponent, IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let task = $task();
    <article class="bg-card rounded-card flex flex-col gap-1.5 border p-3" [class]="$overdue() ? 'border-accent border-2' : 'border-border'" [attr.aria-label]="'Tarea: ' + task.title">
      <span class="flex items-start gap-2">
        <app-icon [name]="icons[task.category]" [size]="18" class="text-muted-foreground mt-0.5 shrink-0" />
        <span class="text-body grow font-bold" [class.line-through]="task.status !== 'OPEN'">{{ task.title }}</span>
        <app-chip [variant]="task.status === 'DONE' ? 'success' : $overdue() ? 'critical' : task.status === 'CANCELLED' ? 'neutral' : 'info'" dot>
          {{ $overdue() ? 'Vencida' : statusLabels[task.status] }}
        </app-chip>
      </span>
      @if (task.detail) {
        <span class="text-body">{{ task.detail }}</span>
      }
      <span class="text-caption text-muted-foreground">{{ categories[task.category] }} · {{ owner(task) }} · <span [class]="$overdue() ? 'text-accent font-bold' : ''">{{ due(task) }}</span></span>
      @if (task.status === 'DONE' && task.doneNote) {
        <span class="text-caption">Nota: {{ task.doneNote }}</span>
      }
      @if ($showIncident()) {
        <a class="text-caption text-muted-foreground underline-offset-4 hover:underline" [routerLink]="$incidentLink()">
          De la emergencia {{ number(task.incident) }}{{ task.incident.type ? ' · ' + task.incident.type.code + ' ' + task.incident.type.name : '' }}
        </a>
      }
      @if ((task.status === 'OPEN' && $canComplete()) || $canEdit()) {
        <span class="flex flex-wrap gap-2 pt-1">
          @if (task.status === 'OPEN' && $canComplete()) {
            <button app-button type="button" variant="tonal" [loading]="$busy()" (click)="$complete.emit(task)">
              <app-icon name="check" [size]="16" />
              Hecha
            </button>
          }
          @if ($canEdit()) {
            <button app-button type="button" variant="text" [attr.aria-label]="'Editar la tarea ' + task.title" (click)="$edit.emit(task)">Editar</button>
          }
        </span>
      }
    </article>
  `,
})
export class ImprovementTaskComponent {
  readonly $task = input.required<ImprovementTask>({ alias: 'task' });
  readonly $canComplete = input(false, { alias: 'canComplete', transform: booleanAttribute });
  readonly $canEdit = input(false, { alias: 'canEdit', transform: booleanAttribute });
  readonly $showIncident = input(false, { alias: 'showIncident', transform: booleanAttribute });
  /** Adónde lleva la emergencia (la revisión en la central, o nada en el celular). */
  readonly $incidentLink = input<string[] | null>(null, { alias: 'incidentLink' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly $complete = output<ImprovementTask>({ alias: 'complete' });
  readonly $edit = output<ImprovementTask>({ alias: 'edit' });

  protected readonly icons = CATEGORY_ICONS;
  protected readonly categories = CATEGORY_LABELS;
  protected readonly statusLabels = TASK_STATUS_LABELS;
  protected readonly $overdue = computed(() => this.$task().status === 'OPEN' && this.$task().overdue);
  protected readonly due = (task: ImprovementTask) => taskDueText(task);
  protected readonly owner = taskOwner;
  protected readonly number = incidentNumber;
}
