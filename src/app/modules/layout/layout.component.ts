import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, finalize, interval, startWith } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { MeetingsApi } from 'src/app/shared/meetings';
import { MAIN_TABS, MENU_GROUPS } from 'src/app/core/constants/menu';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { PullToRefreshService } from 'src/app/core/services/pull-to-refresh';
import { WhoamiService } from 'src/app/core/services/whoami';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import {
  AccountMenuComponent,
  AccountMenuItem,
  AppHeaderComponent,
  SideNavComponent,
  SideNavGroup,
  TabBarComponent,
  TabBarItem,
  TplAppShellComponent,
} from 'src/ui';
import { StationCheckInSheetComponent } from 'src/app/modules/kiosk/ui';
import { MenuService } from './services/menu.service';
import { QrActionsService } from './services/qr-actions.service';

/**
 * Marco con sesión: navbar (cuerpo + GERAB), menú lateral de módulos (filtrado por permisos) y pestañas en el celular,
 * con «Escanear» al centro.
 */
@Component({
  selector: 'app-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TplAppShellComponent, AppHeaderComponent, AccountMenuComponent, SideNavComponent, TabBarComponent, RouterOutlet, StationCheckInSheetComponent],
  template: `
    <app-tpl-app-shell
      [collapsed]="menu.$collapsed()"
      [drawerOpen]="menu.$drawerOpen()"
      [refreshable]="pull.$enabled()"
      (closeDrawer)="menu.closeDrawer()"
      (refresh)="pullToRefresh($event)">
      <app-app-header
        tplHeader
        [tenantName]="$tenantName()"
        [crestUrl]="$crestUrl()"
        [subtitle]="$roles()"
        [menuExpanded]="menu.$drawerOpen() || !menu.$collapsed()"
        menuLabel="Menú de módulos"
        (menu)="menu.toggle()">
        <app-account-menu actions [name]="$fullName()" [email]="$email()" [subtitle]="$roles()" [items]="$accountItems()" (signOut)="signOut()" />
      </app-app-header>

      <app-side-nav tplSideNav [groups]="$groups()" [collapsed]="menu.$collapsed()" (toggleCollapse)="menu.toggle()" />
      <app-side-nav tplDrawer showBrand [groups]="$groups()" [showCollapse]="false" (navigate)="menu.closeDrawer()" />

      <router-outlet />

      <app-tab-bar tplTabBar [items]="$tabs()" [center]="scanAction" (centerAction)="qr.scan()" />
    </app-tpl-app-shell>

    <app-station-check-in-sheet [open]="qr.$manualCheckIn()" (dismiss)="qr.$manualCheckIn.set(false)" (marked)="qr.checkedIn($event)" />
  `,
})
export class LayoutComponent {
  readonly menu = inject(MenuService);
  readonly #access = inject(AccessService);
  readonly #whoami = inject(WhoamiService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #user = this.#auth.$user;
  readonly #meetings = inject(MeetingsApi);
  /** «Citaciones» con el número de citaciones sin responder y comunicados sin leer (contrato 45). */
  readonly $tabs = computed<TabBarItem[]>(() => {
    const pending = this.#meetings.$pending();
    return MAIN_TABS.map((tab) => (tab.route === '/meetings' ? { ...tab, badge: pending } : tab));
  });
  /** «Escanear» al centro de la barra del celular: QR del marcador hoy; de los carros, después. */
  readonly qr = inject(QrActionsService);
  readonly pull = inject(PullToRefreshService);

  /** Deslizar hacia abajo: recarga lo de la pantalla abierta y cierra el indicador al terminar. */
  pullToRefresh(complete: () => void) {
    void this.pull.run().finally(complete);
  }
  readonly scanAction = { label: 'Escanear', icon: 'scan-qr-code' } as const;

  readonly $accountItems = computed<AccountMenuItem[]>(() => {
    this.#whoami.$whoami();
    return [
      { label: 'Mi perfil', icon: 'user', link: '/profile' },
      { label: 'Cambiar contraseña', icon: 'key-round', link: '/profile', fragment: 'change-password' },
      // Quien administra el cuerpo puede retomar «Configura el cuerpo» cuando quiera.
      ...(this.#access.can(PERMISSIONS.USERS.CREATE) ? [{ label: 'Configurar el cuerpo', icon: 'settings', link: '/tenant-setup/companies' }] : []),
    ];
  });

  constructor() {
    // Datos, roles y permisos frescos al abrir la app.
    this.#whoami.refetch().subscribe();
    // El número de la pestaña «Citaciones»: al abrir y cada 5 minutos (el celular no tiene sala propia).
    interval(5 * 60_000)
      .pipe(startWith(0), takeUntilDestroyed())
      .subscribe(() => this.#meetings.refreshPending());
    // Contrato 47: si me nombran, me subrogan o cambian los permisos de mi cargo, se vuelven a pedir al tiro.
    const realtime = inject(RealtimeService);
    realtime.watch({ rooms: () => [realtime.tenantRoom()], types: ['positions.updated'], pollMs: 30 * 60_000 }).pipe(takeUntilDestroyed()).subscribe();
    realtime.events$
      .pipe(
        filter((event) => event.type === 'positions.updated'),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const affected = (event.data['affectedUserCodes'] as string[] | undefined) ?? [];
        const me = this.#whoami.$whoami()?.user.code;
        if (me && affected.includes(me)) this.#whoami.refetch().subscribe();
      });
  }

  /** Grupos con las entradas que el usuario puede ver (los grupos vacíos no se muestran). */
  readonly $groups = computed<SideNavGroup[]>(() => {
    this.#whoami.$whoami();
    return MENU_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || this.#access.can(item.permission)),
    })).filter((group) => group.items.length > 0);
  });

  readonly $fullName = computed(() => {
    const user = this.#whoami.$whoami()?.user ?? this.#user();
    return user ? `${user.name} ${user.fatherLastName}`.trim() : '';
  });

  // Insignia del cuerpo: URL firmada que viene en whoami (no se guarda).
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);

  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#user()?.tenantName ?? 'Sin cuerpo asignado');

  readonly $email = computed(() => this.#whoami.$whoami()?.user.email ?? this.#user()?.email ?? null);

  readonly $roles = computed(() => this.#whoami.$roles().map((role) => role.name).join(' · ') || null);

  signOut() {
    // La sesión local se borra al terminar la llamada, responda o no el backend.
    this.#auth
      .logout()
      .pipe(finalize(() => this.#router.navigate(['/auth/sign-in'], { replaceUrl: true })))
      .subscribe({ error: () => undefined });
  }
}
