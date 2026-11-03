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
      { label: 'Inicio', icon: 'house', route: '/home' },
      { label: 'Emergencias', icon: 'siren', route: '/incidents' },
      { label: 'Cuartel', icon: 'landmark', route: '/station' },
      { label: 'Citaciones', icon: 'calendar', route: '/meetings' },
    ],
  },
  {
    label: 'Administración',
    items: [
      { label: 'Usuarios', icon: 'users', route: '/admin/users', permission: [PERMISSIONS.USERS.SEE, PERMISSIONS.USERS.GET_ALL] },
      { label: 'Roles', icon: 'shield-check', route: '/admin/roles', permission: [PERMISSIONS.ROLES.SEE, PERMISSIONS.ROLES.GET_ALL] },
      { label: 'Permisos', icon: 'key-round', route: '/admin/permissions', permission: [PERMISSIONS.PERMISSIONS.SEE, PERMISSIONS.PERMISSIONS.GET_ALL] },
      { label: 'Módulos', icon: 'layout-grid', route: '/admin/modules', permission: [PERMISSIONS.MODULES.SEE, PERMISSIONS.MODULES.GET_ALL] },
    ],
  },
  {
    label: 'Mi cuenta',
    items: [{ label: 'Perfil', icon: 'user', route: '/profile' }],
  },
];

/** Pestañas del celular: operación + perfil (la administración se abre desde el menú). */
export const MAIN_TABS: TabBarItem[] = [...MENU_GROUPS[0].items, ...MENU_GROUPS[2].items];
