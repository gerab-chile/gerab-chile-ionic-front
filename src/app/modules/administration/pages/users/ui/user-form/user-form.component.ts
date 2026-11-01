import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { rutValidator } from 'src/app/shared/validators';
import { ButtonComponent, CheckboxComponent, FieldComponent, HeadingComponent, InputComponent, NoticeComponent, RutFormatDirective, SectionLabelComponent } from 'src/ui';
import { CreateUserDto, RoleDto, UserDto } from '../../../../data-access';

export type UserFormValue = CreateUserDto;

/** Formulario de usuario: crear (con RUT y roles) o editar (nombre y correo). */
@Component({
  selector: 'app-user-form',
  imports: [ReactiveFormsModule, HeadingComponent, FieldComponent, InputComponent, CheckboxComponent, ButtonComponent, NoticeComponent, SectionLabelComponent, RutFormatDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <h2 app-heading level="card-title">{{ $user() ? 'Editar usuario' : 'Nuevo usuario' }}</h2>
    @if (!$user()) {
      <p class="text-body text-muted-foreground">Le enviaremos un correo con un código para que cree su contraseña.</p>
    }
    <form class="flex flex-col gap-4" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <app-field label="Nombre" for="user-name" [error]="error('name')">
        <input app-input id="user-name" formControlName="name" [invalid]="!!error('name')" />
      </app-field>
      <app-field label="Apellido paterno" for="user-father" [error]="error('fatherLastName')">
        <input app-input id="user-father" formControlName="fatherLastName" [invalid]="!!error('fatherLastName')" />
      </app-field>
      <app-field label="Apellido materno (opcional)" for="user-mother">
        <input app-input id="user-mother" formControlName="motherLastName" />
      </app-field>
      @if (!$user()) {
        <app-field label="RUT (opcional)" for="user-rut" [error]="error('rut')">
          <input app-input mono id="user-rut" appRut formControlName="rut" placeholder="12.345.678-9" [invalid]="!!error('rut')" />
        </app-field>
      }
      <app-field label="Correo" for="user-email" [error]="error('email')">
        <input app-input id="user-email" type="email" formControlName="email" inputmode="email" [invalid]="!!error('email')" />
      </app-field>

      @if (!$user() && $roles().length) {
        <fieldset class="flex flex-col">
          <legend class="mb-1"><app-section-label>Roles</app-section-label></legend>
          @for (role of $roles(); track role.id) {
            <app-checkbox [checked]="$roleIds().has(role.id)" (checkedChange)="toggleRole(role.id, $event)">{{ role.name }}</app-checkbox>
          }
        </fieldset>
      }

      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <div class="grid grid-cols-2 gap-2">
        <button app-button variant="tonal" type="button" (click)="$cancel.emit()">Cancelar</button>
        <button app-button type="submit" [loading]="$saving()">{{ $user() ? 'Guardar' : 'Crear e invitar' }}</button>
      </div>
    </form>
  `,
})
export class UserFormComponent {
  /** Con usuario: edición. Sin usuario: creación. */
  readonly $user = input<UserDto | null>(null, { alias: 'user' });
  readonly $roles = input<RoleDto[]>([], { alias: 'roles' });
  readonly $saving = input<boolean>(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  readonly $save = output<UserFormValue>({ alias: 'save' });
  readonly $cancel = output<void>({ alias: 'cancel' });

  protected readonly $roleIds = signal(new Set<number>());

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    fatherLastName: ['', [Validators.required, Validators.maxLength(100)]],
    motherLastName: [''],
    rut: ['', rutValidator],
    email: ['', [Validators.required, Validators.email]],
  });

  constructor() {
    effect(() => {
      const user = this.$user();
      this.form.reset({
        name: user?.name ?? '',
        fatherLastName: user?.fatherLastName ?? '',
        motherLastName: user?.motherLastName ?? '',
        rut: '',
        email: user?.email ?? '',
      });
      this.$roleIds.set(new Set());
    });
  }

  protected toggleRole(id: number, checked: boolean) {
    this.$roleIds.update((ids) => {
      const next = new Set(ids);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const { name, fatherLastName, motherLastName, rut, email } = this.form.getRawValue();
    this.$save.emit({
      name: name.trim(),
      fatherLastName: fatherLastName.trim(),
      email: email.trim().toLowerCase(),
      ...(motherLastName.trim() ? { motherLastName: motherLastName.trim() } : {}),
      ...(rut ? { rut } : {}),
      ...(this.$roleIds().size ? { roleIds: [...this.$roleIds()] } : {}),
    });
  }

  protected error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('email')) return 'Revisa el correo (ejemplo: nombre@cuerpo.cl).';
    if (control.hasError('rut')) return 'Revisa el RUT: el dígito verificador no coincide.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }
}
