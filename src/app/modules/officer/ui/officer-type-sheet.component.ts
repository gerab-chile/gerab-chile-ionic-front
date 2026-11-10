import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, FormSheetComponent, NoticeComponent } from 'src/ui';
import { TypeOption } from '../data-access';

/**
 * Confirmar la clave (contrato 11): la preliminar y sus subclaves (10-0 → 10-0-1 → 10-0-1-2), con sangría por nivel.
 * La elegida cambia los campos de la toma de datos y queda en la bitácora.
 */
@Component({
  selector: 'app-officer-type-sheet',
  imports: [ButtonComponent, FormSheetComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Confirmar la clave" description="Elige la que corresponde a lo que encontraron en el lugar." (dismiss)="$dismiss.emit()">
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="Clave">
        @for (option of $rows(); track option.id) {
          <div class="flex" [style.padding-left.rem]="option.indent * 1.25">
            <button
              app-button
              type="button"
              role="radio"
              class="h-auto! min-w-0 flex-1 justify-start! py-2.5! text-left whitespace-normal!"
              [variant]="option.id === $picked() ? 'primary' : 'tonal'"
              [attr.aria-checked]="option.id === $picked()"
              (click)="$picked.set(option.id)">
              <span class="shrink-0 font-mono font-bold">{{ option.code }}</span>
              <span class="font-normal">{{ option.name }}</span>
            </button>
          </div>
        }
      </div>
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$picked() || $picked() === $currentId()" (click)="$confirmed.emit($picked()!)">Confirmar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerTypeSheetComponent {
  readonly $open = input(false, { alias: 'open' });
  readonly $options = input.required<readonly TypeOption[]>({ alias: 'options' });
  /** La clave confirmada hoy (si hay). */
  readonly $currentId = input<string | null>(null, { alias: 'currentId' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $confirmed = output<string>({ alias: 'confirmed' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly $picked = signal<string | null>(null);
  /** En orden de árbol: cada subclave bajo su clave. */
  protected readonly $rows = computed(() => {
    const options = this.$options();
    const top = Math.min(...options.map((option) => option.depth));
    const rows: (TypeOption & { indent: number })[] = [];
    const visit = (parentId: string | null) => {
      const children = options.filter((candidate) => candidate.parentId === parentId || (parentId === null && !options.some((other) => other.id === candidate.parentId)));
      children.sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }));
      for (const option of children) {
        if (rows.some((row) => row.id === option.id)) continue;
        rows.push({ ...option, indent: option.depth - top });
        visit(option.id);
      }
    };
    visit(null);
    return rows;
  });

  constructor() {
    effect(() => {
      if (this.$open()) this.$picked.set(this.$currentId());
    });
  }
}
