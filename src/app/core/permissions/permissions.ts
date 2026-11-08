/**
 * Códigos de permiso del backend de auth (gerab-chile-backend: libs/auth/enums/permission.enum.ts).
 * `*:see-module` solo decide si se ve la entrada del menú; ningún endpoint lo revisa.
 */
export const PERMISSIONS = {
  MODULES: {
    SEE: 'modules:see-module',
    GET_ALL: 'modules:get-all-modules',
    CREATE: 'modules:create-module',
    UPDATE: 'modules:update-module',
    DELETE: 'modules:delete-module',
  },
  PERMISSIONS: {
    SEE: 'permissions:see-module',
    GET_ALL: 'permissions:get-all-permissions',
    CREATE: 'permissions:create-permission',
    UPDATE: 'permissions:update-permission',
    DELETE: 'permissions:delete-permission',
  },
  ROLES: {
    SEE: 'roles:see-module',
    GET_ALL: 'roles:get-all-roles',
    CREATE: 'roles:create-role',
    UPDATE: 'roles:update-role',
    DELETE: 'roles:delete-role',
  },
  ROLES_PERMISSIONS: {
    SEE: 'roles-permissions:see-module',
    GET: 'roles-permissions:get-role-permissions',
    ASSIGN: 'roles-permissions:assign-permissions',
  },
  USERS_ROLES: {
    SEE: 'users-roles:see-module',
    GET: 'users-roles:get-user-roles',
    ASSIGN: 'users-roles:assign-roles',
  },
  USERS: {
    SEE: 'users:see-module',
    GET_ALL: 'users:get-all-users',
    GET: 'users:get-user',
    CREATE: 'users:create-user',
    UPDATE: 'users:update-user',
    DELETE: 'users:delete-user',
    DEACTIVATE: 'users:deactivate-user',
    SET_PIN: 'users:set-staff-pin',
  },
  TENANT_SETTINGS: {
    SEE_MODULE: 'tenant-settings:see-module',
    SEE: 'tenant-settings:see',
    MANAGE: 'tenant-settings:manage',
  },
  AVAILABILITY: {
    SEE_MODULE: 'availability:see-module',
    REGISTER: 'availability:register',
  },
  DISPATCH_CENTER: {
    SEE: 'dispatch-center:see-module',
    OPERATE: 'dispatch-center:operate',
  },
} as const;

export const SUPERADMIN_ROLE = 'SUPERADMIN';
