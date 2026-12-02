import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FieldComponent, FormSheetComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';
import { equipmentErrorText, PersonEquipment, SizeSet } from './equipment';
import { EquipmentInventoryApi } from './equipment.api';

/** Para quién: `null` = las mías; un id = las de un voluntario (oficial). */
export type SizesTarget = Readonly<{ firefighterId: string | null; name?: string; current: PersonEquipment['sizes'] }>;

/**
 * «Mis tallas» (contrato 50): una talla por juego del cuerpo (Ropa, Calzado, Guantes…), elegida de su lista. Se guarda
 * una vez y vale para todo lo que usa ese juego.
 */
@Component({
  selector: 'app-equipment-sizes-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$target()?.firefighterId ? 'Tallas' : 'Mis tallas'" [description]="$target()?.firefighterId ? ($target()?.name ?? null) : 'Con ellas, la compañía te entrega la talla correcta.'" (dismiss)="dismiss.emit()">
      <form id="equipment-sizes-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @for (set of $sets(); track set.id) {
          <app-field [label]="set.name" [for]="'size-' + set.id">
            <select app-select [id]="'size-' + set.id" [value]="$values()[set.id] ?? ''" (change)="pick(set.id, $any($event.target).value)">
              <option value="">Sin talla</option>
              @for (size of set.sizes; track size) {
                <option [value]="size">{{ size }}</option>
              }
            </select>
          </app-field>
        } @empty {
          <p class="text-body text-muted-foreground">El cuerpo todavía no define juegos de tallas.</p>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="equipment-sizes-form" [loading]="$saving()" [disabled]="!$sets().length">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class EquipmentSizesSheetComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<SizesTarget | null>(null, { alias: 'target' });
  readonly saved = output<PersonEquipment>();
  readonly dismiss = output<void>();

  protected readonly $sets = signal<readonly SizeSet[]>([]);
  protected readonly $values = signal<Readonly<Record<string, string>>>({});
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  constructor() {
    effect(() => {
      const target = this.$target();
      if (!target) return;
      untracked(() => {
        this.$error.set(null);
        this.$values.set(Object.fromEntries(target.current.map((s) => [s.sizeSetId, s.size])));
        this.#api.sizeSets().subscribe({ next: (sets) => this.$sets.set(sets.filter((s) => !s.archived)), error: () => this.$sets.set([]) });
      });
    });
  }

  protected pick(setId: string, size: string) {
    this.$values.update((values) => ({ ...values, [setId]: size }));
  }

  protected save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    const sizes = Object.entries(this.$values())
      .filter(([, size]) => !!size)
      .map(([sizeSetId, size]) => ({ sizeSetId, size }));
    const request: Observable<PersonEquipment> = target.firefighterId ? this.#api.saveSizesFor(target.firefighterId, sizes) : this.#api.saveMySizes(sizes);
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show('Tallas guardadas.', 'success');
        this.saved.emit(saved);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(equipmentErrorText(code, status, details));
      },
    });
  }
}
