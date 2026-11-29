import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { activeShifts, guardCount, guardHours, NightGuard, NightGuardShift, SHIFT_STATUS_LABELS, SHIFT_STATUS_TONE } from 'src/app/shared/night-guard';
import { ButtonComponent, ChipComponent, IconComponent } from 'src/ui';

export type NightCardAction =
  | Readonly<{ kind: 'join'; night: NightGuard }>
  | Readonly<{ kind: 'add'; night: NightGuard }>
  | Readonly<{ kind: 'cover-request' | 'release' | 'withdraw'; night: NightGuard; shift: NightGuardShift; mine: boolean }>
  | Readonly<{ kind: 'cover'; night: NightGuard; shift: NightGuardShift }>;

/**
 * Una noche en «Guardias» (contrato 42): fecha, horario, «3 de 5» con lo que falta, quiénes van con su estado (texto,
 * no solo color) y lo que puedo hacer. Un oficial además inscribe o saca a alguien.
 */
@Component({
  selector: 'app-night-card',
  imports: [ButtonComponent, ChipComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4', role: 'region', '[attr.aria-label]': '$night().label' },
  template: `
    @let night = $night();
    <header class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <h2 class="text-body-lg grow font-bold">{{ night.label }}</h2>
      <span class="text-caption text-muted-foreground font-mono">{{ hours() }}</span>
    </header>
    <p class="text-body inline-flex flex-wrap items-center gap-2">
      <app-chip dot [variant]="night.status === 'SHORT' ? 'warning' : 'success'">{{ night.status === 'SHORT' ? 'Incompleta' : 'Completa' }}</app-chip>
      <span class="text-muted-foreground">{{ count() }}</span>
    </p>

    <ul class="flex flex-col gap-1.5" aria-label="Quiénes van">
      @for (shift of $shifts(); track shift.id) {
        <li class="flex min-h-10 flex-wrap items-center gap-2">
          <span class="text-micro bg-muted rounded-sm px-1.5 py-0.5 font-mono font-bold">{{ shift.companyNumber }}ª</span>
          <span class="text-body min-w-0 grow truncate" [class.font-bold]="shift.id === night.me?.shiftId">{{ shift.id === night.me?.shiftId ? 'Tú' : shift.name }}</span>
          <app-chip [variant]="tone[shift.status]">{{ labels[shift.status] }}</app-chip>
          @if (night.me?.canCover?.includes(shift.id)) {
            <button app-button type="button" variant="primary" [loading]="$busy() === shift.id" (click)="act({ kind: 'cover', night, shift })">Yo cubro</button>
          }
          @if (night.me?.canManage && shift.id !== night.me?.shiftId) {
            <button app-button type="button" variant="text" [attr.aria-label]="'Sacar a ' + shift.name + ' de la guardia'" (click)="act({ kind: 'release', night, shift, mine: false })">Sacar</button>
          }
        </li>
        @if (shift.reason && shift.status === 'COVER_REQUESTED') {
          <li class="text-caption text-muted-foreground -mt-1 pl-9">Motivo: {{ shift.reason }}</li>
        }
      } @empty {
        <li class="text-body text-muted-foreground">Nadie inscrito todavía.</li>
      }
    </ul>

    @if ($mine(); as shift) {
      <div class="flex flex-wrap gap-2">
        @if (night.me?.canRequestCover) {
          <button app-button type="button" variant="tonal" (click)="act({ kind: 'cover-request', night, shift, mine: true })">
            <app-icon name="hand-helping" [size]="20" />
            Pedir cobertura
          </button>
        }
        @if (night.me?.canWithdrawCover) {
          <button app-button type="button" variant="tonal" [loading]="$busy() === shift.id" (click)="act({ kind: 'withdraw', night, shift, mine: true })">Ya no pido cobertura</button>
        }
        @if (night.me?.canRelease) {
          <button app-button type="button" variant="text" (click)="act({ kind: 'release', night, shift, mine: true })">Soltar</button>
        }
      </div>
    }
    @if (night.me?.canJoin || night.me?.canManage) {
      <div class="flex flex-wrap gap-2">
        @if (night.me?.canJoin) {
          <button app-button type="button" variant="outline" [loading]="$busy() === night.id" (click)="act({ kind: 'join', night })">Me anoto</button>
        }
        @if (night.me?.canManage) {
          <button app-button type="button" variant="text" (click)="act({ kind: 'add', night })">
            <app-icon name="user-plus" [size]="20" />
            Inscribir a alguien
          </button>
        }
      </div>
    }
  `,
})
export class NightCardComponent {
  readonly $night = input.required<NightGuard>({ alias: 'night' });
  /** El turno o la noche que está enviando. */
  readonly $busy = input<string | null>(null, { alias: 'busy' });
  readonly $action = output<NightCardAction>({ alias: 'action' });

  protected readonly labels = SHIFT_STATUS_LABELS;
  protected readonly tone = SHIFT_STATUS_TONE;
  protected readonly $shifts = computed(() => activeShifts(this.$night()));
  protected readonly $mine = computed(() => {
    const night = this.$night();
    return night.shifts.find((s) => s.id === night.me?.shiftId) ?? null;
  });

  protected hours(): string {
    return guardHours(this.$night());
  }

  protected count(): string {
    return guardCount(this.$night());
  }

  protected act(action: NightCardAction) {
    this.$action.emit(action);
  }
}
