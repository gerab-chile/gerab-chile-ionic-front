import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent } from 'src/ui';

export type NightGuardReasonKind = 'COVER_REQUESTED' | 'RELEASED';

/**
 * «Pedir cobertura» o «Soltar la guardia», con un motivo opcional. El motivo queda listo para escribir y Enter envía;
 * sin escribir nada, Enter también envía.
 */
@Component({
  selector: 'app-night-guard-reason-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$kind()" [title]="$kind() === 'RELEASED' ? 'Soltar la guardia' : 'Pedir cobertura'" [description]="$description()" (dismiss)="$dismiss.emit()">
      <form id="night-guard-reason-form" class="flex flex-col gap-4" (submit)="$event.preventDefault(); send()">
        <app-field label="Motivo (opcional)" for="night-guard-reason" hint="Por ejemplo: turno en el trabajo.">
          <input app-input id="night-guard-reason" autocomplete="off" maxlength="200" enterkeyhint="send" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Volver</button>
        <button app-button type="submit" form="night-guard-reason-form" [variant]="$kind() === 'RELEASED' ? 'destructive' : 'primary'" [loading]="$busy()">
          {{ $kind() === 'RELEASED' ? 'Soltar' : 'Pedir cobertura' }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class NightGuardReasonSheetComponent {
  readonly $kind = input<NightGuardReasonKind | null>(null, { alias: 'kind' });
  /** «Esta noche · Cuartel compartido · 22:00 a 08:00». */
  readonly $night = input<string>('', { alias: 'night' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly $send = output<string | null>({ alias: 'send' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly $reason = signal('');
  protected $description() {
    const night = this.$night();
    return this.$kind() === 'RELEASED'
      ? `${night}. Dejas el cupo libre; si la guardia queda incompleta, se avisa al capitán.`
      : `${night}. Avisamos a quienes pueden cubrirte. Sigues en la guardia hasta que alguien la tome.`;
  }

  constructor() {
    effect(() => {
      if (this.$kind()) this.$reason.set('');
    });
  }

  protected send() {
    this.$send.emit(this.$reason().trim() || null);
  }
}
