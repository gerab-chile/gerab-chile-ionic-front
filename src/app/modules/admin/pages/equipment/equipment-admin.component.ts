import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { CatalogItem, EquipmentInventoryApi, equipmentErrorText, EquipmentSettings, SizeSet } from 'src/app/shared/equipment';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

interface ItemForm {
  name: string;
  category: string;
  unit: string;
  tracking: 'QUANTITY' | 'UNIT';
  personal: boolean;
  basic: boolean;
  /** Contrato 53: «Se pide en: forestal» (solo prendas de cargo). */
  wildland: boolean;
  /** Contrato 54: motobombas, motosierras y generadores: sus cargas van a la logística. */
  usesFuel: boolean;
  lifeMonths: string;
  inspectionMonths: string;
  sizeSetId: string;
  quickReport: boolean;
}

const BLANK: ItemForm = { name: '', category: '', unit: 'unidad', tracking: 'UNIT', personal: true, basic: false, wildland: false, usesFuel: false, lifeMonths: '120', inspectionMonths: '12', sizeSetId: '', quickReport: false };

/**
 * Administración › «Catálogo de equipo» (T-078 · contrato 50, `tenant-settings:manage`): el catálogo del cuerpo (el
 * mismo del material de los carros) con el control por cantidad o por pieza, la prenda de cargo, la vida útil, la
 * inspección, el juego de tallas y el equipo básico; los juegos de tallas; y los avisos de vencimiento e inspección.
 */
