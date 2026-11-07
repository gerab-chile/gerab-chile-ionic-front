import type { ChangePasswordRequestDto, RegisterOwnerRequestDto, ResetPasswordRequestDto } from 'src/app/core/api/auth';

/** POST /login/register */
export type RegisterInputDto = Readonly<RegisterOwnerRequestDto>;

/** POST /login/reset-password: `currentPassword` es el código temporal del correo. */
export type ResetPasswordInputDto = Readonly<ResetPasswordRequestDto>;

/** PATCH /profile/password (usuario del token) */
export type ChangePasswordInputDto = Readonly<ChangePasswordRequestDto>;
