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
  /** Contrato 02: permisos con su alcance, solo de asignaciones vigentes. `permissions` es la misma lista sin alcance. */
  scopedPermissions: Readonly<{ permission: string; scopeType: 'TENANT' | 'COMPANY' | 'STATION'; scopeId: string | null }>[];
}>;
