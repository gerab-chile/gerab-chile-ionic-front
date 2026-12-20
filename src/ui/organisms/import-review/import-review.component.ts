import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, InputComponent } from '../../atoms';
import { NoticeComponent } from '../../molecules';
import { DATA_TABLE } from '../data-table';

export interface ImportReviewError {
  row: number;
  field: string;
  message: string;
  /** Para reconocer la fila («Juan Pérez», «B-1»). */
  name?: string;
  /** Con `fieldKey` la fila se puede corregir aquí mismo (`fixable`): es la columna que se cambia y su valor actual. */
  fieldKey?: string;
  value?: string;
}

/** Lo que se corrigió en la revisión: la fila, la columna y el valor nuevo. */
export interface ImportReviewFix {
  row: number;
  fieldKey: string;
  value: string;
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
  imports: [NoticeComponent, ButtonComponent, InputComponent, ...DATA_TABLE],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @if ($errors().length) {
      <app-notice variant="critical" [title]="$errorTitle()">
        {{ $fixable() ? 'Corrígelas aquí o en la planilla.' : 'Corrígelas en la planilla y vuelve a cargarla.' }} No se importa nada mientras haya errores.
      </app-notice>
      <div app-table-card>
        <table app-table>
          <caption class="sr-only">Errores por fila</caption>
          <thead>
            <tr>
              <th app-th>Fila</th>
              @if ($hasNames()) {
                <th app-th>Quién</th>
              }
              <th app-th>Columna</th>
              <th app-th>Motivo</th>
              @if ($fixable()) {
                <th app-th><span class="sr-only">Acción</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (error of $errors(); track error.row + error.field) {
              @let key = error.row + '|' + error.fieldKey;
              <tr app-tr>
                <td app-td class="font-mono">{{ error.row }}</td>
                @if ($hasNames()) {
                  <td app-td>{{ error.name }}</td>
                }
                <td app-td>{{ error.field }}</td>
                <td app-td>
                  @if ($editing() === key) {
                    <form class="flex flex-col gap-2 md:flex-row" (submit)="$event.preventDefault(); save(error)">
                      <input
                        app-input
                        class="grow"
                        [id]="'import-fix-' + error.row"
                        enterkeyhint="done"
                        [attr.aria-label]="'Fila ' + error.row + ' · ' + error.field"
                        [value]="$draft()"
                        (input)="$draft.set($any($event.target).value)"
                        (keydown.escape)="$editing.set(null)" />
                      <button app-button type="submit">Listo</button>
                    </form>
                    <span class="text-caption text-muted-foreground">{{ error.message }}</span>
                  } @else {
                    {{ error.message }}
                  }
                </td>
                @if ($fixable()) {
                  <td app-td class="text-right">
                    @if (error.fieldKey && $editing() !== key) {
                      <button app-button type="button" variant="outline" (click)="edit(error)">Corregir</button>
                    }
                  </td>
                }
              </tr>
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
  /** Muestra «Corregir» en los errores que traen `fieldKey`. */
  readonly $fixable = input(false, { alias: 'fixable' });
  readonly $fix = output<ImportReviewFix>({ alias: 'fix' });

  protected readonly $hasNames = computed(() => this.$errors().some((e) => e.name));
  protected readonly $editing = signal<string | null>(null);
  protected readonly $draft = signal('');

  protected edit(error: ImportReviewError) {
    this.$draft.set(error.value ?? '');
    this.$editing.set(`${error.row}|${error.fieldKey}`);
    // Campo listo para escribir, con el valor actual seleccionado.
    setTimeout(() => (document.getElementById(`import-fix-${error.row}`) as HTMLInputElement | null)?.select());
  }

  protected save(error: ImportReviewError) {
    if (!error.fieldKey) return;
    this.$editing.set(null);
    this.$fix.emit({ row: error.row, fieldKey: error.fieldKey, value: this.$draft().trim() });
  }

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
