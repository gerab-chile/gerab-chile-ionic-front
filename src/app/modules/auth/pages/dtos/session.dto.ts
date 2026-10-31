// Respuesta común de los logins.
// TODO: ajustar al contrato del backend de Gerab.
export type SessionUserDataDto = Readonly<{
  code: string;
  name: string;
  email: string;
}>;

export type SessionDto = Readonly<{
  token: string;
  refreshToken: string | null;
  userData: SessionUserDataDto;
}>;
