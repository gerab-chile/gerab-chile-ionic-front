import type { UserInfoDto, WhoamiResponseDto } from 'src/app/core/api/auth';

/**
 * GET /users/whoami. `scopedPermissions` (contrato 02): permisos con su alcance, solo de asignaciones vigentes.
 * `rut` y `motherLastName` llegan en null cuando no se registraron, aunque el OpenAPI los declare como texto.
 */
export type WhoamiDto = Readonly<
  Omit<WhoamiResponseDto, 'user'> & { user: Readonly<Omit<UserInfoDto, 'rut' | 'motherLastName'> & { rut: string | null; motherLastName: string | null }> }
>;
