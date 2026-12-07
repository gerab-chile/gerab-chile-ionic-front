import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY, exhaustMap, Observable } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { logisticsErrorText, LogisticsTask, MyLogisticsTasks, TASK_KIND_LABELS, TASK_KINDS } from './logistics';
import { LogisticsApi } from './logistics.api';

/**
 * «Tareas de logística» en el inicio del voluntario (contrato 54): la suya (con «Llegué» y «Terminé») y las abiertas que
 * puede tomar con un toque, si no está en el fuego. Sin tareas no se muestra nada. Se actualiza con `logistics.updated`.
 */
@Component({
  selector: 'app-my-logistics-tasks',
  imports: [ButtonComponent, ChipComponent, IconComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($tasks(); as tasks) {
      @if (tasks.mine.length || tasks.available.length) {
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4 @2xl:col-span-2" aria-labelledby="my-logistics-title">
          <h2 id="my-logistics-title"><app-section-label>Tareas de logística</app-section-label></h2>
          @for (task of tasks.mine; track task.id) {
            @let step = $steps()[task.id];
            <article class="bg-background rounded-tile flex flex-col gap-2 p-3" [attr.aria-label]="task.title">
              <div class="flex flex-wrap items-center gap-2">
                <app-icon [name]="icon(task.kind)" [size]="20" />
                <span class="text-body-lg grow font-bold">{{ task.title }}</span>
                <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Tu tarea</app-chip>
              </div>
              <p class="text-body text-muted-foreground">{{ where(task) }}</p>
              <div class="flex flex-wrap gap-2">
                @if (!step) {
                  <button app-button type="button" [loading]="$busy() === task.id" (click)="checkIn(task)"><app-icon name="map-pin" [size]="20" />Llegué</button>
                  <button app-button type="button" variant="text" [disabled]="$busy() === task.id" (click)="leave(task)">Ya no puedo</button>
                } @else if (step === 'ARRIVED') {
                  <button app-button type="button" [loading]="$busy() === task.id" (click)="checkOut(task)"><app-icon name="circle-check" [size]="20" />Terminé</button>
                } @else {
                  <span class="text-body">Terminaste. Gracias por la ayuda.</span>
                }
                <a app-button variant="text" [routerLink]="['/officer', task.incidentId, 'logistics']" [queryParams]="{ tab: 'tasks' }">Ver logística</a>
              </div>
            </article>
          }
          @for (task of tasks.available; track task.id) {
            <article class="bg-background rounded-tile flex flex-col gap-2 p-3" [attr.aria-label]="task.title">
              <div class="flex flex-wrap items-center gap-2">
                <app-icon [name]="icon(task.kind)" [size]="20" />
                <span class="text-body-lg grow font-bold">{{ task.title }}</span>
                <app-chip variant="warning"><app-icon name="users" [size]="14" />Faltan {{ task.openSlots }}</app-chip>
              </div>
              <p class="text-body text-muted-foreground">{{ where(task) }}</p>
              <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy() === task.id" (click)="take(task)"><app-icon name="hand-helping" [size]="20" />Tomar la tarea</button>
            </article>
          }
        </section>
      }
    }
  `,
})
export class MyLogisticsTasksComponent {
  readonly #api = inject(LogisticsApi);
  readonly #toast = inject(ToastService);
  readonly #realtime = inject(RealtimeService);
  protected readonly clock = clockTime;
  protected readonly $busy = signal<string | null>(null);
  protected readonly $tasks = signal<MyLogisticsTasks | null>(null);
  /** «Llegué» y «Terminé» marcados en este equipo (la respuesta no dice cuál de los miembros soy). */
  protected readonly $steps = signal<Readonly<Record<string, 'ARRIVED' | 'FINISHED'>>>(readSteps());
  constructor() {
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['logistics.updated'], pollMs: 60_000 })
      .pipe(
        exhaustMap(() => this.#api.myTasks().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((tasks) => this.$tasks.set(tasks));
  }

  protected readonly $count = computed(() => (this.$tasks()?.available.length ?? 0) + (this.$tasks()?.mine.length ?? 0));

  protected icon(kind: LogisticsTask['kind']): string {
    return TASK_KINDS.find((item) => item.kind === kind)?.icon ?? 'package';
  }

  protected where(task: LogisticsTask): string {
    const time = task.startsAt ? ` · ${clockTime(task.startsAt)}${task.endsAt ? ` a ${clockTime(task.endsAt)}` : ''}` : '';
    const requirement = task.requirementText ? ` · pide ${task.requirementText}` : '';
    return `${TASK_KIND_LABELS[task.kind]} · ${task.incidentTitle ?? 'Emergencia'} N° ${task.incidentNumber}${time}${requirement}`;
  }

  #run(task: LogisticsTask, call: Observable<unknown>, done: string, step?: 'ARRIVED' | 'FINISHED' | null) {
    this.$busy.set(task.id);
    call.subscribe({
      next: () => {
        this.$busy.set(null);
        if (step !== undefined) {
          const { [task.id]: _removed, ...rest } = this.$steps();
          this.$steps.set(step ? { ...rest, [task.id]: step } : rest);
          writeSteps(this.$steps());
        }
        this.#toast.show(done, 'success');
        this.#api.myTasks().subscribe({ next: (tasks) => this.$tasks.set(tasks), error: () => undefined });
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(logisticsErrorText(error), 'error');
      },
    });
  }

  protected take(task: LogisticsTask) {
    this.#run(task, this.#api.takeTask(task.incidentId, task.id), `Tomaste «${task.title}». Marca «Llegué» al llegar.`);
  }

  protected leave(task: LogisticsTask) {
    this.#run(task, this.#api.leaveTask(task.incidentId, task.id), `Dejaste «${task.title}». Se avisó al jefe de logística.`, null);
  }

  protected checkIn(task: LogisticsTask) {
    this.#run(task, this.#api.checkIn(task.incidentId, task.id), 'Llegada registrada. Cuenta como asistencia.', 'ARRIVED');
  }

  protected checkOut(task: LogisticsTask) {
    this.#run(task, this.#api.checkOut(task.incidentId, task.id), 'Listo. Gracias por la ayuda.', 'FINISHED');
  }
}

const KEY = 'gerab.logistics.task-steps';

function readSteps(): Record<string, 'ARRIVED' | 'FINISHED'> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, 'ARRIVED' | 'FINISHED'>;
  } catch {
    return {};
  }
}

function writeSteps(steps: Readonly<Record<string, 'ARRIVED' | 'FINISHED'>>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(steps));
  } catch {
    // Sin almacenamiento: vuelve a mostrar «Llegué» (el backend lo acepta otra vez).
  }
}
