import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { MassCasualtyBoardComponent, MassCasualtyStore } from 'src/app/shared/mass-casualty';
import { TacticalMapStore } from 'src/app/shared/tactical-map';
import { ButtonComponent, HeadingComponent, IconComponent, MapPoint } from 'src/ui';

/**
 * «Ver víctimas» en la central (T-150 · contrato 68): el tablero de víctimas múltiples a pantalla completa, como los
 * diálogos de la tablet de mando. La central lee la lista completa (con la nota y el detalle), traslada, corrige,
 * cambia el color y activa o desactiva el modo. Las áreas por color salen del mapa táctico de la emergencia.
 */
@Component({
  selector: 'app-central-victims',
  imports: [ButtonComponent, HeadingComponent, IconComponent, MassCasualtyBoardComponent],
  providers: [MassCasualtyStore, TacticalMapStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-background fixed inset-0 z-40 flex flex-col', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'central-victims-title', '(keydown.escape)': 'escape($event)' },
  template: `
    <header class="border-border flex items-center gap-3 border-b px-4 py-2">
      <h2 id="central-victims-title" app-heading level="card-title" class="grow">Víctimas múltiples · {{ $heading() }}</h2>
      <button app-button type="button" variant="outline" (click)="$close.emit()">
        <app-icon name="x" [size]="20" />
        Cerrar
      </button>
    </header>
    <app-mass-casualty-board class="min-h-0 flex-1 overflow-y-auto p-4" [center]="$center()" [marks]="tactical.$map()?.marks ?? []" [editable]="$editable()" [canSetMode]="$editable()" />
  `,
})
export class CentralVictimsComponent {
  protected readonly tactical = inject(TacticalMapStore);
  readonly #store = inject(MassCasualtyStore);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** «10-4-2 Choque de bus · Ruta 68 km 34». */
  readonly $heading = input('', { alias: 'heading' });
  readonly $center = input<MapPoint | null>(null, { alias: 'center' });
  /** Hasta la firma del parte. */
  readonly $editable = input(false, { alias: 'editable' });
  readonly $close = output<void>({ alias: 'close' });

  /** Escape cierra la pantalla, salvo que venga de una hoja abierta encima (esa se cierra sola). */
  protected escape(event: Event) {
    if ((event.target as Element | null)?.closest('dialog')) return;
    this.$close.emit();
  }

  constructor() {
    effect(() => this.#store.connect(this.$incidentId()));
    effect(() => this.tactical.connect(this.$incidentId()));
  }
}