@Component({
  selector: 'app-equipment-admin',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[2fr_1fr]' },
  template: `
    <div class="col-span-full flex flex-wrap items-center gap-3">
      <h1 app-heading class="grow">Catálogo de equipo</h1>
      <button app-button type="button" (click)="open(null)">
        <app-icon name="plus" [size]="20" />
        Nuevo elemento
      </button>
    </div>

    <div class="flex flex-col gap-3">
      <app-segmented class="w-full" label="Qué ver" [options]="filters" [(value)]="$filter" />
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      @if ($items(); as items) {
        @for (item of $visible(); track item.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1.5 border p-4" [attr.aria-label]="item.name">
            <div class="flex flex-wrap items-start gap-2">
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body">{{ item.name }}</b>
                <span class="text-caption text-muted-foreground">{{ summary(item) }}</span>
              </div>
              @if (item.archivedAt) {
                <app-chip><app-icon name="archive" [size]="14" />Archivado</app-chip>
              } @else {
                @if (item.personal) {
                  <app-chip variant="info"><app-icon name="hard-hat" [size]="14" />Prenda de cargo</app-chip>
                }
                @if (item.basic) {
                  <app-chip variant="warning"><app-icon name="flag" [size]="14" />Equipo básico</app-chip>
                }
                @if (item.requiredFor?.includes('WILDLAND')) {
                  <app-chip variant="warning"><app-icon name="flame" [size]="14" />Se pide en: forestal</app-chip>
                }
              }
              @if (item.usesFuel) {
                <app-chip variant="info"><app-icon name="fuel" [size]="14" />Usa combustible</app-chip>
              }
            </div>
            <div class="flex flex-wrap gap-2">
              @if (!item.archivedAt) {
                <button app-button type="button" variant="text" (click)="open(item)">Editar</button>
              }
              <button app-button type="button" variant="text" [loading]="$busy() === item.id" (click)="archive(item)">{{ item.archivedAt ? 'Restaurar' : 'Archivar' }}</button>
            </div>
          </article>
        } @empty {
          <app-empty-state icon="shirt" title="Nada en este filtro" description="Agrega el equipo de protección personal del cuerpo con su vida útil y su inspección." />
        }
        <p class="text-caption text-muted-foreground">Es el mismo catálogo del material de los carros. Lo que no es prenda de cargo sigue igual en la tablet y la central.</p>
      } @else if (!$error()) {
        <app-list-skeleton rows="5" label="Cargando el catálogo…" />
      }
    </div>

    <div class="flex flex-col gap-3.5">
      <!-- Juegos de tallas -->
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="size-sets-title">
        <div class="flex items-center gap-2">
          <app-section-label id="size-sets-title" class="grow">Juegos de tallas</app-section-label>
          <button app-button type="button" variant="text" (click)="openSet(null)">
            <app-icon name="plus" [size]="18" />
            Nuevo
          </button>
        </div>
        @for (set of $sets(); track set.id) {
          <div class="flex items-center gap-2" [class.opacity-60]="set.archived">
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ set.name }}{{ set.archived ? ' (archivado)' : '' }}</b>
              <span class="text-caption text-muted-foreground font-mono">{{ set.sizes.join(' · ') }}</span>
            </span>
            @if (!set.archived) {
              <button app-button type="button" variant="text" (click)="openSet(set)">Editar</button>
            }
            <button app-button type="button" variant="text" [loading]="$busy() === set.id" (click)="archiveSet(set)">{{ set.archived ? 'Restaurar' : 'Archivar' }}</button>
          </div>
        } @empty {
          <p class="text-caption text-muted-foreground">Sin juegos. Crea «Ropa» (S, M, L, XL) y «Calzado» (38 a 46).</p>
        }
      </section>

      <!-- Avisos -->
      @if ($settings(); as settings) {
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="equipment-settings">
          <app-section-label id="equipment-settings">Avisos</app-section-label>
          <app-field label="«Por vencer» desde" for="equipment-expiring" hint="Días antes del vencimiento, entre 30 y 365.">
            <input app-input mono id="equipment-expiring" type="number" inputmode="numeric" min="30" max="365" [value]="$expiringDays()" (input)="$expiringDays.set(+$any($event.target).value)" />
          </app-field>
          <div class="min-h-touch text-body flex items-center gap-2">
            <app-toggle ariaLabel="Resumen diario a la compañía" [checked]="$notifyCompany()" (changed)="$notifyCompany.set($event)" />
            Resumen diario a la compañía con lo nuevo por vencer y vencido
          </div>
          <div class="min-h-touch text-body flex items-center gap-2">
            <app-toggle ariaLabel="Inspecciones del mes" [checked]="$inspectionSummary()" (changed)="$inspectionSummary.set($event)" />
            Inspecciones del mes, el día 1
          </div>
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$savingSettings()" (click)="saveSettings(settings)">
            <app-icon name="save" [size]="20" />
            Guardar avisos
          </button>
        </section>
      }
    </div>

    <!-- Elemento -->
    <app-form-sheet [open]="$sheetOpen()" [title]="$editing() ? 'Editar elemento' : 'Nuevo elemento'" (dismiss)="$sheetOpen.set(false)">
      <form id="equipment-item-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Nombre" for="item-name" [error]="$nameError()" hint="Por ejemplo: Chaquetón estructural, Casco, Botas.">
          <input app-input id="item-name" autocomplete="off" maxlength="80" enterkeyhint="next" [value]="$form().name" [invalid]="!!$nameError()" (input)="patch({ name: $any($event.target).value })" />
        </app-field>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Categoría (opcional)" for="item-category">
            <input app-input id="item-category" autocomplete="off" maxlength="40" [value]="$form().category" (input)="patch({ category: $any($event.target).value })" />
          </app-field>
          <app-field label="Unidad" for="item-unit" hint="unidad, par, juego">
            <input app-input id="item-unit" autocomplete="off" maxlength="20" [value]="$form().unit" (input)="patch({ unit: $any($event.target).value })" />
          </app-field>
        </div>
        <app-field label="Control" for="item-tracking" [hint]="$form().tracking === 'UNIT' ? 'Cada pieza con N° de serie, vencimiento e inspección.' : 'Solo la cantidad, como hoy en los carros.'">
          <select app-select id="item-tracking" [value]="$form().tracking" (change)="patch({ tracking: $any($event.target).value })">
            <option value="UNIT">Por pieza (N° de serie)</option>
            <option value="QUANTITY">Por cantidad</option>
          </select>
        </app-field>
        <app-checkbox [checked]="$form().personal" (checkedChange)="patch({ personal: $event, basic: $event && $form().basic })">Prenda de cargo: se entrega a cada voluntario</app-checkbox>
        @if (!$form().personal) {
          <app-checkbox [checked]="$form().usesFuel" (checkedChange)="patch({ usesFuel: $event })">Usa combustible (motobomba, motosierra, generador): sus cargas se registran en la logística.</app-checkbox>
        }
        @if ($form().personal) {
          <app-checkbox [checked]="$form().basic" (checkedChange)="patch({ basic: $event })">Equipo básico: todo voluntario activo debe tenerlo</app-checkbox>
          <!-- El backend hoy acepta «Se pide en: forestal» solo al crear la prenda (contrato 53). -->
          <app-checkbox [checked]="$form().wildland" [disabled]="!!$editing()" (checkedChange)="patch({ wildland: $event })">Se pide en: forestal. En un incendio forestal se avisa a quien no lo tiene o lo tiene vencido.</app-checkbox>
          @if ($editing()) {
            <p class="text-caption text-muted-foreground">Por ahora se elige al crear la prenda.</p>
          }
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Vida útil en meses" for="item-life" hint="Desde la fabricación. Vacío: no vence. NFPA 1851: 120.">
            <input app-input mono id="item-life" type="number" inputmode="numeric" min="1" max="360" [value]="$form().lifeMonths" (input)="patch({ lifeMonths: $any($event.target).value })" />
          </app-field>
          @if ($form().tracking === 'UNIT') {
            <app-field label="Inspección cada (meses)" for="item-inspection" hint="Vacío: sin inspección.">
              <input app-input mono id="item-inspection" type="number" inputmode="numeric" min="1" max="60" [value]="$form().inspectionMonths" (input)="patch({ inspectionMonths: $any($event.target).value })" />
            </app-field>
          }
        </div>
        <app-field label="Juego de tallas" for="item-size-set">
          <select app-select id="item-size-set" [value]="$form().sizeSetId" (change)="patch({ sizeSetId: $any($event.target).value })">
            <option value="">Sin talla</option>
            @for (set of $activeSets(); track set.id) {
              <option [value]="set.id">{{ set.name }} ({{ set.sizes.join(', ') }})</option>
            }
          </select>
        </app-field>
        <app-checkbox [checked]="$form().quickReport" (checkedChange)="patch({ quickReport: $event })">Reporte rápido en la tablet del carro</app-checkbox>
        @if ($editing() && $lifeChanged()) {
          <app-notice variant="info">Al guardar cambia el vencimiento de las piezas que no tienen una fecha corregida a mano.</app-notice>
        }
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheetOpen.set(false)">Volver</button>
        <button app-button type="submit" form="equipment-item-form" [loading]="$saving()">Guardar elemento</button>
      </ng-container>
    </app-form-sheet>

    <!-- Juego de tallas -->
    <app-form-sheet [open]="$setOpen()" [title]="$editingSet() ? 'Editar juego de tallas' : 'Nuevo juego de tallas'" (dismiss)="$setOpen.set(false)">
      <form id="size-set-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveSet()">
        <app-field label="Nombre" for="set-name" hint="Por ejemplo: Ropa, Calzado, Guantes.">
          <input app-input id="set-name" autocomplete="off" maxlength="40" enterkeyhint="next" [value]="$setName()" (input)="$setName.set($any($event.target).value)" />
        </app-field>
        <app-field label="Tallas, en orden" for="set-sizes" hint="Separadas por coma: S, M, L, XL">
          <input app-input mono id="set-sizes" autocomplete="off" maxlength="300" enterkeyhint="done" [value]="$setSizes()" (input)="$setSizes.set($any($event.target).value)" />
        </app-field>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$setOpen.set(false)">Volver</button>
        <button app-button type="submit" form="size-set-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class EquipmentAdminComponent {
  readonly #api = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  protected readonly filters: SegmentedOption<'personal' | 'all' | 'archived'>[] = [
    { value: 'personal', label: 'Prendas de cargo' },
    { value: 'all', label: 'Todo' },
    { value: 'archived', label: 'Archivados' },
  ];
  protected readonly $filter = signal<'personal' | 'all' | 'archived'>('personal');
  protected readonly $items = signal<readonly CatalogItem[] | null>(null);
  protected readonly $sets = signal<readonly SizeSet[]>([]);
  protected readonly $activeSets = computed(() => this.$sets().filter((s) => !s.archived));
  protected readonly $settings = signal<EquipmentSettings | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $visible = computed(() => {
    const filter = this.$filter();
    return (this.$items() ?? [])
      .filter((i) => (filter === 'archived' ? !!i.archivedAt : !i.archivedAt && (filter === 'all' || i.personal)))
      .sort((a, b) => Number(b.basic) - Number(a.basic) || a.name.localeCompare(b.name, 'es'));
  });

  // Elemento
  protected readonly $sheetOpen = signal(false);
  protected readonly $editing = signal<CatalogItem | null>(null);
  protected readonly $form = signal<ItemForm>(BLANK);
  protected readonly $nameError = signal<string | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $lifeChanged = computed(() => {
    const editing = this.$editing();
    return !!editing && String(editing.lifeMonths ?? '') !== this.$form().lifeMonths.trim();
  });

  // Juego de tallas
  protected readonly $setOpen = signal(false);
  protected readonly $editingSet = signal<SizeSet | null>(null);
  protected readonly $setName = signal('');
  protected readonly $setSizes = signal('');

  // Avisos
  protected readonly $expiringDays = signal(90);
  protected readonly $notifyCompany = signal(true);
  protected readonly $inspectionSummary = signal(true);
  protected readonly $savingSettings = signal(false);

  constructor() {
    this.#loadItems();
    this.#loadSets();
    this.#api.settings().subscribe({ next: (s) => this.#applySettings(s), error: (e) => this.#fail(e) });
  }

  protected summary(item: CatalogItem): string {
    const parts = [item.category, item.tracking === 'UNIT' ? 'por pieza' : `por ${item.unit}`];
    if (item.lifeMonths) parts.push(`vida útil ${item.lifeMonths} meses`);
    if (item.inspectionMonths) parts.push(`inspección cada ${item.inspectionMonths} meses`);
    if (item.sizeSet) parts.push(`tallas: ${item.sizeSet.name}`);
    return parts.filter(Boolean).join(' · ');
  }

  protected open(item: CatalogItem | null) {
    this.$editing.set(item);
    this.$nameError.set(null);
    this.$sheetError.set(null);
    this.$form.set(
      item
        ? {
            name: item.name,
            category: item.category ?? '',
            unit: item.unit,
            tracking: item.tracking,
            personal: item.personal,
            basic: item.basic,
            wildland: !!item.requiredFor?.includes('WILDLAND'),
            usesFuel: !!item.usesFuel,
            lifeMonths: item.lifeMonths ? String(item.lifeMonths) : '',
            inspectionMonths: item.inspectionMonths ? String(item.inspectionMonths) : '',
            sizeSetId: item.sizeSet?.id ?? '',
            quickReport: item.quickReport,
          }
        : BLANK,
    );
    this.$sheetOpen.set(true);
  }

  protected patch(change: Partial<ItemForm>) {
    this.$form.update((form) => ({ ...form, ...change }));
  }

  protected save() {
    const form = this.$form();
    const name = form.name.trim();
    this.$nameError.set(name ? null : 'Escribe el nombre.');
    if (!name || this.$saving()) return;
    const months = (value: string) => (value.trim() ? Number(value) : null);
    const body = {
      name,
      category: form.category.trim() || null,
      unit: form.unit.trim() || 'unidad',
      tracking: form.tracking,
      personal: form.personal,
      basic: form.personal && form.basic,
      lifeMonths: months(form.lifeMonths),
      inspectionMonths: form.tracking === 'UNIT' ? months(form.inspectionMonths) : null,
      sizeSetId: form.sizeSetId || null,
      quickReport: form.quickReport,
      usesFuel: !form.personal && form.usesFuel,
    };
    const editing = this.$editing();
    this.#save(editing ? this.#api.updateItem(editing.id, { ...body, version: editing.version }) : this.#api.createItem({ ...body, requiredFor: form.personal && form.wildland ? ['WILDLAND'] : [] }), editing ? `«${name}» quedó guardado.` : `«${name}» quedó en el catálogo.`, () => {
      this.$sheetOpen.set(false);
      this.#loadItems();
    });
  }

  protected archive(item: CatalogItem) {
    this.$busy.set(item.id);
    this.#api
      .updateItem(item.id, { archived: !item.archivedAt })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.#toast.show(saved.archivedAt ? `«${saved.name}» quedó archivado. Lo entregado sigue asignado.` : `«${saved.name}» volvió al catálogo.`, 'success');
          this.#loadItems();
        },
        error: (error) => this.#toastError(error),
      });
  }

  protected openSet(set: SizeSet | null) {
    this.$editingSet.set(set);
    this.$setName.set(set?.name ?? '');
    this.$setSizes.set(set?.sizes.join(', ') ?? '');
    this.$sheetError.set(null);
    this.$setOpen.set(true);
  }

  protected saveSet() {
    const name = this.$setName().trim();
    const sizes = this.$setSizes()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name || !sizes.length) return this.$sheetError.set('Escribe el nombre y al menos una talla.');
    if (new Set(sizes.map((s) => s.toLowerCase())).size !== sizes.length) return this.$sheetError.set('Hay tallas repetidas.');
    const editing = this.$editingSet();
    this.#save(editing ? this.#api.updateSizeSet(editing.id, editing.version, name, sizes) : this.#api.createSizeSet(name, sizes), `Juego «${name}» guardado.`, () => {
      this.$setOpen.set(false);
      this.#loadSets();
    });
  }

  protected archiveSet(set: SizeSet) {
    this.$busy.set(set.id);
    this.#api
      .archiveSizeSet(set.id, !set.archived)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => this.#loadSets(), error: (error) => this.#toastError(error) });
  }

  protected saveSettings(settings: EquipmentSettings) {
    const expiringDays = this.$expiringDays();
    if (!(expiringDays >= 30 && expiringDays <= 365)) return this.#toast.show('«Por vencer» va entre 30 y 365 días.', 'error');
    this.$savingSettings.set(true);
    this.#api
      .saveSettings({ version: settings.version, expiringDays, notifyCompany: this.$notifyCompany(), inspectionSummary: this.$inspectionSummary() })
      .pipe(finalize(() => this.$savingSettings.set(false)))
      .subscribe({
        next: (saved) => {
          this.#applySettings(saved);
          this.#toast.show('Avisos guardados.', 'success');
        },
        error: (error) => {
          this.#toastError(error);
          if (readApiError(error).code === 'STALE_UPDATE') this.#api.settings().subscribe({ next: (s) => this.#applySettings(s) });
        },
      });
  }

  #save(request: Observable<unknown>, success: string, done: () => void) {
    this.$saving.set(true);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$sheetError.set(equipmentErrorText(code, status, details));
        if (code === 'STALE_UPDATE') {
          this.#loadItems();
          this.#loadSets();
        }
      },
    });
  }

  #applySettings(settings: EquipmentSettings) {
    this.$settings.set(settings);
    this.$expiringDays.set(settings.expiringDays);
    this.$notifyCompany.set(settings.notifyCompany);
    this.$inspectionSummary.set(settings.inspectionSummary);
  }

  #loadItems() {
    this.#api.catalog().subscribe({ next: (items) => this.$items.set(items), error: (e) => this.#fail(e) });
  }

  #loadSets() {
    this.#api.sizeSets().subscribe({ next: (sets) => this.$sets.set(sets), error: () => undefined });
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(equipmentErrorText(code, status, details), 'error');
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.$error.set(equipmentErrorText(code, status, details));
  }
}
