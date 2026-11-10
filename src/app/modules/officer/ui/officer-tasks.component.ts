import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IconComponent, ProgressBarComponent } from 'src/ui';
import { blockerText, CommandPanel } from '../data-access';

type Task = Readonly<{ id: string; icon: string; title: string; detail: string; action: string | null; link: string[] | null; progress: number | null }>;

/**
 * Tareas del oficial (`*-06-panel-oficial`): la toma de datos con su avance, una fila por bitácora por validar y el
 * parte, que se habilita con el cierre operativo de la central. Validar y firmar piden `incidents:close`.
 */
@Component({
  selector: 'app-officer-tasks',
  imports: [IconComponent, NgTemplateOutlet, ProgressBarComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col border px-3.5 py-1', role: 'list', 'aria-label': 'Tareas' },
  template: `
    @for (task of $tasks(); track task.id; let first = $first) {
      <div role="listitem" class="flex" [class.border-t]="!first" [class.border-border]="!first">
        @if (task.link) {
          <a class="flex min-h-touch w-full items-center gap-3 py-3" [routerLink]="task.link">
            <ng-container *ngTemplateOutlet="row; context: { $implicit: task }" />
          </a>
        } @else {
          <div class="flex min-h-touch w-full items-center gap-3 py-3 opacity-55" aria-disabled="true">
            <ng-container *ngTemplateOutlet="row; context: { $implicit: task }" />
          </div>
        }
      </div>
    }

    <ng-template #row let-task>
      <span class="bg-muted flex size-10 shrink-0 items-center justify-center rounded-xl"><app-icon [name]="task.icon" [size]="22" /></span>
      <span class="flex min-w-0 grow flex-col gap-1">
        <b class="text-body">{{ task.title }}</b>
        <span class="text-caption text-muted-foreground">{{ task.detail }}</span>
        @if (task.progress !== null) {
          <app-progress-bar tone="alarm" [value]="task.progress" [label]="task.detail" />
        }
      </span>
      @if (task.action) {
        <span class="text-body text-accent shrink-0 py-2 pl-1.5 font-semibold">{{ task.action }}</span>
      } @else {
        <app-icon name="chevron-right" [size]="18" class="text-muted-foreground shrink-0" />
      }
    </ng-template>
  `,
})
export class OfficerTasksComponent {
  readonly $panel = input.required<CommandPanel>({ alias: 'panel' });

  protected readonly $tasks = computed<Task[]>(() => {
    const panel = this.$panel();
    const tasks: Task[] = [];
    const field = panel.fieldReport;
    const typeConfirmed = !!panel.incident.confirmedType;
    tasks.push({
      id: 'field-report',
      icon: 'file-text',
      title: 'Toma de datos',
      detail: field ? `${field.requiredDone} de ${field.requiredTotal} datos obligatorios` : typeConfirmed ? 'Sin datos todavía' : 'Confirma la clave para ver todos los campos',
      action: field?.requiredDone ? (field.requiredDone >= field.requiredTotal ? 'Revisar' : 'Continuar') : 'Empezar',
      link: ['field-report'],
      progress: field && field.requiredTotal ? Math.round((field.requiredDone / field.requiredTotal) * 100) : null,
    });

    const canClose = panel.me.canClose;
    for (const log of panel.vehicleLogs.filter((row) => row.status === 'PENDING_VALIDATION')) {
      tasks.push({
        id: `log-${log.dispatchId}`,
        icon: 'truck',
        title: `Validar bitácora ${log.vehicleCode}`,
        detail: canClose ? 'km, combustible y novedades' : 'La valida un oficial con permiso de cierre',
        action: canClose ? 'Revisar' : null,
        link: canClose ? ['logs', log.dispatchId] : null,
        progress: null,
      });
    }
    const open = panel.vehicleLogs.filter((row) => row.status !== 'PENDING_VALIDATION' && row.status !== 'APPROVED');
    if (open.length) {
      const returned = open.filter((row) => row.returnedReason).map((row) => row.vehicleCode);
      tasks.push({
        id: 'logs-open',
        icon: 'clipboard-check',
        title: `Bitácoras sin cerrar: ${open.map((row) => row.vehicleCode).join(', ')}`,
        detail: returned.length ? `Devueltas: ${returned.join(', ')}. Se cierran en la tablet del carro o en la central.` : 'Se cierran en la tablet del carro o en la central.',
        action: null,
        link: null,
        progress: null,
      });
    }

    const report = panel.report;
    const ready = panel.incident.status === 'OPERATIONALLY_CLOSED' || panel.incident.status === 'CLOSED';
    if (report) {
      tasks.push({ id: 'report', icon: 'pencil', title: 'Parte firmado', detail: `Versión ${report.version} · ${report.signedBy}`, action: 'Ver', link: ['report'], progress: null });
    } else {
      const blockers = panel.closeBlockers.filter((blocker) => blocker.code !== 'NOT_OPERATIONALLY_CLOSED');
      tasks.push({
        id: 'report',
        icon: 'pencil',
        title: 'Firmar parte',
        detail: !ready ? 'Disponible al cierre operativo' : !canClose ? 'Lo firma un oficial con permiso de cierre' : blockers.length ? blockerText(blockers[0]!) : 'Listo para firmar con tu PIN',
        action: ready && canClose ? (blockers.length ? 'Revisar' : 'Firmar') : null,
        link: ready && canClose ? ['report'] : null,
        progress: null,
      });
    }
    return tasks;
  });
}
