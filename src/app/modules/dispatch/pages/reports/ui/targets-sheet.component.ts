import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent } from 'src/ui';
import { ResponseTimeTargets, segmentDuration, SEGMENTS, SegmentTimes } from '../../../data-access';

/**
 * Metas de los tiempos clave (contrato 12, decisión 3): una por tramo, en minutos y segundos («1:00», «8:00»). Vacía
 * quita la meta. Se guardan en los ajustes del cuerpo (`tenant-settings:manage`).
 */
@Component({
  selector: 'app-targets-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Metas de los tiempos clave" description="En minutos y segundos. Vacía, el informe muestra solo los tiempos." (dismiss)="$dismiss.emit()">
      <div class="grid grid-cols-2 gap-4">
        @for (segment of segments; track segment.key) {
          <app-field [label]="segment.label" [for]="'target-' + segment.key" [error]="$invalid().includes(segment.key) ? 'Escribe m:ss, por ejemplo 1:30' : null">
            <input
              app-input
              mono
              inputmode="numeric"
              placeholder="m:ss"
              maxlength="6"
              [id]="'target-' + segment.key"
              [invalid]="$invalid().includes(segment.key)"
              [value]="$values()[segment.key]"
              (input)="set(segment.key, $any($event.target).value)" />
          </app-field>
        }
      </div>
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="$invalid().length > 0" (click)="save()">Guardar metas</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TargetsSheetComponent {
  readonly $open = input(false, { alias: 'open' });
  readonly $targets = input<ResponseTimeTargets | null>(null, { alias: 'targets' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $saved = output<ResponseTimeTargets>({ alias: 'saved' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly segments = SEGMENTS;
  protected readonly $values = signal<Record<keyof SegmentTimes, string>>({ callToAlarm: '', alarmToDeparture: '', departureToOnScene: '', onSceneToControlled: '' });
  protected readonly $invalid = computed(() =>
    (Object.entries(this.$values()) as [keyof SegmentTimes, string][]).filter(([, value]) => value.trim() && toSeconds(value) === null).map(([key]) => key),
  );

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const targets = this.$targets();
      const text = (seconds: number | null | undefined) => (seconds == null ? '' : segmentDuration(seconds));
      this.$values.set({
        callToAlarm: text(targets?.callToAlarm),
        alarmToDeparture: text(targets?.alarmToDeparture),
        departureToOnScene: text(targets?.departureToOnScene),
        onSceneToControlled: text(targets?.onSceneToControlled),
      });
    });
  }

  protected set(key: keyof SegmentTimes, value: string) {
    this.$values.update((values) => ({ ...values, [key]: value }));
  }

  protected save() {
    const values = this.$values();
    this.$saved.emit({
      callToAlarm: toSeconds(values.callToAlarm),
      alarmToDeparture: toSeconds(values.alarmToDeparture),
      departureToOnScene: toSeconds(values.departureToOnScene),
      onSceneToControlled: toSeconds(values.onSceneToControlled),
    });
  }
}

/** «1:30» → 90 segundos; «5» son 5 minutos; vacío o mal escrito → null. */
function toSeconds(text: string): number | null {
  const value = text.trim();
  if (!value) return null;
  const match = value.match(/^(\d{1,3})(?::([0-5]\d))?$/);
  if (!match) return null;
  return match[2] === undefined ? Number(match[1]) * 60 : Number(match[1]) * 60 + Number(match[2]);
}
