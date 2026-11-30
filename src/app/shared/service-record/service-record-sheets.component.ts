import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent } from 'src/ui';
import { CLAIM_REASON_MAX, CLAIMED_LABEL, isoDay, LEAVE_REASON_MAX, ServiceClaimTarget, shortDate } from './service-record';

export type LeaveDraft = Readonly<{ from: string; to: string; reason: string }>;

/** «Pedir licencia»: desde, hasta y motivo. El «desde» queda listo con hoy; Enter en el motivo envía. */
@Component({
  selector: 'app-leave-request-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" title="Pedir licencia" description="Le llega a tu capitán. Con la licencia aprobada, esos días no cuentan como inasistencia." (dismiss)="dismiss.emit()">
      <form id="leave-request-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Desde" for="leave-from">
            <input app-input id="leave-from" type="date" enterkeyhint="next" [value]="$from()" (input)="$from.set($any($event.target).value)" />
          </app-field>
          <app-field label="Hasta" for="leave-to" [error]="$rangeError()">
            <input app-input id="leave-to" type="date" enterkeyhint="next" [min]="$from()" [value]="$to()" [invalid]="!!$rangeError()" (input)="$to.set($any($event.target).value)" />
          </app-field>
        </div>
        <app-field label="Motivo" for="leave-reason" [error]="$reasonError()" hint="Por ejemplo: viaje, trabajo o salud.">
          <input app-input id="leave-reason" autocomplete="off" enterkeyhint="send" [attr.maxlength]="max" [value]="$reason()" [invalid]="!!$reasonError()" (input)="$reason.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="leave-request-form" [loading]="$busy()">Pedir licencia</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class LeaveRequestSheetComponent {
  readonly $open = input(false, { alias: 'open' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly send$ = output<LeaveDraft>({ alias: 'send' });
  readonly dismiss = output<void>();

  protected readonly max = LEAVE_REASON_MAX;
  protected readonly $from = signal(isoDay());
  protected readonly $to = signal(isoDay());
  protected readonly $reason = signal('');
  protected readonly $rangeError = signal<string | null>(null);
  protected readonly $reasonError = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$from.set(isoDay());
      this.$to.set(isoDay());
      this.$reason.set('');
      this.$rangeError.set(null);
      this.$reasonError.set(null);
    });
  }

  protected send() {
    const from = this.$from();
    const to = this.$to();
    const reason = this.$reason().trim();
    this.$rangeError.set(!from || !to ? 'Elige las fechas.' : to < from ? '«Hasta» debe ser igual o posterior a «desde».' : null);
    this.$reasonError.set(reason ? null : 'Escribe el motivo.');
    if (this.$rangeError() || this.$reasonError()) return;
    this.send$.emit({ from, to, reason });
  }
}

/** «No estuve» o «Sí estuve» sobre un acto: con el motivo listo para escribir y Enter envía. Va a quien lleva la asistencia. */
@Component({
  selector: 'app-attendance-claim-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$title()" [description]="$description()" (dismiss)="dismiss.emit()">
      <form id="attendance-claim-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
        <app-field label="Motivo" for="attendance-claim-reason" [error]="$error()" [hint]="$hint()">
          <input app-input id="attendance-claim-reason" autocomplete="off" enterkeyhint="send" [attr.maxlength]="max" [value]="$reason()" [invalid]="!!$error()" (input)="$reason.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="attendance-claim-form" [loading]="$busy()">Enviar reclamo</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AttendanceClaimSheetComponent {
  readonly $target = input<ServiceClaimTarget | null>(null, { alias: 'target' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly send$ = output<string>({ alias: 'send' });
  readonly dismiss = output<void>();

  protected readonly max = CLAIM_REASON_MAX;
  protected readonly $reason = signal('');
  protected readonly $error = signal<string | null>(null);

  protected $title() {
    const target = this.$target();
    return target ? CLAIMED_LABEL[target.claimed] : '';
  }
  protected $description() {
    const target = this.$target();
    return target ? `${target.act.label} · ${shortDate(target.act.date)}. Lo revisa quien lleva la asistencia de tu compañía y te avisamos.` : null;
  }
  protected $hint() {
    return this.$target()?.claimed === 'ATTENDED' ? 'Por ejemplo: fui en el B-2 y no marqué.' : 'Por ejemplo: estaba con licencia médica.';
  }

  constructor() {
    effect(() => {
      if (!this.$target()) return;
      this.$reason.set('');
      this.$error.set(null);
    });
  }

  protected send() {
    const reason = this.$reason().trim();
    if (!reason) return this.$error.set('Cuéntanos por qué.');
    this.send$.emit(reason);
  }
}
