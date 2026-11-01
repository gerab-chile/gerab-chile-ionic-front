/** GET /users/whoami */
export type WhoamiDto = Readonly<{
  user: Readonly<{
    code: string;
    rut: string | null;
    name: string;
    fatherLastName: string;
    motherLastName: string | null;
    email: string;
    statusCode: string;
    // Cuerpo de bomberos (tenant). null: SUPERADMIN o cuenta que aún no crea su cuerpo.
    tenantId: string | null;
    tenantName: string | null;
    tenantLogoUrl: string | null;
    profileImageUrl?: string | null;
  }>;
  roles: Readonly<{ id: number; code: string; name: string }>[];
  permissions: string[];
}>;
