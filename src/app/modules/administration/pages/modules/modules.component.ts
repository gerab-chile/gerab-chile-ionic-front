import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize, Observable } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { PaginationMeta } from 'src/app/core/standarized-response';
import {
  ButtonComponent,
  CodeComponent,
  ConfirmService,
  DATA_TABLE,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  PaginationTableComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { CatalogService, ModuleDto } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';

const PER_PAGE = 10;

/** Módulos del sistema de permisos (plataforma). */
@Component({
  selector: 'app-modules',
  templateUrl: './modules.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    HeadingComponent,
    CodeComponent,
    ButtonComponent,
    IconComponent,
    InputComponent,
    FieldComponent,
    NoticeComponent,
    SkeletonComponent,
    EmptyStateComponent,
    PaginationTableComponent,
  ],
})
export class ModulesComponent {
  readonly #catalog = inject(CatalogService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $page = signal(1);
  readonly $list = signal<ModuleDto[]>([]);
  readonly $pagination = signal<PaginationMeta | null>(null);
  readonly $loading = signal(true);
  readonly $listError = signal<string | null>(null);
  readonly $selected = signal<ModuleDto | null>(null);
  readonly $mode = signal<'view' | 'create' | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);

  readonly $can = computed(() => {
    this.#whoami.$whoami();
    return {
      create: this.#access.can(PERMISSIONS.MODULES.CREATE),
      update: this.#access.can(PERMISSIONS.MODULES.UPDATE),
      delete: this.#access.can(PERMISSIONS.MODULES.DELETE),
    };
  });

  readonly nameControl = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] });
  readonly createForm = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]+$/)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
  });

  constructor() {
    this.load();
  }

  load() {
    this.$loading.set(true);
    this.$listError.set(null);
    this.#catalog
      .modules({ page: this.$page(), perPage: PER_PAGE })
      .pipe(finalize(() => this.$loading.set(false)))
      .subscribe({
        next: (response) => {
          this.$list.set(response.data);
          this.$pagination.set(response.pagination);
        },
        error: (error) => this.$listError.set(adminErrorMessage(error, 'No pudimos cargar los módulos. Inténtalo de nuevo.')),
      });
  }

  goToPage(page: number) {
    this.$page.set(page);
    this.load();
  }

  open(module: ModuleDto) {
    this.$selected.set(module);
    this.nameControl.reset(module.name);
    this.$formError.set(null);
    this.$mode.set('view');
  }

  startCreate() {
    this.$selected.set(null);
    this.createForm.reset({ code: '', name: '' });
    this.$formError.set(null);
    this.$mode.set('create');
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
  }

  create() {
    if (this.createForm.invalid) return this.createForm.markAllAsTouched();
    const { code, name } = this.createForm.getRawValue();
    this.#run(this.#catalog.createModule({ code: code.trim().toUpperCase(), name: name.trim() }), 'Módulo creado.', () => this.close());
  }

  rename() {
    const module = this.$selected();
    if (!module || this.nameControl.invalid) return this.nameControl.markAsTouched();
    const name = this.nameControl.value.trim();
    this.#run(this.#catalog.renameModule(module.id, name), 'Módulo actualizado.', () => this.$selected.set({ ...module, name }));
  }

  async remove() {
    const module = this.$selected();
    if (!module) return;
    const accepted = await this.#confirm.ask({
      title: 'Eliminar módulo',
      message: `Se eliminará el módulo «${module.name}» (${module.code}).`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (accepted) this.#run(this.#catalog.deleteModule(module.id), 'Módulo eliminado.', () => this.close());
  }

  #run(request: Observable<unknown>, message: string, after: () => void) {
    this.$saving.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(message, 'success');
        after();
        this.load();
      },
      error: (error) => this.$formError.set(adminErrorMessage(error)),
    });
  }

  createError(name: 'code' | 'name'): string | null {
    const control = this.createForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Usa solo letras, números, guion o guion bajo.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }
}
