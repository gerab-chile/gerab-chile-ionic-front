import { SideNavGroup, TabBarItem } from 'src/ui';
import { AEDS_ACCESS, HYDRANTS_ACCESS, INTERFACE_ZONES_ACCESS, MATERIAL_ACCESS, PERMISSIONS, PREMISES_ACCESS } from '../permissions';

/*
 * Módulos de la app. Las entradas con `permission` solo se muestran a quien lo tiene (AccessService);
 * sin `permission` se ven siempre.
 */

/**
 * Arriba de todo: la acción principal de la central, como botón rojo, y el tablero de la central. Desde su encabezado se
 * llega a Disponibilidad y a Material mayor › Bitácoras.
 */
const DISPATCH_CENTER: SideNavGroup = {
  label: 'Central de alarmas',
  items: [
    { label: 'Nueva emergencia', icon: 'siren', route: '/dispatch/new', permission: PERMISSIONS.DISPATCH_CENTER.OPERATE, cta: true },
    { label: 'Tablero de la central', icon: 'radio', route: '/dispatch', permission: PERMISSIONS.DISPATCH_CENTER.OPERATE },
    // La flota, las bitácoras y el material: también para el teniente de máquinas y el capitán, sin la central.
    { label: 'Material mayor', icon: 'truck', route: '/dispatch/material', permission: [...MATERIAL_ACCESS.FLEET, ...MATERIAL_ACCESS.LOGS] },
    { label: 'Informes', icon: 'file-text', route: '/dispatch/reports', permission: PERMISSIONS.REPORTS.SEE },
  ],
};

const OPERATION: SideNavGroup = {
  label: 'Operación',
  items: [
    { label: 'Inicio', icon: 'house', route: '/home' },
    { label: 'Emergencias', icon: 'siren', route: '/incidents' },
    { label: 'Cuartel', icon: 'landmark', route: '/station' },
    // Citaciones y comunicados (contrato 45), como en el mockup del celular.
    { label: 'Citaciones', icon: 'calendar-days', route: '/meetings' },
  ],
};

/** Lo que lleva la oficialidad de la compañía (contrato 44). No va en las pestañas del celular. */
const COMPANY: SideNavGroup = {
  label: 'Compañía',
  items: [
    { label: 'Asistencia', icon: 'clipboard-list', route: '/attendance', permission: PERMISSIONS.ATTENDANCE.MANAGE },
    // Citar, comunicados y plantillas (contrato 45).
    { label: 'Citar y comunicar', icon: 'megaphone', route: '/meetings/manage', permission: PERMISSIONS.MEETINGS.MANAGE },
    // Cursos y certificaciones de la compañía (contrato 48).
    { label: 'Cursos', icon: 'graduation-cap', route: '/company-courses', permission: PERMISSIONS.COURSES.MANAGE },
    // Prendas de cargo, bodegas, inspecciones y reportes (contrato 50).
    { label: 'Equipo', icon: 'hard-hat', route: '/company-equipment', permission: PERMISSIONS.EQUIPMENT.MANAGE },
    // La tesorería de la compañía o del cuerpo, cuotas y rendiciones (contrato 51).
    { label: 'Tesorería', icon: 'wallet', route: '/treasury', permission: [PERMISSIONS.TREASURY.MANAGE, PERMISSIONS.TREASURY.SEE] },
    // El contacto de apoyo del cuerpo: quienes pidieron conversar después de una emergencia difícil (contrato 70).
    { label: 'Solicitudes de conversación', icon: 'message-circle', route: '/wellbeing-requests', permission: PERMISSIONS.WELLBEING.SUPPORT },
  ],
};

