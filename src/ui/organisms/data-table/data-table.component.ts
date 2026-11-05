import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Tabla de administración (escritorio-04): una <table> real con estilos de la marca.
 * <div app-table-card> envuelve la tabla (tarjeta con scroll horizontal), y cada celda usa su atributo:
 * <table app-table><thead><tr><th app-th>Carro</th>…</tr></thead><tbody><tr app-tr [selected]="…"><td app-td>…</td></tr></tbody></table>
 * Las columnas que sobran en el celular se ocultan desde la página con `hidden @3xl:table-cell`.
 */
@Component({
  selector: 'div[app-table-card]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card block overflow-x-auto border' },
  template: `<ng-content />`,
})
export class TableCardComponent {}

@Component({
  selector: 'table[app-table]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'w-full border-collapse text-left' },
  template: `<ng-content />`,
})
export class TableComponent {}

@Component({
  selector: 'th[app-th]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-label text-muted-foreground border-border border-b px-2.5 py-3.5 whitespace-nowrap uppercase first:pl-4 last:pr-4 md:px-4 md:first:pl-5 md:last:pr-5', scope: 'col' },
  template: `<ng-content />`,
})
export class ThComponent {}

@Component({
  selector: 'td[app-td]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-body px-2.5 py-3 align-middle first:pl-4 last:pr-4 md:px-4 md:first:pl-5 md:last:pr-5' },
  template: `<ng-content />`,
})
export class TdComponent {}

/** Fila. Con `selectable` es clicable y accesible por teclado (Enter / Espacio). */
@Component({
  selector: 'tr[app-tr]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '$classes()',
    '[attr.tabindex]': '$selectable() ? 0 : null',
    '[attr.aria-selected]': '$selectable() ? $selected() : null',
    '(keydown.enter)': 'activate($event)',
    '(keydown.space)': 'activate($event)',
  },
  template: `<ng-content />`,
})
export class TrComponent {
  readonly $selected = input(false, { alias: 'selected', transform: booleanAttribute });
  readonly $selectable = input(false, { alias: 'selectable', transform: booleanAttribute });

  protected activate(event: Event) {
    if (!this.$selectable() || event.target !== event.currentTarget) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).click();
  }

  protected readonly $classes = computed(() =>
    [
      'border-border border-b last:border-b-0',
      this.$selected() ? 'bg-muted' : '',
      this.$selectable() ? 'cursor-pointer active:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-foreground' : '',
    ].join(' '),
  );
}

export const DATA_TABLE = [TableCardComponent, TableComponent, ThComponent, TdComponent, TrComponent] as const;
