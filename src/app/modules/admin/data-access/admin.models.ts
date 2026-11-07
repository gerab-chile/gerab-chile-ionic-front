// Contrato de gerab-chile-backend (users, roles-and-permissions; rutas según 03-auth-api-naming).
// Los tipos salen del cliente generado (src/app/core/api/auth, contrato 05).
import type {
  CreateModuleRequestDto,
  CreateRoleRequestDto,
  FindAllModulesResponseDto,
  FindAllPermissionsResponseDto,
  FindAllRolesResponseDto,
  FindAllUsersResponseDto,
  InternalCreateUserRequestDto,
  PermissionItemResponseDto,
  UpdateUserRequestDto,
} from 'src/app/core/api/auth';

/** GET /users. `rut` y `motherLastName` llegan en null cuando no se registraron, aunque el OpenAPI los declare como texto. */
export type UserDto = Readonly<Omit<FindAllUsersResponseDto, 'rut' | 'motherLastName'> & { rut: string | null; motherLastName: string | null }>;

export type UsersQuery = Readonly<{ page: number; perPage: number; name?: string; active?: boolean }>;

/** POST /users */
export type CreateUserDto = Readonly<InternalCreateUserRequestDto>;

/** PATCH /users/:userId */
export type UpdateUserDto = Readonly<UpdateUserRequestDto>;

/** GET /roles-and-permissions/roles y GET /users/:userId/roles (estos traen además el alcance de la asignación). */
export type RoleDto = Readonly<Pick<FindAllRolesResponseDto, 'id' | 'code' | 'name'> & Partial<Pick<FindAllRolesResponseDto, 'isGlobal' | 'createdAt'>>>;

export type RolesQuery = Readonly<{ page: number; perPage: number; name?: string }>;

/** POST /roles-and-permissions/roles */
export type CreateRoleDto = Readonly<CreateRoleRequestDto>;

export type PermissionDto = Readonly<PermissionItemResponseDto>;

/** GET /roles-and-permissions/permissions: permisos agrupados por módulo. */
export type ModulePermissionsDto = Readonly<FindAllPermissionsResponseDto>;

export type ModuleDto = Readonly<FindAllModulesResponseDto>;
export type ModuleInput = Readonly<CreateModuleRequestDto>;
