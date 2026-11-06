import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NoticeComponent } from '../../molecules';
import { DATA_TABLE } from '../data-table';

export interface ImportReviewError {
  row: number;
  field: string;
  message: string;
}

/** Algo que conviene revisar, pero que no impide importar. */
export interface ImportReviewWarning {
  row: number;
  message: string;
}

/**
 * Resultado de revisar una planilla antes de importarla (modo de revisión del backend):
 * cuántos registros se crean o actualizan y, si hay errores, la lista por fila. Mientras haya errores no se importa nada.
 * Los avisos (`warnings`) se muestran aparte: esas filas se importan igual.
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
    @if ($warnings().length) {
      <app-notice variant="warning" [title]="$warningTitle()">Se importan igual. Revísalas después si hace falta.</app-notice>
      <div app-table-card>
        <table app-table>
          <caption class="sr-only">Avisos por fila</caption>
          <thead>
            <tr><th app-th>Fila</th><th app-th>Aviso</th></tr>
          </thead>
          <tbody>
            @for (warning of $warnings(); track warning.row + warning.message) {
              <tr app-tr><td app-td class="font-mono">{{ warning.row }}</td><td app-td>{{ warning.message }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class ImportReviewComponent {
  readonly $created = input<number>(0, { alias: 'created' });
  readonly $updated = input<number>(0, { alias: 'updated' });
  readonly $errors = input<ImportReviewError[]>([], { alias: 'errors' });
  readonly $warnings = input<ImportReviewWarning[]>([], { alias: 'warnings' });
  /** «carro» / «carros». */
  readonly $one = input.required<string>({ alias: 'one' });
  readonly $many = input.required<string>({ alias: 'many' });

  protected readonly $errorTitle = computed(() => {
    const rows = new Set(this.$errors().map((e) => e.row)).size;
    return rows === 1 ? '1 fila con errores' : `${rows} filas con errores`;
  });

  protected readonly $warningTitle = computed(() => {
    const rows = new Set(this.$warnings().map((w) => w.row)).size;
    return rows === 1 ? '1 fila con avisos' : `${rows} filas con avisos`;
  });

  protected readonly $summary = computed(() => {
    const count = (n: number) => `${n} ${n === 1 ? this.$one() : this.$many()}`;
    const created = this.$created(), updated = this.$updated();
    const parts = [
      created ? `${count(created)} ${created === 1 ? 'nuevo' : 'nuevos'}` : '',
      updated ? `${count(updated)} ${updated === 1 ? 'se actualiza' : 'se actualizan'}` : '',
    ].filter(Boolean);
    return `${parts.join(' y ') || 'Nada que importar'}.`;
  });
}
