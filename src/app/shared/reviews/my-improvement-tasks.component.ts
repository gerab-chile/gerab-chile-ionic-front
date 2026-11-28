import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { SectionLabelComponent, ToastService } from 'src/ui';
import { ImprovementTaskComponent } from './improvement-task.component';
import { ImprovementTask, reviewErrorText } from './reviews';
import { ReviewsApi } from './reviews.api';

/**
 * «Mis tareas de mejora» en el inicio (contrato 39): las abiertas donde soy responsable, la más urgente primero, con
 * «Hecha» en un toque. Sin tareas no se muestra nada.
 */
@Component({
  selector: 'app-my-improvement-tasks',
  imports: [ImprovementTaskComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($tasks().length) {
      <section class="flex flex-col gap-2 @2xl:col-span-2" aria-labelledby="my-tasks-title">
        <h2 id="my-tasks-title"><app-section-label>Mis tareas de mejora · {{ $tasks().length }}</app-section-label></h2>
        @for (task of $tasks(); track task.id) {
          <app-improvement-task [task]="task" showIncident canComplete [busy]="$busy() === task.id" (complete)="complete($event)" />
        }
      </section>
    }
  `,
})
export class MyImprovementTasksComponent {
  readonly #api = inject(ReviewsApi);
  readonly #toast = inject(ToastService);
  protected readonly $busy = signal<string | null>(null);
  readonly #done = signal<readonly string[]>([]);
  protected readonly tasks = rxResource({ stream: () => this.#api.myTasks().pipe(catchError(() => of([] as ImprovementTask[]))) });
  protected readonly $tasks = computed(() =>
    [...(this.tasks.value() ?? [])].filter((task) => !this.#done().includes(task.id)).sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
  );

  protected complete(task: ImprovementTask) {
    this.$busy.set(task.id);
    this.#api.setTaskStatus(task.id, 'DONE').subscribe({
      next: () => {
        this.$busy.set(null);
        this.#done.update((ids) => [...ids, task.id]);
        this.#toast.show(`Listo: «${task.title}» quedó hecha.`, 'success');
      },
      error: (error) => {
        this.$busy.set(null);
        const { code, status } = readApiError(error);
        this.#toast.show(reviewErrorText(code, status), 'error');
      },
    });
  }
}
