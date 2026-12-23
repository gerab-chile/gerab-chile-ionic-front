import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { ButtonComponent, IconComponent, TriageChipComponent } from 'src/ui';
import { countsText, MassCasualtyMode, triageCountTiles } from './mass-casualty';
import { MassCasualtyModeSheetComponent } from './mass-casualty-mode-sheet.component';

/**
 * El modo víctimas múltiples en una línea (contrato 68), para el detalle de la emergencia en la central y el panel del
 * oficial: si está activo y desde cuándo, el conteo por color con su nombre, «Ver víctimas» y, para quien puede,
 * «Activar» o «Desactivar» (con su hoja y una nota opcional).
 */
@Component({
  selector: 'app-mass-casualty-mode',
  imports: [ButtonComponent, IconComponent, MassCasualtyModeSheetComponent, TriageChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    @let mode = $mode();
    <div class="flex items-center gap-3">
      <app-icon name="ambulance" [size]="22" [class]="mode?.active ? 'text-accent' : 'text-muted-foreground'" />
      <span class="flex min-w-0 grow flex-col">
        <b class="text-body">Víctimas múltiples</b>
        <span class="text-caption text-muted-foreground">{{ $statusText() }}</span>
      </span>
      @if ($editable()) {
        <button app-button type="button" [variant]="mode?.active ? 'outline' : 'tonal'" (click)="$sheetOpen.set(true)">{{ mode?.active ? 'Desactivar' : 'Activar' }}</button>
      }
    </div>
    @if (mode && (mode.active || mode.counts.total)) {
      <div class="flex flex-wrap items-center gap-1.5" [attr.aria-label]="countsLine()" role="group">
        @for (tile of $tiles(); track tile.label) {
          <app-triage-chip [tone]="tile.tone">{{ tile.label }} · {{ tile.value }}</app-triage-chip>
        }
      </div>
      <button app-button type="button" variant="tonal" class="self-start" (click)="$open.emit()">
        <app-icon name="users" [size]="20" />
        Ver víctimas
      </button>
    }
    <app-mass-casualty-mode-sheet [open]="$sheetOpen()" [incidentId]="$incidentId()" [active]="!!mode?.active" (changed)="$changed.emit($event)" (dismiss)="$sheetOpen.set(false)" />
  `,
})
export class MassCasualtyModeComponent {
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** `massCasualty` del detalle de la emergencia: `null` si nunca se activó. */
  readonly $mode = input<MassCasualtyMode | null | undefined>(null, { alias: 'mode' });
  /** La central, el mando y la tablet de mando lo activan, mientras el parte no esté firmado. */
  readonly $editable = input(false, { alias: 'editable' });
  /** «Ver víctimas». */
  readonly $open = output<void>({ alias: 'open' });
  readonly $changed = output<MassCasualtyMode>({ alias: 'changed' });

  protected readonly $sheetOpen = signal(false);
  protected readonly $tiles = computed(() => triageCountTiles(this.$mode()?.counts));
  protected readonly countsLine = () => countsText(this.$mode()?.counts);
  protected readonly $statusText = computed(() => {
    const mode = this.$mode();
    if (!mode) return 'Para un accidente con muchas víctimas: triage START con tarjetas QR.';
    if (!mode.active) return 'Desactivado · las víctimas y los traslados quedan guardados';
    const by = mode.activatedBy?.name ? ` · ${mode.activatedBy.name}` : '';
    return `Activo desde las ${clockTime(mode.since)}${by}`;
  });
}
