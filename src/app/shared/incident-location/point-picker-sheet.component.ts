import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ThemeService } from 'src/app/core/services/theme.service';
import { ButtonComponent, FormSheetComponent, MapComponent, MapMarker, MapPoint } from 'src/ui';
import { environment } from 'src/environments/environment';

/**
 * «Marcar en el mapa» (contrato 41): cuando la dirección no aparece en el autocompletado, la central toca el mapa y la
 * emergencia nace con punto. Tocar otra vez lo mueve; «Usar este punto» lo deja.
 */
@Component({
  selector: 'app-point-picker-sheet',
  imports: [ButtonComponent, FormSheetComponent, MapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" title="Marcar en el mapa" [description]="$label() ? 'Dónde queda «' + $label() + '». Toca el mapa para marcar el punto.' : 'Toca el mapa para marcar dónde es la emergencia.'" [autofocus]="false" (dismiss)="$dismiss.emit()">
      @if ($open()) {
        <app-map [fullscreen]="false"
          class="rounded-card border-border h-96 border"
          label="Mapa para marcar la emergencia"
          [tilesUrl]="tilesUrl"
          [dark]="$dark()"
          [center]="$center()"
          [zoom]="15"
          [fit]="false"
          [markers]="$markers()"
          [focus]="$point()"
          [pickable]="true"
          (pick)="$point.set($event)" />
      }
      <p class="text-caption text-muted-foreground" role="status">{{ $point() ? 'Punto marcado. Toca otra vez para moverlo.' : 'Aún no hay punto.' }}</p>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Volver</button>
        <button app-button type="button" [disabled]="!$point()" (click)="use()">Usar este punto</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class PointPickerSheetComponent {
  readonly #theme = inject(ThemeService);

  readonly $open = input(false, { alias: 'open' });
  /** El punto que ya había, si lo hay. */
  readonly $initial = input<MapPoint | null>(null, { alias: 'point' });
  /** Dónde centrar sin punto (el cuartel o el cuerpo). */
  readonly $near = input<MapPoint | null>(null, { alias: 'near' });
  /** La dirección escrita, para la descripción. */
  readonly $label = input<string>('', { alias: 'label' });
  readonly $picked = output<MapPoint>({ alias: 'picked' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $point = signal<MapPoint | null>(null);
  protected readonly $center = computed<MapPoint>(() => this.$point() ?? this.$near() ?? environment.mapDefaultCenter);
  protected readonly $markers = computed<MapMarker[]>(() => {
    const point = this.$point();
    return point ? [{ id: 'picked', kind: 'incident', point, label: '', title: 'Punto de la emergencia', tone: 'alarm', selected: true }] : [];
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const initial = this.$initial();
      untracked(() => this.$point.set(initial));
    });
  }

  protected use() {
    const point = this.$point();
    if (point) this.$picked.emit(point);
  }
}
