import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import {
  ButtonComponent,
  ChipComponent,
  CodeComponent,
  ConfirmService,
  EmptyStateComponent,
  FieldComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { ModulePermissionsDto, PermissionDto, RolesService, CatalogService } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';

type Selected = Readonly<{ permission: PermissionDto; module: ModulePermissionsDto }>;

/** Catálogo de permisos agrupado por módulo (plataforma). */
@Component({
  selector: 'app-permissions',
  templateUrl: './permissions.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    HeadingComponent,
    ChipComponent,
    CodeComponent,
    ButtonComponent,
    IconComponent,
    InputComponent,
    SelectComponent,
    FieldComponent,
    NoticeComponent,
    SkeletonComponent,
    EmptyStateComponent,
  ],
})
export class PermissionsComponent {
  readonly #roles = inject(RolesService);
  readonly #catalog = inject(CatalogService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly search = new FormControl('', { nonNullable: true });
  readonly #search = toSignal(this.search.valueChanges, { initialValue: '' });
  readonly $modules = signal<ModulePermissionsDto[] | null>(null);
  readonly $listError = signal<string | null>(null);
  readonly $selected = signal<Selected | null>(null);
  readonly $mode = signal<'view' | 'create' | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);

  readonly $can = computed(() => {
    this.#whoami.$whoami();
    return {
      create: this.#access.can(PERMISSIONS.PERMISSIONS.CREATE),
      update: this.#access.can(PERMISSIONS.PERMISSIONS.UPDATE),
      delete: this.#access.can(PERMISSIONS.PERMISSIONS.DELETE),
    };
  });

  /** Filtro local por nombre o código (el backend no pagina este catálogo). */
  readonly $filtered = computed(() => {
    const term = this.#search().trim().toLowerCase();
    const modules = this.$modules() ?? [];
    if (!term) return modules;
    return modules
      .map((module) => ({
        ...module,
        permissions: module.moduleName.toLowerCase().includes(term)
          ? module.permissions
          : module.permissions.filter((p) => p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term)),
      }))
      .filter((module) => module.permissions.length);
  });
  readonly $total = computed(() => (this.$modules() ?? []).reduce((sum, module) => sum + module.permissions.length, 0));

  readonly nameControl = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] });
  readonly createForm = inject(FormBuilder).nonNullable.group({
    moduleId: ['', Validators.required],
    code: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
  });

  constructor() {
    this.load();
  }

  load() {
    this.$listError.set(null);
    this.#roles.permissionCatalog().subscribe({
      next: (modules) => this.$modules.set(modules),
      error: (error) => this.$listError.set(adminErrorMessage(error, 'No pudimos cargar los permisos. Inténtalo de nuevo.')),
    });
  }

  open(module: ModulePermissionsDto, permission: PermissionDto) {
    this.$selected.set({ module, permission });
    this.nameControl.reset(permission.name);
    this.$formError.set(null);
    this.$mode.set('view');
  }

  startCreate() {
    this.$selected.set(null);
    this.createForm.reset({ moduleId: '', code: '', name: '' });
    this.$formError.set(null);
    this.$mode.set('create');
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
  }

  /** Vista previa del código final: «<módulo en minúscula>:<código>». */
  readonly $codePreview = computed(() => {
    this.#createValue();
    const { moduleId, code } = this.createForm.getRawValue();
    const module = this.$modules()?.find((m) => String(m.moduleId) === moduleId);
    return module && code ? `${module.moduleCode.toLowerCase()}:${code.toLowerCase()}` : null;
  });
  readonly #createValue = toSignal(this.createForm.valueChanges);

  create() {
    if (this.createForm.invalid) return this.createForm.markAllAsTouched();
    const { moduleId, code, name } = this.createForm.getRawValue();
    this.#run(this.#catalog.createPermission({ moduleId: Number(moduleId), code: code.trim(), name: name.trim() }), 'Permiso creado.', () => this.close());
  }

  rename() {
    const selected = this.$selected();
    if (!selected || this.nameControl.invalid) return this.nameControl.markAsTouched();
    this.#run(this.#catalog.updatePermission(selected.permission.id, { name: this.nameControl.value.trim() }), 'Permiso actualizado.', () =>
      this.$selected.set({ ...selected, permission: { ...selected.permission, name: this.nameControl.value.trim() } }),
    );
  }

  async remove() {
    const selected = this.$selected();
    if (!selected) return;
    const accepted = await this.#confirm.ask({
      title: 'Eliminar permiso',
      message: `Se eliminará «${selected.permission.name}» (${selected.permission.code}). Los roles que lo tienen lo perderán.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (accepted) this.#run(this.#catalog.deletePermission(selected.permission.id), 'Permiso eliminado.', () => this.close());
  }

  #run(request: ReturnType<CatalogService['deletePermission']>, message: string, after: () => void) {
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

  createError(name: 'moduleId' | 'code' | 'name'): string | null {
    const control = this.createForm.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Usa minúsculas, números y guiones. Ejemplo: export-report.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }
}
