import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { PaginationMeta } from 'src/app/core/standarized-response';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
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
  SectionLabelComponent,
  SelectComponent,
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { ModulePermissionsDto, RoleDto, RolesService } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';

type DetailMode = 'view' | 'edit' | 'create';
const PER_PAGE = 10;

/** Roles y sus permisos (admin-master-detail). */
@Component({
  selector: 'app-roles',
  templateUrl: './roles.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TplAdminMasterDetailComponent,
    ...DATA_TABLE,
    HeadingComponent,
    ChipComponent,
    CodeComponent,
    ButtonComponent,
    IconComponent,
    InputComponent,
    SelectComponent,
    FieldComponent,
    CheckboxComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    EmptyStateComponent,
    PaginationTableComponent,
  ],
})
export class RolesComponent {
  readonly #roles = inject(RolesService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $page = signal(1);
  readonly $list = signal<RoleDto[]>([]);
  readonly $allRoles = signal<RoleDto[]>([]);
  readonly $pagination = signal<PaginationMeta | null>(null);
  readonly $loading = signal(true);
  readonly $listError = signal<string | null>(null);

  readonly $selected = signal<RoleDto | null>(null);
  readonly $mode = signal<DetailMode | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);
  readonly $catalog = signal<ModulePermissionsDto[] | null>(null);
  readonly $permissionIds = signal<Set<number> | null>(null);
  readonly $permissionsDirty = signal(false);

  readonly $can = computed(() => {
    this.#whoami.$whoami();
    const can = (code: string) => this.#access.can(code);
    return {
      create: can(PERMISSIONS.ROLES.CREATE),
      update: can(PERMISSIONS.ROLES.UPDATE),
      delete: can(PERMISSIONS.ROLES.DELETE),
      seePermissions: can(PERMISSIONS.ROLES_PERMISSIONS.GET),
      assign: can(PERMISSIONS.ROLES_PERMISSIONS.ASSIGN),
      superadmin: this.#access.$isSuperadmin(),
    };
  });
  /** Los roles globales (plantillas de la plataforma) solo los cambia el SUPERADMIN. */
  readonly $editable = computed(() => {
    const role = this.$selected();
    return !!role && (!role.isGlobal || this.$can().superadmin);
  });

  readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(50), Validators.pattern(/^[A-Za-z0-9_-]+$/)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    copyFromRoleId: [''],
  });

  constructor() {
    this.load();
    // El catálogo se pide una sola vez, cuando se sabe que se puede ver.
    let requested = false;
    effect(() => {
      if (!this.$can().seePermissions || requested) return;
      requested = true;
      this.#roles.permissionCatalog().subscribe({ next: (catalog) => this.$catalog.set(catalog), error: () => this.$catalog.set([]) });
    });
  }

  load() {
    this.$loading.set(true);
    this.$listError.set(null);
    this.#roles
      .list({ page: this.$page(), perPage: PER_PAGE })
      .pipe(finalize(() => this.$loading.set(false)))
      .subscribe({
        next: (response) => {
          this.$list.set(response.data);
          this.$pagination.set(response.pagination);
        },
        error: (error) => this.$listError.set(adminErrorMessage(error, 'No pudimos cargar los roles. Inténtalo de nuevo.')),
      });
  }

  goToPage(page: number) {
    this.$page.set(page);
    this.load();
  }

  open(role: RoleDto) {
    this.$selected.set(role);
    this.$mode.set('view');
    this.$formError.set(null);
    this.$permissionIds.set(null);
    this.$permissionsDirty.set(false);
    if (this.$can().seePermissions)
      this.#roles.permissionIds(role.id).subscribe({
        next: (ids) => this.$permissionIds.set(new Set(ids)),
        error: (error) => {
          this.$permissionIds.set(new Set());
          this.#toast.show(adminErrorMessage(error, 'No pudimos cargar los permisos del rol.'), 'error');
        },
      });
  }

  startCreate() {
    this.$selected.set(null);
    this.$formError.set(null);
    this.form.reset({ code: '', name: '', copyFromRoleId: '' });
    this.form.controls.code.enable();
    this.$mode.set('create');
    this.#roles.options().subscribe({ next: (roles) => this.$allRoles.set(roles), error: () => undefined });
  }

  startEdit() {
    const role = this.$selected();
    if (!role) return;
    this.form.reset({ code: role.code, name: role.name, copyFromRoleId: '' });
    this.$formError.set(null);
    this.$mode.set('edit');
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
  }

  save() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { code, name, copyFromRoleId } = this.form.getRawValue();
    const selected = this.$selected();
    const input = { code: code.trim().toUpperCase(), name: name.trim() };
    const request =
      this.$mode() === 'edit' && selected
        ? this.#roles.update(selected.id, input)
        : this.#roles.create({ ...input, ...(copyFromRoleId ? { copyFromRoleId: Number(copyFromRoleId) } : {}) });
    this.$saving.set(true);
    this.$formError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(selected ? 'Rol actualizado.' : 'Rol creado.', 'success');
        if (selected) {
          this.$selected.set({ ...selected, ...input });
          this.$mode.set('view');
        } else this.close();
        this.load();
      },
      error: (error) => this.$formError.set(adminErrorMessage(error)),
    });
  }

  togglePermission(id: number, checked: boolean) {
    this.$permissionIds.update((ids) => {
      const next = new Set(ids ?? []);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    this.$permissionsDirty.set(true);
  }

  /** Marca o desmarca todos los permisos de un módulo. */
  toggleModule(module: ModulePermissionsDto, checked: boolean) {
    this.$permissionIds.update((ids) => {
      const next = new Set(ids ?? []);
      for (const permission of module.permissions) {
        if (checked) next.add(permission.id);
        else next.delete(permission.id);
      }
      return next;
    });
    this.$permissionsDirty.set(true);
  }

  moduleState(module: ModulePermissionsDto, ids: Set<number>): { checked: number; total: number } {
    return { checked: module.permissions.filter((p) => ids.has(p.id)).length, total: module.permissions.length };
  }

  savePermissions() {
    const role = this.$selected();
    const ids = this.$permissionIds();
    if (!role || !ids) return;
    this.$saving.set(true);
    this.#roles
      .assignPermissions(role.id, [...ids])
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$permissionsDirty.set(false);
          this.#toast.show('Permisos guardados.', 'success');
          // Si cambió un rol propio, los permisos del menú pueden cambiar.
          this.#whoami.refetch().subscribe();
        },
        error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
      });
  }

  async remove() {
    const role = this.$selected();
    if (!role) return;
    const accepted = await this.#confirm.ask({
      title: 'Eliminar rol',
      message: `Se eliminará el rol «${role.name}». Si alguien lo tiene, primero asígnale otro.`,
      confirmText: 'Eliminar',
      destructive: true,
    });
    if (!accepted) return;
    this.#roles.delete(role.id).subscribe({
      next: () => {
        this.#toast.show('Rol eliminado.', 'success');
        this.close();
        this.load();
      },
      error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
    });
  }

  error(name: 'code' | 'name'): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('pattern')) return 'Usa solo letras, números, guion o guion bajo.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }
}
