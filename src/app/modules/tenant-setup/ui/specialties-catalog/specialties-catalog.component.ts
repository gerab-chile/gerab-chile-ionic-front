import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  DATA_TABLE,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SkeletonComponent,
  ToastService,
} from 'src/ui';
import { setupErrorMessage, SpecialtiesService, SpecialtyDto } from '../../data-access';

const PREFIX = /^[A-Za-z0-9]{1,6}$/;

/**
 * Catálogo de especialidades del cuerpo (contrato 16), en el paso Compañías. Parte con la plantilla (agua, escala,
 * rescate, HazMat…); se renombran, se les cambia la sigla, se agregan propias y se archivan las que no se usan. Las
 * archivadas no se ofrecen al asignar, pero siguen donde ya estaban.
 */
@Component({
  selector: 'app-specialties-catalog',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent, ...DATA_TABLE],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex items-center gap-2">
      <app-section-label id="specialties-title" class="grow">Especialidades</app-section-label>
      @if ($canManage()) {
        <button app-button variant="text" type="button" (click)="open(null)">
          <app-icon name="plus" [size]="18" />
          Agregar especialidad
        </button>
      }
    </div>
    @if (catalog.error()) {
      <app-notice variant="critical">No pudimos cargar las especialidades. Inténtalo de nuevo.</app-notice>
    } @else {
      <div app-table-card>
        <table app-table aria-labelledby="specialties-title">
          <thead>
            <tr>
              <th app-th>Especialidad</th>
              <th app-th>Sigla</th>
              <th app-th class="hidden md:table-cell">Origen</th>
              @if ($canManage()) {
                <th app-th><span class="sr-only">Editar</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @if (catalog.isLoading() && !catalog.value()) {
              <tr app-tr><td app-td colspan="4"><app-skeleton class="max-w-60" /></td></tr>
            } @else {
              @for (specialty of $visible(); track specialty.id) {
                <tr app-tr>
                  <td app-td>
                    <span class="flex flex-wrap items-center gap-1.5" [class.text-muted-foreground]="specialty.archivedAt">
                      {{ specialty.name }}
                      @if (specialty.archivedAt) {
                        <app-chip>Archivada</app-chip>
                      }
                    </span>
                  </td>
                  <td app-td class="font-mono">{{ specialty.prefix ?? '—' }}</td>
                  <td app-td class="hidden md:table-cell text-muted-foreground">{{ specialty.fromTemplate ? 'De la plantilla' : 'Del cuerpo' }}</td>
                  @if ($canManage()) {
                    <td app-td class="w-12">
                      @if (specialty.archivedAt) {
                        <button app-button variant="text" type="button" (click)="restore(specialty)">Restaurar</button>
                      } @else {
                        <button type="button" class="size-touch text-muted-foreground active:bg-muted flex items-center justify-center rounded-full" [attr.aria-label]="'Editar ' + specialty.name" (click)="open(specialty)">
                          <app-icon name="chevron-right" [size]="20" />
                        </button>
                      }
                    </td>
                  }
                </tr>
              } @empty {
                <tr app-tr><td app-td colspan="4" class="text-muted-foreground">El cuerpo todavía no tiene especialidades.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>
      @if ($archivedCount()) {
        <button app-button variant="text" type="button" class="self-start" (click)="$showArchived.set(!$showArchived())">
          {{ $showArchived() ? 'Ocultar las archivadas' : 'Ver las archivadas (' + $archivedCount() + ')' }}
        </button>
      }
    }

    <app-form-sheet
      [open]="!!$sheet()"
      [title]="$sheet()?.specialty ? 'Editar especialidad' : 'Agregar especialidad'"
      description="La sigla se sugiere al crear un carro de esta especialidad (BF → BF-1)."
      (dismiss)="$sheet.set(null)">
      <form id="specialty-form" class="flex flex-col gap-4" (submit)="$event.preventDefault(); save()" novalidate>
        <app-field label="Nombre" for="specialty-name" hint="Por ejemplo: Rescate en altura." [error]="$nameError()">
          <input app-input id="specialty-name" maxlength="60" [value]="$name()" [invalid]="!!$nameError()" (input)="$name.set($any($event.target).value)" />
        </app-field>
        <app-field label="Sigla (opcional)" for="specialty-prefix" hint="De 1 a 6 letras o números." [error]="$prefixError()">
          <input app-input mono id="specialty-prefix" maxlength="6" autocapitalize="characters" [value]="$prefix()" [invalid]="!!$prefixError()" (input)="$prefix.set($any($event.target).value)" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="critical">
            {{ error.text }}
            @if (error.restoreId) {
              <button app-button variant="text" type="button" (click)="restoreById(error.restoreId)">Restaurar</button>
            }
          </app-notice>
        }
      </form>
      <ng-container sheetActions>
        @if ($sheet()?.specialty; as specialty) {
          <button app-button type="button" variant="text" class="md:mr-auto" (click)="archive(specialty)">Archivar</button>
        }
        <button app-button type="button" variant="outline" (click)="$sheet.set(null)">Cancelar</button>
        <button app-button type="submit" form="specialty-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class SpecialtiesCatalogComponent {
  readonly #api = inject(SpecialtiesService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $canManage = input(false, { alias: 'canManage' });
  /** Cambió el catálogo: la página recarga lo que lo usa. */
  readonly $changed = output<void>({ alias: 'changed' });

  readonly catalog = rxResource({ stream: () => this.#api.list(true) });
  protected readonly $showArchived = signal(false);
  protected readonly $archivedCount = computed(() => (this.catalog.value() ?? []).filter((s) => s.archivedAt).length);
  protected readonly $visible = computed(() => (this.catalog.value() ?? []).filter((s) => this.$showArchived() || !s.archivedAt));

  protected readonly $sheet = signal<{ specialty: SpecialtyDto | null } | null>(null);
  protected readonly $name = signal('');
  protected readonly $prefix = signal('');
  protected readonly $touched = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<{ text: string; restoreId: string | null } | null>(null);
  protected readonly $nameError = computed(() => (this.$touched() && !this.$name().trim() ? 'Escribe el nombre.' : null));
  protected readonly $prefixError = computed(() => (this.$touched() && this.$prefix().trim() && !PREFIX.test(this.$prefix().trim()) ? 'Usa de 1 a 6 letras o números, sin espacios.' : null));
  /** El mismo id si se reintenta: el backend no la crea dos veces. */
  #pendingId: string | null = null;

  protected open(specialty: SpecialtyDto | null) {
    this.$name.set(specialty?.name ?? '');
    this.$prefix.set(specialty?.prefix ?? '');
    this.$touched.set(false);
    this.$error.set(null);
    this.#pendingId = null;
    this.$sheet.set({ specialty });
  }

  protected save() {
    this.$touched.set(true);
    if (this.$nameError() || this.$prefixError() || this.$saving()) return;
    const specialty = this.$sheet()?.specialty;
    const name = this.$name().trim().replace(/\s+/g, ' ');
    const prefix = this.$prefix().trim().toUpperCase() || null;
    this.#pendingId ??= crypto.randomUUID();
    this.$saving.set(true);
    this.$error.set(null);
    const request = specialty ? this.#api.update(specialty.id, { name, prefix }) : this.#api.create({ id: this.#pendingId, name, prefix });
    request.subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$sheet.set(null);
        this.#toast.show(specialty ? `${saved.name} actualizada.` : `${saved.name} agregada.`);
        this.#reload();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details, status } = readApiError(error);
        if (code === 'ID_CONFLICT') this.#pendingId = null;
        else if (status > 0 && status < 500) this.#pendingId = null;
        const restoreId = code === 'SPECIALTY_NAME_TAKEN' && details['archived'] ? String(details['specialtyId'] ?? '') || null : null;
        this.$error.set({ text: setupErrorMessage(error), restoreId });
      },
    });
  }

  protected async archive(specialty: SpecialtyDto) {
    const confirmed = await this.#confirm.ask({
      title: `Archivar ${specialty.name}`,
      message: 'Deja de ofrecerse al asignar. Las compañías, carros y claves que ya la tienen la mantienen. Puedes restaurarla después.',
      confirmText: 'Archivar',
      destructive: true,
    });
    if (!confirmed) return;
    this.#api.archive(specialty.id).subscribe({
      next: () => {
        this.$sheet.set(null);
        this.#toast.show(`${specialty.name} archivada.`);
        this.#reload();
      },
      error: (error) => this.$error.set({ text: setupErrorMessage(error), restoreId: null }),
    });
  }

  protected restore(specialty: SpecialtyDto) {
    this.restoreById(specialty.id);
  }

  protected restoreById(id: string) {
    this.#api.restore(id).subscribe({
      next: (restored) => {
        this.$sheet.set(null);
        this.#toast.show(`${restored.name} restaurada.`);
        this.#reload();
      },
      error: (error) => this.#toast.show(setupErrorMessage(error), 'error'),
    });
  }

  #reload() {
    this.catalog.reload();
    this.$changed.emit();
  }
}
