import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  SkeletonComponent,
  ToastService,
  TplAdminMasterDetailComponent,
} from 'src/ui';
import { RoleDto, RolesService, UserDto, UsersService } from '../../data-access';
import { adminErrorMessage } from '../../shared/admin-error-message';
import { userStatusLabel, userStatusVariant } from '../../shared/user-status';
import { UserFormComponent, UserFormValue } from './ui';

type DetailMode = 'view' | 'edit' | 'create';
const PER_PAGE = 10;

/** Usuarios del cuerpo (admin-master-detail): lista, detalle, crear e invitar, roles, PIN, restablecer y desactivar. */
@Component({
  selector: 'app-users',
  templateUrl: './users.component.html',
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
    FieldComponent,
    CheckboxComponent,
    NoticeComponent,
    SectionLabelComponent,
    SkeletonComponent,
    EmptyStateComponent,
    PaginationTableComponent,
    UserFormComponent,
  ],
})
export class UsersComponent {
  readonly #users = inject(UsersService);
  readonly #roles = inject(RolesService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly statusLabel = userStatusLabel;
  readonly statusVariant = userStatusVariant;

  // Lista
  readonly search = new FormControl('', { nonNullable: true });
  readonly $page = signal(1);
  readonly $users = signal<UserDto[]>([]);
  readonly $pagination = signal<PaginationMeta | null>(null);
  readonly $loading = signal(true);
  readonly $listError = signal<string | null>(null);

  // Detalle
  readonly $selected = signal<UserDto | null>(null);
  readonly $mode = signal<DetailMode | null>(null);
  readonly $saving = signal(false);
  readonly $formError = signal<string | null>(null);
  readonly $roleOptions = signal<RoleDto[]>([]);
  readonly $userRoleIds = signal<Set<number> | null>(null);
  readonly $rolesDirty = signal(false);
  readonly pin = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{4}$/)] });

  // Permisos (se recalculan cuando llega whoami)
  readonly $can = computed(() => {
    this.#whoami.$whoami();
    const can = (code: string) => this.#access.can(code);
    return {
      create: can(PERMISSIONS.USERS.CREATE),
      update: can(PERMISSIONS.USERS.UPDATE),
      delete: can(PERMISSIONS.USERS.DELETE),
      reset: can(PERMISSIONS.USERS.DEACTIVATE),
      pin: can(PERMISSIONS.USERS.SET_PIN),
      seeRoles: can(PERMISSIONS.USERS_ROLES.GET),
      assignRoles: can(PERMISSIONS.USERS_ROLES.ASSIGN),
      listRoles: can(PERMISSIONS.ROLES.GET_ALL),
    };
  });
  readonly $myCode = computed(() => this.#whoami.$whoami()?.user.code);

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed()).subscribe(() => {
      this.$page.set(1);
      this.load();
    });
    this.load();
    // Los roles para elegir se piden una vez, si se pueden listar.
    let requested = false;
    effect(() => {
      if (!this.$can().listRoles || requested) return;
      requested = true;
      this.#roles.options().subscribe({ next: (roles) => this.$roleOptions.set(roles), error: () => undefined });
    });
  }

  load() {
    this.$loading.set(true);
    this.$listError.set(null);
    this.#users
      .list({ page: this.$page(), perPage: PER_PAGE, name: this.search.value.trim() || undefined })
      .pipe(finalize(() => this.$loading.set(false)))
      .subscribe({
        next: (response) => {
          this.$users.set(response.data);
          this.$pagination.set(response.pagination);
          // Mantiene el detalle con los datos nuevos.
          const selected = this.$selected();
          if (selected) this.$selected.set(response.data.find((user) => user.code === selected.code) ?? selected);
        },
        error: (error) => this.$listError.set(adminErrorMessage(error, 'No pudimos cargar los usuarios. Inténtalo de nuevo.')),
      });
  }

  goToPage(page: number) {
    this.$page.set(page);
    this.load();
  }

  open(user: UserDto) {
    this.$selected.set(user);
    this.$mode.set('view');
    this.$formError.set(null);
    this.pin.reset('');
    this.$userRoleIds.set(null);
    this.$rolesDirty.set(false);
    if (this.$can().seeRoles)
      this.#users.roles(user.code).subscribe({
        next: (roles) => this.$userRoleIds.set(new Set(roles.map((role) => role.id))),
        error: () => this.$userRoleIds.set(new Set()),
      });
  }

  startCreate() {
    this.$selected.set(null);
    this.$formError.set(null);
    this.$mode.set('create');
  }

  close() {
    this.$mode.set(null);
    this.$selected.set(null);
  }

  save(value: UserFormValue) {
    const selected = this.$selected();
    this.$saving.set(true);
    this.$formError.set(null);
    const request =
      this.$mode() === 'edit' && selected
        ? this.#users.update(selected.code, {
            name: value.name,
            fatherLastName: value.fatherLastName,
            ...(value.motherLastName ? { motherLastName: value.motherLastName } : {}),
            email: value.email,
          })
        : this.#users.create(value);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(this.$mode() === 'edit' ? 'Usuario actualizado.' : `Invitación enviada a ${value.email}.`, 'success');
        this.$mode.set(selected ? 'view' : null);
        if (!selected) this.$selected.set(null);
        this.load();
      },
      error: (error) => this.$formError.set(adminErrorMessage(error)),
    });
  }

  toggleRole(id: number, checked: boolean) {
    this.$userRoleIds.update((ids) => {
      const next = new Set(ids ?? []);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    this.$rolesDirty.set(true);
  }

  saveRoles() {
    const user = this.$selected();
    const ids = this.$userRoleIds();
    if (!user || !ids) return;
    this.$saving.set(true);
    this.#users
      .assignRoles(user.code, [...ids])
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$rolesDirty.set(false);
          this.#toast.show('Roles guardados.', 'success');
        },
        error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
      });
  }

  savePin() {
    const user = this.$selected();
    if (!user || this.pin.invalid) return this.pin.markAsTouched();
    this.$saving.set(true);
    this.#users
      .setPin(user.code, this.pin.value)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.pin.reset('');
          this.#toast.show('PIN guardado.', 'success');
          this.load();
        },
        error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
      });
  }

  async forceReset() {
    const user = this.$selected();
    if (!user) return;
    const accepted = await this.#confirm.ask({
      title: 'Restablecer contraseña',
      message: `${user.name} ${user.fatherLastName} deberá crear una contraseña nueva. Se cerrarán sus sesiones y le enviaremos un código a ${user.email}.`,
      confirmText: 'Restablecer',
    });
    if (!accepted) return;
    this.#users.forcePasswordReset(user.code).subscribe({
      next: () => {
        this.#toast.show(`Enviamos el código a ${user.email}.`, 'success');
        this.load();
      },
      error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
    });
  }

  async remove() {
    const user = this.$selected();
    if (!user) return;
    const accepted = await this.#confirm.ask({
      title: 'Desactivar usuario',
      message: `${user.name} ${user.fatherLastName} ya no podrá entrar a GERAB.`,
      confirmText: 'Desactivar',
      destructive: true,
    });
    if (!accepted) return;
    this.#users.delete(user.code).subscribe({
      next: () => {
        this.#toast.show('Usuario desactivado.', 'success');
        this.close();
        this.load();
      },
      error: (error) => this.#toast.show(adminErrorMessage(error), 'error'),
    });
  }

  pinError(): string | null {
    return this.pin.touched && this.pin.invalid ? 'El PIN tiene 4 números.' : null;
  }
}
