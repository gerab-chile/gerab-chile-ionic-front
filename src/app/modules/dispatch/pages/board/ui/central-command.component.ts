import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CommandBoard, CommandRequest, REQUEST_STATUS, RequestStatusChange } from 'src/app/shared/command-board';
import { RouterLink } from '@angular/router';
import { ButtonComponent, FieldComponent, IconComponent, InputComponent, SectionLabelComponent } from 'src/ui';
import { clockTime } from '../../../data-access/dispatch-labels';

const TONES: Record<string, string> = { warning: 'text-warning', info: 'text-info', success: 'text-success', muted: 'text-muted-foreground' };

/**
 * «Mando en terreno» en el detalle de la central (contrato 34):
 * - la reevaluación (próxima o atrasada);
 * - los pedidos del mando, con «Recibido», «Hecho» y «Rechazar» (con nota). En una institución, «Hecho» registra el
 *   aviso 1-x;
 * - el reporte inicial;
 * - el personal en zona, con ERA, el último control y quien quedó sin confirmar (contrato 35).
 *
 * La central no asigna tareas: las ve en cada carro.
 */
@Component({
  selector: 'app-central-command',
  imports: [ButtonComponent, FieldComponent, IconComponent, InputComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-3 border p-4', role: 'region', 'aria-label': 'Mando en terreno' },
  template: `
    @let board = $board();
    <div class="flex flex-wrap items-center gap-2">
      <app-section-label class="grow">Mando en terreno</app-section-label>
      @if ($reassess(); as reassess) {
        <span class="text-caption inline-flex items-center gap-1 font-bold" [class]="reassess.overdue ? 'text-warning' : 'text-muted-foreground'">
          <app-icon [name]="reassess.overdue ? 'triangle-alert' : 'clock'" [size]="14" />
          {{ reassess.text }}
        </span>
      }
    </div>

    <!-- Contrato 35: personal en zona, ERA y el último control (la central solo mira). -->
    @if ($personnel(); as personnel) {
      <div class="flex flex-col gap-1">
        <span class="text-body inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="inline-flex items-center gap-1.5 font-bold"><app-icon name="users" [size]="16" />Personal en zona {{ personnel.inZone }}</span>
          @if (personnel.withEra) {
            <span class="inline-flex items-center gap-1.5"><app-icon name="gauge" [size]="16" />{{ personnel.withEra }} con ERA</span>
          }
          <span class="inline-flex items-center gap-1.5" [class]="personnel.overdue ? 'text-warning font-bold' : 'text-muted-foreground'">
            <app-icon [name]="personnel.overdue ? 'triangle-alert' : 'clock'" [size]="16" />{{ personnel.check }}
          </span>
        </span>
        @if (personnel.missing) {
          <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold">
            <app-icon name="octagon-alert" [size]="16" />
            {{ personnel.missing === 1 ? '1 persona no confirmó en el último control de personal' : personnel.missing + ' personas no confirmaron en el último control de personal' }}
          </span>
        }
      </div>
    }

    <!-- Contrato 53: la fuerza de tarea (sectores, unidades externas y relevos); se atiende junto al mapa táctico. -->
    @if ($taskForce(); as tf) {
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="text-body inline-flex items-center gap-1.5 font-bold"><app-icon name="layers" [size]="16" />{{ tf.sectors }} {{ tf.sectors === 1 ? 'sector' : 'sectores' }}</span>
        @if (tf.externalUnits) {
          <span class="text-body inline-flex items-center gap-1.5"><app-icon name="truck" [size]="16" />{{ tf.externalUnits }} {{ tf.externalUnits === 1 ? 'unidad externa' : 'unidades externas' }}</span>
        }
        @if (tf.pendingCheckIns) {
          <span class="text-body text-warning inline-flex items-center gap-1.5 font-bold"><app-icon name="user-plus" [size]="16" />{{ tf.pendingCheckIns }} por confirmar</span>
        }
        @if (tf.reliefDue) {
          <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold"><app-icon name="triangle-alert" [size]="16" />Relevo · {{ tf.reliefDue }}</span>
        }
        <a app-button variant="text" class="ml-auto" [routerLink]="['/dispatch/incidents', $incidentId(), 'map']" [queryParams]="{ view: 'task-force' }">Fuerza de tarea</a>
      </div>
    }

    <!-- Contrato 54: la logística (pedidos, sin comer o beber, tareas sin cubrir); se atiende junto al mapa táctico. -->
    @if ($logistics(); as lg) {
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span class="text-body inline-flex items-center gap-1.5 font-bold"><app-icon name="package" [size]="16" />Logística{{ lg.chief ? ' · ' + lg.chief.name : '' }}</span>
        @if (lg.openRequests) {
          <span class="text-body text-warning inline-flex items-center gap-1.5 font-bold"><app-icon name="clock" [size]="16" />{{ lg.openRequests }} {{ lg.openRequests === 1 ? 'pedido' : 'pedidos' }}</span>
        }
        @if (lg.foodOverdue) {
          <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold"><app-icon name="utensils" [size]="16" />{{ lg.foodOverdue }} sin comer</span>
        }
        @if (lg.hydrationOverdue) {
          <span class="text-body text-accent inline-flex items-center gap-1.5 font-bold"><app-icon name="cup-soda" [size]="16" />{{ lg.hydrationOverdue }} sin beber</span>
        }
        @if (lg.openTaskSlots) {
          <span class="text-body inline-flex items-center gap-1.5"><app-icon name="users" [size]="16" />{{ lg.openTaskSlots }} {{ lg.openTaskSlots === 1 ? 'cupo' : 'cupos' }} sin cubrir</span>
        }
        <a app-button variant="text" class="ml-auto" [routerLink]="['/dispatch/incidents', $incidentId(), 'map']" [queryParams]="{ view: 'logistics' }">Logística</a>
      </div>
    }

    @if ($open().length) {
      <ul class="flex flex-col gap-2" aria-label="Pedidos del mando">
        @for (request of $open(); track request.id) {
          @let status = statuses[request.status];
          <li class="border-warning bg-warning-muted rounded-tile flex flex-col gap-2 border p-3">
            <div class="flex items-start gap-2">
              <app-icon [name]="status.icon" [size]="18" [class]="tone(status.tone)" class="mt-0.5" />
              <div class="flex grow flex-col">
                <span class="text-body font-bold">El mando pide: {{ request.label }}{{ request.detail && request.detail !== request.label ? ' · ' + request.detail : '' }}</span>
                <span class="text-caption text-muted-foreground">{{ status.label }} · {{ clock(request.requestedAt) }}{{ request.requestedBy ? ' · ' + request.requestedBy : '' }}</span>
              </div>
            </div>
            @if ($declining() === request.id) {
              <app-field label="Por qué no" for="decline-note">
                <input app-input id="decline-note" maxlength="280" [value]="$note()" (input)="$note.set($any($event.target).value)" />
              </app-field>
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="outline" (click)="$declining.set(null)">Cancelar</button>
                <button app-button type="button" variant="destructive" [disabled]="!$note().trim()" [loading]="$busy() === request.id" (click)="decline(request)">Rechazar</button>
              </div>
            } @else if ($editable()) {
              <div class="flex flex-wrap gap-2">
                @if (request.status === 'PENDING') {
                  <button app-button type="button" variant="tonal" [loading]="$busy() === request.id" (click)="change(request, { status: 'ACKNOWLEDGED' })">Recibido</button>
                }
                <button app-button type="button" [loading]="$busy() === request.id" (click)="change(request, { status: 'DONE' })">
                  <app-icon name="check" [size]="18" />
                  {{ request.kind === 'AGENCY' ? 'Hecho · registrar aviso' : 'Hecho' }}
                </button>
                <button app-button type="button" variant="text" (click)="startDecline(request)">Rechazar</button>
              </div>
            }
          </li>
        }
      </ul>
    }
    @if ($closed().length) {
      <details class="text-body">
        <summary class="min-h-touch flex cursor-pointer items-center font-bold">Pedidos atendidos · {{ $closed().length }}</summary>
        <ul class="flex flex-col gap-1 pt-1">
          @for (request of $closed(); track request.id) {
            <li class="flex items-center gap-2">
              <app-icon [name]="statuses[request.status].icon" [size]="16" [class]="tone(statuses[request.status].tone)" />
              {{ request.label }} · {{ statuses[request.status].label.toLowerCase() }} {{ clock(request.handledAt) }}{{ request.note ? ' · ' + request.note : '' }}
            </li>
          }
        </ul>
      </details>
    }
    @if (!board.requests.length) {
      <p class="text-body text-muted-foreground">Sin pedidos del mando.</p>
    }

    @if (board.initialReport; as report) {
      <details class="text-body">
        <summary class="min-h-touch flex cursor-pointer items-center font-bold">Reporte inicial · {{ clock(report.updatedAt) }}</summary>
        <dl class="flex flex-col gap-1 pt-1">
          @if (report.situation) {
            <dt class="text-muted-foreground">Situación</dt>
            <dd>{{ report.situation }}</dd>
          }
          @if (report.actions) {
            <dt class="text-muted-foreground">Acciones</dt>
            <dd>{{ report.actions }}</dd>
          }
          @if (report.needs) {
            <dt class="text-muted-foreground">Necesidades</dt>
            <dd>{{ report.needs }}</dd>
          }
          @if (report.hazards) {
            <dt class="text-muted-foreground">Riesgos</dt>
            <dd>{{ report.hazards }}</dd>
          }
        </dl>
      </details>
    }
  `,
})
export class CentralCommandComponent {
  readonly $board = input.required<CommandBoard>({ alias: 'board' });
  protected readonly $incidentId = computed(() => this.$board().incidentId);
  /** Se muestra si hay algo de la fuerza de tarea: sectores, unidades externas o anuncios por confirmar. */
  protected readonly $taskForce = computed(() => {
    const summary = this.$board().taskForce;
    return summary && (summary.sectors || summary.externalUnits || summary.pendingCheckIns || summary.staging) ? summary : null;
  });
  /** Contrato 54: se muestra si la logística tiene algo que atender o un jefe nombrado. */
  protected readonly $logistics = computed(() => {
    const summary = this.$board().logistics;
    return summary && (summary.chief || summary.openRequests || summary.foodOverdue || summary.hydrationOverdue || summary.openTaskSlots) ? summary : null;
  });
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $editable = input(true, { alias: 'editable' });
  /** El pedido en curso, para el botón que espera. */
  readonly $busy = input<string | null>(null, { alias: 'busy' });
  readonly $changed = output<Readonly<{ request: CommandRequest; change: RequestStatusChange }>>({ alias: 'changed' });

  protected readonly statuses = REQUEST_STATUS;
  protected readonly $declining = signal<string | null>(null);
  protected readonly $note = signal('');
  protected readonly $open = computed(() => this.$board().requests.filter((request) => request.status === 'PENDING' || request.status === 'ACKNOWLEDGED'));
  protected readonly $closed = computed(() => this.$board().requests.filter((request) => request.status === 'DONE' || request.status === 'DECLINED'));
  protected readonly $reassess = computed(() => {
    const reassessment = this.$board().reassessment;
    if (!reassessment.dueAt) return null;
    if (reassessment.overdueMinutes > 0) return { text: `Reevaluación atrasada ${reassessment.overdueMinutes} min`, overdue: true };
    const minutes = Math.max(0, Math.ceil((Date.parse(reassessment.dueAt) - this.$now().getTime()) / 60_000));
    return minutes ? { text: `Reevalúa en ${minutes} min`, overdue: false } : { text: 'Reevaluación ahora', overdue: true };
  });

  /** «Último control 01:41» o «Control atrasado 3 min»; null sin nadie en zona ni control. */
  protected readonly $personnel = computed(() => {
    const summary = this.$board().personnel;
    if (!summary || (!summary.inZone && !summary.lastCheckAt)) return null;
    const overdue = summary.overdueMinutes > 0;
    const last = summary.lastCheckAt ? `Último control ${clockTime(summary.lastCheckAt)}` : 'Sin control de personal';
    return { ...summary, overdue, check: overdue ? `${last} · atrasado ${summary.overdueMinutes} min` : last };
  });

  protected clock(iso: string | null): string {
    return iso ? clockTime(iso) : '';
  }

  protected tone(tone: string): string {
    return TONES[tone] ?? '';
  }

  protected change(request: CommandRequest, change: RequestStatusChange) {
    this.$changed.emit({ request, change });
  }

  protected startDecline(request: CommandRequest) {
    this.$note.set('');
    this.$declining.set(request.id);
  }

  protected decline(request: CommandRequest) {
    const note = this.$note().trim();
    if (!note) return;
    this.$changed.emit({ request, change: { status: 'DECLINED', note } });
    this.$declining.set(null);
  }
}
