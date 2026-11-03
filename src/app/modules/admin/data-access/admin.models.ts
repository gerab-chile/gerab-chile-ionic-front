// Contrato de gerab-chile-backend (users, roles-and-permissions; rutas según 03-auth-api-naming).

/** GET /users */
export type UserDto = Readonly<{
  code: string;
  rut: string | null;
  name: string;
  fatherLastName: string;
  motherLastName: string | null;
  email: string;
  statusId: number;
  statusCode: string;
  branchId: number | null;
  hasPin: boolean;
}>;

export type UsersQuery = Readonly<{ page: number; perPage: number; name?: string; active?: boolean }>;

/** POST /users */
export type CreateUserDto = Readonly<{
  name: string;
  email: string;
  fatherLastName?: string;
  motherLastName?: string;
  rut?: string;
  roleIds?: number[];
}>;

/** PATCH /users/:userId */
export type UpdateUserDto = Readonly<{ name?: string; fatherLastName?: string; motherLastName?: string; email?: string }>;

export type RoleDto = Readonly<{ id: number; code: string; name: string; isGlobal?: boolean; createdAt?: string }>;

export type RolesQuery = Readonly<{ page: number; perPage: number; name?: string }>;

/** POST /roles-and-permissions/roles */
export type CreateRoleDto = Readonly<{ code: string; name: string; copyFromRoleId?: number }>;

export type PermissionDto = Readonly<{ id: number; code: string; name: string }>;

/** GET /roles-and-permissions/permissions: permisos agrupados por módulo. */
export type ModulePermissionsDto = Readonly<{
  moduleId: number;
  moduleName: string;
  moduleCode: string;
  moduleScope: 'business' | 'platform';
  permissions: PermissionDto[];
}>;

export type ModuleDto = Readonly<{ id: number; code: string; name: string }>;
