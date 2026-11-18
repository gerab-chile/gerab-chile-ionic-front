import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { SearchesApi, searchErrorText, toPolygon } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, MapPoint, NoticeComponent, SelectComponent, ToastService } from 'src/ui';

const CELL_SIZES = [100, 200, 300, 500, 1000];

/**
 * Dividir el área dibujada en una grilla de sectores cuadrados (contrato 24): entran las celdas cuyo centro queda
 * dentro, con códigos correlativos (A1, A2…). Hasta 100 celdas.
 */
@Component({
  selector: 'app-grid-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Dividir en grilla" description="Celdas cuadradas dentro del área que dibujaste. Las del borde se pueden ajustar después." (dismiss)="$dismiss.emit()">
      <div class="grid gap-4 md:grid-cols-2">
        <app-field label="Tamaño de cada celda" for="grid-size">
          <select app-select id="grid-size" (change)="$cell.set(+$any($event.target).value)">
            @for (size of sizes; track size) {
              <option [value]="size" [selected]="$cell() === size">{{ size }} × {{ size }} m</option>
            }
          </select>
        </app-field>
        <app-field label="Letra (opcional)" for="grid-prefix" hint="Sin letra, la primera libre.">
          <input app-input mono id="grid-prefix" class="uppercase" maxlength="3" [value]="$prefix()" (input)="$prefix.set($any($event.target).value.toUpperCase())" />
        </app-field>
      </div>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Crear grilla</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class GridSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $points = input<readonly MapPoint[]>([], { alias: 'points' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<void>({ alias: 'saved' });

  protected readonly sizes = CELL_SIZES;
  protected readonly $cell = signal(200);
  protected readonly $prefix = signal('');
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** Un id por grilla: reintentar la misma no la repite. */
  #gridId = crypto.randomUUID();

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      untracked(() => {
        this.#gridId = crypto.randomUUID();
        this.$problem.set(null);
      });
    });
  }

  protected save() {
    this.$saving.set(true);
    this.#api
      .grid(this.$incidentId(), { id: this.#gridId, polygon: toPolygon(this.$points()), cellMeters: this.$cell(), prefix: this.$prefix().trim() || null })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (sectors) => {
          this.#toast.show(sectors.length ? `Grilla de ${sectors.length} sectores (${sectors[0].code} a ${sectors.at(-1)!.code}).` : 'Ninguna celda cayó dentro del área. Prueba con celdas más chicas.', sectors.length ? 'success' : 'warning');
          this.$saved.emit();
        },
        error: (error) => {
          const { code, details } = readApiError(error);
          this.$problem.set(searchErrorText(code, details));
        },
      });
  }
}
