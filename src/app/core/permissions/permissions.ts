/**
 * Códigos de permiso del backend de auth (gerab-chile-backend: libs/auth/enums/permission.enum.ts).
 * `*:see-module` solo decide si se ve la entrada del menú; ningún endpoint lo revisa.
 */
export const PERMISSIONS = {
  /** Catastro de grifos (contrato 20): `manage` es para quien hace las rondas, sin el resto de la configuración. */
  HYDRANTS: {
    SEE_MODULE: 'hydrants:see-module',
    MANAGE: 'hydrants:manage',
  },
  /** Desfibriladores (contrato 31): `manage` es para quien los carga y revisa, sin el resto de la configuración. */
  AEDS: {
    SEE_MODULE: 'aeds:see-module',
    MANAGE: 'aeds:manage',
  },
  /** Inmuebles y notas desde terreno (contrato 30): `manage` es para quien hace los pre-planes. */
  PREMISES: {
    SEE_MODULE: 'premises:see-module',
    MANAGE: 'premises:manage',
  },
  /**
   * Búsqueda de personas (contrato 23): `command` dirige una búsqueda y edita fichas; `see-sensitive` ve y escribe los
   * datos médicos y de contacto de la persona buscada.
   */
  SEARCHES: {
    SEE_MODULE: 'searches:see-module',
    COMMAND: 'searches:command',
    SEE_SENSITIVE: 'searches:see-sensitive',
    /** Ver el resultado de un hallazgo sin vida y recibir su aviso (contrato 26). */
    FATAL_NOTICE: 'searches:fatal-notice',
  },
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
  INCIDENTS: {
    COMMAND: 'incidents:command',
    CLOSE: 'incidents:close',
  },
  FLEET: {
    SEE_MODULE: 'fleet:see-module',
    MANAGE: 'fleet:manage',
  },
  REPORTS: {
    SEE: 'reports:see',
  },
  /**
   * Salud del bombero (contrato 70): `manage` marca el alto impacto y ofrece contención (OWNER, comandante, capitán);
   * `support` es el contacto de apoyo que ve las solicitudes de conversación (sin cargo por defecto; se asigna con cargos).
   */
  WELLBEING: {
    MANAGE: 'wellbeing:manage',
    SUPPORT: 'wellbeing:support',
  },
  /** Guardia nocturna del cuartel (contrato 42): configurarla, inscribir y sacar. */
  NIGHT_GUARD: {
    MANAGE: 'night-guard:manage',
  },
  /** Asistencia de la compañía (contrato 44): la tabla, las academias y su lista, las licencias y los reclamos. */
  ATTENDANCE: {
    MANAGE: 'attendance:manage',
  },
  /** Citaciones, comunicados y plantillas (contrato 45). */
  MEETINGS: {
    MANAGE: 'meetings:manage',
  },
  /** Cargos, ocupantes y subrogancias (contrato 47). */
  POSITIONS: {
    MANAGE: 'positions:manage',
  },
  /** Validar y registrar cursos de la compañía (contrato 48). */
  COURSES: {
    MANAGE: 'courses:manage',
  },
  /** Estudio de los cursos (contrato 49): lecciones, material, publicar y asignar en todo el cuerpo. */
  LEARNING: {
    MANAGE: 'learning:manage',
  },
  /** Inventario y prendas de cargo (contrato 50): entregar, bodegas, inspecciones y reportes de la compañía. */
  EQUIPMENT: {
    MANAGE: 'equipment:manage',
  },
  /** Tesorería y rendiciones (contrato 51): `see` es de solo lectura (director, capitán, superintendente). */
  TREASURY: {
    MANAGE: 'treasury:manage',
    SEE: 'treasury:see',
  },
} as const;

/** Quién abre el tablero de una búsqueda (`GET /incidents/{id}/search`, contrato 24). */
export const SEARCH_BOARD_READ = [PERMISSIONS.SEARCHES.COMMAND, PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.INCIDENTS.COMMAND, PERMISSIONS.INCIDENTS.CLOSE, PERMISSIONS.SEARCHES.FATAL_NOTICE];

/** Quién crea y edita fichas de personas buscadas (`PUT /incidents/{id}/missing-persons/{id}`, contrato 23). */
export const MISSING_PERSONS_WRITE = [PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.SEARCHES.COMMAND, PERMISSIONS.INCIDENTS.COMMAND];

/** Quién lee el catastro de grifos (`GET /hydrants` y la sala `hydrants:<tenantId>`, contrato 22): basta uno. */
export const HYDRANTS_ACCESS = [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.HYDRANTS.MANAGE];

/** Quién lee el catastro de desfibriladores (`GET /aeds`, contrato 31): basta uno. */
export const AEDS_ACCESS = [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.AEDS.MANAGE];
/** Quién crea, edita, archiva e importa desfibriladores. */
export const AEDS_MANAGE = [PERMISSIONS.AEDS.MANAGE, PERMISSIONS.TENANT_SETTINGS.MANAGE];

/** Quién lee los inmuebles (`GET /premises`, contrato 30): la ficha y los planos no son para todo el cuerpo. */
export const PREMISES_ACCESS = [PERMISSIONS.PREMISES.MANAGE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.DISPATCH_CENTER.OPERATE];
/** Quién edita los inmuebles y revisa las notas desde terreno. */
export const PREMISES_MANAGE = [PERMISSIONS.PREMISES.MANAGE, PERMISSIONS.TENANT_SETTINGS.MANAGE];
/** Zonas de interfaz (contrato 55): escribe quien maneja las fichas; leen además la central y el mando (no `tenant-settings:see`, por los teléfonos). */
export const INTERFACE_ZONES_ACCESS = [PERMISSIONS.PREMISES.MANAGE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.INCIDENTS.COMMAND];

/** Material mayor (contratos 10 y 12): cada sección con quién la ve. */
export const MATERIAL_ACCESS = {
  /** La flota y la hoja de vida: el teniente de máquinas, el capitán, la administración y la central. */
  FLEET: [PERMISSIONS.FLEET.MANAGE, PERMISSIONS.REPORTS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.DISPATCH_CENTER.OPERATE],
  /** Las bitácoras: la central (las cierra) y los oficiales que las validan. */
  LOGS: [PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.INCIDENTS.CLOSE],
  /** El material de los carros: la central y quien administra los carros. */
  EQUIPMENT: [PERMISSIONS.DISPATCH_CENTER.OPERATE, PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.FLEET.MANAGE],
} as const;

export const SUPERADMIN_ROLE = 'SUPERADMIN';
