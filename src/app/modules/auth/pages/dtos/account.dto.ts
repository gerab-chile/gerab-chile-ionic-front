/** POST /login/register */
export type RegisterInputDto = Readonly<{
  name: string;
  fatherLastName: string;
  motherLastName?: string;
  email: string;
  password: string;
  rut?: string;
}>;

/** PUT /login/reset-password: `currentPassword` es el código temporal del correo. */
export type ResetPasswordInputDto = Readonly<{
  email: string;
  currentPassword: string;
  newPassword: string;
}>;

/** PATCH /auth/change-password/:code */
export type ChangePasswordInputDto = Readonly<{
  currentPassword: string;
  newPassword: string;
}>;
