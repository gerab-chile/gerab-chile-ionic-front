import { SideNavGroup, TabBarItem } from 'src/ui';
import { PERMISSIONS } from '../permissions';

/**
 * Módulos de la app. Las entradas con `permission` solo se muestran a quien lo tiene (AccessService);
 * sin `permission` se ven siempre.
 */
export const MENU_GROUPS: SideNavGroup[] = [
  {
    label: 'Operación',
    items: [
      { label: 'Inicio', icon: 'house', route: '/inicio' },
      { label: 'Emergencias', icon: 'siren', route: '/emergencias' },
      { label: 'Cuartel', icon: 'landmark', route: '/cuartel' },
      { label: 'Citaciones', icon: 'calendar', route: '/citaciones' },
    ],
  },
  {
    label: 'Administración',
    items: [
      { label: 'Usuarios', icon: 'users', route: '/administracion/usuarios', permission: [PERMISSIONS.USERS.SEE, PERMISSIONS.USERS.GET_ALL] },
      { label: 'Roles', icon: 'shield-check', route: '/administracion/roles', permission: [PERMISSIONS.ROLES.SEE, PERMISSIONS.ROLES.GET_ALL] },
      { label: 'Permisos', icon: 'key-round', route: '/administracion/permisos', permission: [PERMISSIONS.PERMISSIONS.SEE, PERMISSIONS.PERMISSIONS.GET_ALL] },
      { label: 'Módulos', icon: 'layout-grid', route: '/administracion/modulos', permission: [PERMISSIONS.MODULES.SEE, PERMISSIONS.MODULES.GET_ALL] },
    ],
  },
  {
    label: 'Mi cuenta',
    items: [{ label: 'Perfil', icon: 'user', route: '/perfil' }],
  },
];

/** Pestañas del celular: operación + perfil (la administración se abre desde el menú). */
export const MAIN_TABS: TabBarItem[] = [...MENU_GROUPS[0].items, ...MENU_GROUPS[2].items];