const ADMINISTRATION: SideNavGroup = {
  label: 'Administración',
  items: [
    { label: 'Usuarios', icon: 'users', route: '/admin/users', permission: [PERMISSIONS.USERS.SEE, PERMISSIONS.USERS.GET_ALL] },
    {
      label: 'Cuarteles',
      icon: 'landmark',
      route: '/admin/stations',
      permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE],
    },
    // Catastro de grifos (contratos 20 y 22): también para quien hace las rondas, con solo hydrants:manage.
    { label: 'Grifos', icon: 'droplet', route: '/admin/hydrants', permission: HYDRANTS_ACCESS },
    // SCI, equipos del mando, relevo y logística (contratos 33, 53 y 54); también está en «Configurar el cuerpo».
    { label: 'Mando en la emergencia', icon: 'shield', route: '/admin/command', permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
    // Fuentes de agua permanentes y alertas del modo forestal (contrato 52).
    { label: 'Modo forestal', icon: 'flame', route: '/admin/wildfire', permission: [PERMISSIONS.TENANT_SETTINGS.MANAGE, PERMISSIONS.HYDRANTS.MANAGE] },
    // La ubicación de los voluntarios en emergencias y las pruebas de terreno (contrato 57).
    { label: 'Ubicación de los voluntarios', icon: 'locate-fixed', route: '/admin/responder-tracking', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Cómo despacha cada compañía y la dotación mínima para salir (contrato 66).
    { label: 'Despacho y dotación', icon: 'users', route: '/admin/crew-forecast', permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
    // Primer respondedor cercano con DEA (contrato 60).
    { label: 'Primeros respondedores', icon: 'heart-pulse', route: '/admin/first-responder', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Rehabilitación en terreno y apoyo al voluntario (contrato 70), cada una con su interruptor.
    { label: 'Salud del bombero', icon: 'heart-handshake', route: '/admin/responder-health', permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
    { label: 'Repetición de emergencias', icon: 'history', route: '/admin/replay', permission: [PERMISSIONS.TENANT_SETTINGS.SEE, PERMISSIONS.TENANT_SETTINGS.MANAGE] },
    // Avisos a la comunidad (contrato 72): los destinos del aviso (juntas de vecinos, municipio, redes).
    { label: 'Avisos a la comunidad', icon: 'megaphone', route: '/admin/community-alerts', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Víctimas múltiples (contrato 68): las tarjetas QR del triage y los hospitales del traslado.
    { label: 'Tarjetas de triage', icon: 'qr-code', route: '/admin/triage-cards', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    { label: 'Hospitales', icon: 'hospital', route: '/admin/hospitals', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Convenios con otros cuerpos y equivalencias de claves (contrato 61).
    { label: 'Apoyo entre cuerpos', icon: 'handshake', route: '/admin/mutual-aid', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Zonas de interfaz con su pre-plan (contrato 55).
    { label: 'Zonas de interfaz', icon: 'house', route: '/admin/interface-zones', permission: INTERFACE_ZONES_ACCESS },
    // Desfibriladores (contrato 31): también para quien solo los carga, con aeds:manage.
    { label: 'Desfibriladores', icon: 'heart-pulse', route: '/admin/aeds', permission: AEDS_ACCESS },
    // Fichas del lugar para la tarjeta de ataque y notas desde terreno por revisar (contrato 30).
    { label: 'Inmuebles', icon: 'building-2', route: '/admin/premises', permission: PREMISES_ACCESS },
    // Qué cuenta para la asistencia, los premios, los premios por entregar y el cierre del año (contrato 44).
    { label: 'Asistencia y premios', icon: 'award', route: '/admin/attendance', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Directorio, cargos y permisos (contrato 47); el capitán y el director ven la oficialidad de su compañía.
    { label: 'Cargos', icon: 'users', route: '/admin/positions', permission: PERMISSIONS.POSITIONS.MANAGE },
    // El catálogo de cursos (contrato 48).
    { label: 'Catálogo de cursos', icon: 'graduation-cap', route: '/admin/courses', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // El material de estudio de cada curso (contrato 49).
    { label: 'Estudio de cursos', icon: 'book-open', route: '/admin/learning', permission: PERMISSIONS.LEARNING.MANAGE },
    // El catálogo de equipo con vida útil, inspección y tallas, los juegos de tallas y los ajustes (contrato 50).
    { label: 'Catálogo de equipo', icon: 'shirt', route: '/admin/equipment', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    // Cuotas desde cuándo, avisos, categorías y todas las tesorerías (contrato 51).
    { label: 'Tesorería del cuerpo', icon: 'wallet', route: '/admin/treasury', permission: PERMISSIONS.TENANT_SETTINGS.MANAGE },
    { label: 'Roles', icon: 'shield-check', route: '/admin/roles', permission: [PERMISSIONS.ROLES.SEE, PERMISSIONS.ROLES.GET_ALL] },
    { label: 'Permisos', icon: 'key-round', route: '/admin/permissions', permission: [PERMISSIONS.PERMISSIONS.SEE, PERMISSIONS.PERMISSIONS.GET_ALL] },
    { label: 'Módulos', icon: 'layout-grid', route: '/admin/modules', permission: [PERMISSIONS.MODULES.SEE, PERMISSIONS.MODULES.GET_ALL] },
  ],
};

const ACCOUNT: SideNavGroup = {
  label: 'Mi cuenta',
  items: [{ label: 'Perfil', icon: 'user', route: '/profile' }],
};

/** «Mi hoja de servicios» (contrato 44): en el menú, sin sumar una pestaña al celular. */
const ACCOUNT_MENU: SideNavGroup = { ...ACCOUNT, items: [...ACCOUNT.items, { label: 'Mi hoja de servicios', icon: 'clipboard-list', route: '/service-record' }, { label: 'Mis cursos', icon: 'graduation-cap', route: '/my-courses' }, { label: 'Mi equipo', icon: 'hard-hat', route: '/my-equipment' }, { label: 'Mis cuotas', icon: 'wallet', route: '/my-dues' }, { label: 'Mi salud', icon: 'heart-pulse', route: '/my-health' }] };

export const MENU_GROUPS: SideNavGroup[] = [DISPATCH_CENTER, OPERATION, COMPANY, ADMINISTRATION, ACCOUNT_MENU];

/**
 * Pestañas del celular, como el mockup: Inicio, Emergencias, Cuartel y Citaciones, con «Escanear» al centro. El perfil
 * se abre desde el avatar de arriba y desde el menú (no caben cinco pestañas más el botón central).
 */
export const MAIN_TABS: TabBarItem[] = [...OPERATION.items];
