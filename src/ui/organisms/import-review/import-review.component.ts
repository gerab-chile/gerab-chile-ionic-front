import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NoticeComponent } from '../../molecules';
import { DATA_TABLE } from '../data-table';

export interface ImportReviewError {
  row: number;
  field: string;
  message: string;
}

/**
 * Resultado de revisar una planilla antes de importarla (modo de revisión del backend):
 * cuántos registros se crean o actualizan y, si hay errores, la lista por fila. Mientras haya errores no se importa nada.
 */
@Component({
  selector: 'app-import-review',
  imports: [NoticeComponent, ...DATA_TABLE],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @if ($errors().length) {
      <app-notice variant="critical" [title]="$errorTitle()">
        Corrígelas en la planilla y vuelve a cargarla. No se importa nada mientras haya errores.
      </app-notice>
      <div app-table-card>
        <table app-table>
          <caption class="sr-only">Errores por fila</caption>
          <thead>
            <tr><th app-th>Fila</th><th app-th>Columna</th><th app-th>Motivo</th></tr>
          </thead>
          <tbody>
            @for (error of $errors(); track error.row + error.field) {
              <tr app-tr><td app-td class="font-mono">{{ error.row }}</td><td app-td>{{ error.field }}</td><td app-td>{{ error.message }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <app-notice variant="success" title="La planilla está lista">{{ $summary() }}</app-notice>
    }
  `,
})
export class ImportReviewComponent {
  readonly $created = input<number>(0, { alias: 'created' });
  readonly $updated = input<number>(0, { alias: 'updated' });
  readonly $errors = input<ImportReviewError[]>([], { alias: 'errors' });
  /** «carro» / «carros». */
  readonly $one = input.required<string>({ alias: 'one' });
  readonly $many = input.required<string>({ alias: 'many' });

  protected readonly $errorTitle = computed(() => {
    const rows = new Set(this.$errors().map((e) => e.row)).size;
    return rows === 1 ? '1 fila con errores' : `${rows} filas con errores`;
  });

  protected readonly $summary = computed(() => {
    const count = (n: number) => `${n} ${n === 1 ? this.$one() : this.$many()}`;
    const parts = [this.$created() ? `${count(this.$created())} nuevos` : '', this.$updated() ? `${count(this.$updated())} se actualizan` : ''].filter(Boolean);
    return `${parts.join(' y ') || 'Nada que importar'}.`;
  });
}
