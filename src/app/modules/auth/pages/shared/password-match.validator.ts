import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** La confirmación debe ser igual a la contraseña (validador del grupo). */
export function passwordMatchValidator(password = 'password', confirm = 'confirmPassword'): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const confirmValue = group.get(confirm)?.value;
    return confirmValue && group.get(password)?.value !== confirmValue ? { passwordMismatch: true } : null;
  };
}

/** Largo que acepta el backend al registrarse (8 a 72). Se usa en todas las contraseñas nuevas. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
