import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emailFormatValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || EMAIL_REGEX.test(control.value) ? null : { emailFormat: true };
