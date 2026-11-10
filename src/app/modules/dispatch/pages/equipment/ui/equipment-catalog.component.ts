import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, CheckboxComponent, ChipComponent, FieldComponent, HeadingComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService, SKELETONS} from 'src/ui';
import { EquipmentApi, EquipmentItem } from '../../../data-access';

interface Form { name: string; category: string; unit: string; quickReport: boolean }
const BLANK: Form = { name: '', category: '', unit: 'unidad', quickReport: false };

/**
 * Catálogo del material del cuerpo (contrato 10, decisión 2): lo usan todos los carros. «Reporte rápido» marca lo que más
 * se informa (cilindros de ERA, botellas de oxígeno, motobombas): sale primero y en grande en la tablet. Archivar lo
 * saca del catálogo sin borrar su historia; un elemento archivado no se puede asignar a un carro.
 */
@Component({
  selector: 'app-equipment-catalog',
  imports: [...SKELETONS, ButtonComponent, CheckboxComponent, ChipComponent, FieldComponent, HeadingComponent, InputComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-4 border p-4' },
  template: `
    <div class="flex items-center justify-between gap-3">
      <h2 app-heading level="card-title">Catálogo del cuerpo</h2>
      @if (!$editing()) {
        <button app-button type="button" variant="tonal" (click)="startNew()">Nuevo elemento</button>
      }
    </div>

    @if ($editing(); as editing) {
      <form class="flex flex-col gap-3" novalidate (submit)="$event.preventDefault(); save()">
        <app-section-label>{{ editing === 'new' ? 'Nuevo elemento' : 'Editar elemento' }}</app-section-label>
        <app-field label="Nombre" for="item-name" [error]="$submitted() && !$form().name.trim() ? 'Escribe el nombre.' : null" hint="Por ejemplo: Cilindro ERA, Manguera 50 mm.">
          <input app-input id="item-name" maxlength="80" autocomplete="off" [value]="$form().name" (input)="patch({ name: $any($event.target).value })" [invalid]="$submitted() && !$form().name.trim()" />
        </app-field>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Categoría" for="item-category" hint="Opcional: ERA, Mangueras…">
            <input app-input id="item-category" maxlength="40" autocomplete="off" [value]="$form().category" (input)="patch({ category: $any($event.target).value })" />
          </app-field>
          <app-field label="Unidad" for="item-unit" hint="cilindro, tramo, unidad">
            <input app-input id="item-unit" maxlength="20" autocomplete="off" [value]="$form().unit" (input)="patch({ unit: $any($event.target).value })" />
          </app-field>
        </div>
        <app-checkbox [checked]="$form().quickReport" (checkedChange)="patch({ quickReport: $event })">Reporte rápido: sale primero y en grande en la tablet</app-checkbox>
        @if ($error()) {
          <app-notice variant="critical">{{ $error() }}</app-notice>
        }
        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="outline" [disabled]="$saving()" (click)="cancel()">Cancelar</button>
          <button app-button type="submit" [loading]="$saving()">{{ editing === 'new' ? 'Crear' : 'Guardar' }}</button>
          @if (editing !== 'new') {
            <span class="grow"></span>
            <button app-button type="button" variant="text" [disabled]="$saving()" (click)="toggleArchive(editing)">{{ editing.archivedAt ? 'Reactivar' : 'Archivar' }}</button>
          }
        </div>
      </form>
    }

    @if ($failed()) {
      <app-notice variant="critical">No pudimos cargar el catálogo.</app-notice>
    } @else if ($loading() && !$items().length) {
      <app-list-skeleton [rows]="5" action label="Cargando el catálogo…" />
    } @else {
      <ul class="flex flex-col">
        @for (item of $active(); track item.id; let first = $first) {
          <li class="flex items-center gap-3 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <div class="flex min-w-0 grow flex-col">
              <span class="text-body font-bold">{{ item.name }}</span>
              <span class="text-caption text-muted-foreground">{{ item.category ? item.category + ' · ' : '' }}por {{ item.unit }}</span>
            </div>
            @if (item.quickReport) {
              <app-chip variant="info">Reporte rápido</app-chip>
            }
            <button app-button type="button" variant="text" [attr.aria-label]="'Editar ' + item.name" (click)="edit(item)">Editar</button>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground py-2">El catálogo está vacío. Crea los elementos que llevan los carros.</li>
        }
      </ul>
      @if ($archived().length) {
        <section class="flex flex-col gap-1" aria-labelledby="archived-title">
          <h3 id="archived-title"><app-section-label>Archivados</app-section-label></h3>
          @for (item of $archived(); track item.id) {
            <div class="text-caption text-muted-foreground flex items-center justify-between gap-3">
              <span class="truncate">{{ item.name }}</span>
              <button app-button type="button" variant="text" [attr.aria-label]="'Editar ' + item.name" (click)="edit(item)">Editar</button>
            </div>
          }
        </section>
      }
    }
  `,
})
export class EquipmentCatalogComponent {
  readonly #api = inject(EquipmentApi);
  readonly #toast = inject(ToastService);

  readonly $items = input.required<readonly EquipmentItem[]>({ alias: 'items' });
  readonly $loading = input(false, { alias: 'loading' });
  readonly $failed = input(false, { alias: 'failed' });
  /** El catálogo cambió: la página lo vuelve a pedir (y el material del carro, por los nombres). */
  readonly $changed = output<void>({ alias: 'changed' });

  protected readonly $active = computed(() => this.$items().filter((item) => !item.archivedAt).sort(byQuickReportThenName));
  protected readonly $archived = computed(() => this.$items().filter((item) => !!item.archivedAt));

  protected readonly $editing = signal<EquipmentItem | 'new' | null>(null);
  protected readonly $form = signal<Form>(BLANK);
  protected readonly $submitted = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);

  protected startNew() {
    this.#open('new', BLANK);
  }

  protected edit(item: EquipmentItem) {
    this.#open(item, { name: item.name, category: item.category ?? '', unit: item.unit, quickReport: item.quickReport });
  }

  protected cancel() {
    this.$editing.set(null);
  }

  protected patch(change: Partial<Form>) {
    this.$form.update((form) => ({ ...form, ...change }));
  }

  protected save() {
    const editing = this.$editing();
    this.$submitted.set(true);
    const form = this.$form();
    const name = form.name.trim();
    if (!editing || !name) return;
    const body = { name, category: form.category.trim() || null, unit: form.unit.trim() || 'unidad', quickReport: form.quickReport };
    this.$saving.set(true);
    this.$error.set(null);
    const request = editing === 'new' ? this.#api.createItem(body) : this.#api.updateItem(editing.id, body);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (item) => {
        this.$editing.set(null);
        this.#toast.show(editing === 'new' ? `«${item.name}» quedó en el catálogo.` : `«${item.name}» quedó guardado.`, 'success');
        this.$changed.emit();
      },
      error: (error) => this.$error.set(catalogError(error)),
    });
  }

  protected toggleArchive(item: EquipmentItem) {
    this.$saving.set(true);
    this.$error.set(null);
    this.#api
      .updateItem(item.id, { archived: !item.archivedAt })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.$editing.set(null);
          this.#toast.show(saved.archivedAt ? `«${saved.name}» quedó archivado. Ya no se puede asignar a un carro.` : `«${saved.name}» volvió al catálogo.`, 'success');
          this.$changed.emit();
        },
        error: (error) => this.$error.set(catalogError(error)),
      });
  }

  #open(editing: EquipmentItem | 'new', form: Form) {
    this.$editing.set(editing);
    this.$form.set(form);
    this.$submitted.set(false);
    this.$error.set(null);
  }
}

function byQuickReportThenName(a: EquipmentItem, b: EquipmentItem): number {
  return Number(b.quickReport) - Number(a.quickReport) || a.name.localeCompare(b.name, 'es');
}

function catalogError(error: unknown): string {
  const { code, status } = readApiError(error);
  if (code === 'DUPLICATE_VALUE') return 'Ya hay un elemento con ese nombre en el catálogo.';
  if (code === 'EQUIPMENT_ITEM_NOT_FOUND') return 'Ese elemento ya no existe. Actualiza la página.';
  return status === 0 ? 'No hay conexión. Vuelve a intentarlo.' : 'No pudimos guardar el elemento. Vuelve a intentarlo.';
}
