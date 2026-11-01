import { booleanAttribute, ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../../atoms';

/**
 * Administración (claro): título + resumen, lista (tabla) y detalle (docs/diseno/pantallas/escritorio/escritorio-04).
 * Según el ancho del contenido: desde @5xl lista y detalle lado a lado; más angosto, el detalle reemplaza a la lista
 * mientras está abierto y muestra «Volver».
 * Espacios: [tplTitle], [tplSummary] (chips), [tplActions] (botones), [tplMaster], [tplDetail].
 */
@Component({
  selector: 'app-tpl-admin-master-detail',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <header class="flex-wrap items-center gap-3" [class]="$detailOpen() ? 'hidden @5xl:flex' : 'flex'">
      <div class="min-w-0 grow"><ng-content select="[tplTitle]" /></div>
      <div class="flex flex-wrap items-center gap-2"><ng-content select="[tplSummary]" /></div>
      <div class="flex flex-wrap items-center gap-2"><ng-content select="[tplActions]" /></div>
    </header>

    <div class="flex items-start gap-4">
      <section class="min-w-0 flex-1" [class]="$detailOpen() ? 'hidden @5xl:block' : 'block'">
        <ng-content select="[tplMaster]" />
      </section>

      @if ($detailOpen()) {
        <aside class="bg-card border-border rounded-card w-full shrink-0 border p-5 @5xl:sticky @5xl:top-0 @5xl:w-2/5 @5xl:max-w-xl" aria-live="polite">
          <button type="button" class="text-body text-accent -mt-2 mb-2 flex min-h-touch items-center gap-1 font-bold @5xl:hidden" (click)="$back.emit()">
            <app-icon name="arrow-left" [size]="20" />
            Volver
          </button>
          <ng-content select="[tplDetail]" />
        </aside>
      }
    </div>
  `,
})
export class TplAdminMasterDetailComponent {
  readonly $detailOpen = input(false, { alias: 'detailOpen', transform: booleanAttribute });
  readonly $back = output<void>({ alias: 'back' });
}
