// Respuesta de POST /login/authenticate-user y /login/verify-email (gerab-chile-backend: SessionOutputDto).
export type SessionUserDataDto = Readonly<{
  code: string;
  rut: string | null;
  name: string;
  fatherLastName: string;
  motherLastName: string | null;
  email: string;
  status: string;
  // Cuerpo de bomberos (tenant). null: SUPERADMIN o cuenta que aún no crea su cuerpo.
  tenantId: string | null;
  tenantName?: string | null;
  tenantLogoUrl?: string | null;
  profileImageUrl?: string | null;
}>;

export type SessionDto = Readonly<{
  token: string;
  refreshToken: string | null;
  userData: SessionUserDataDto;
}>;
