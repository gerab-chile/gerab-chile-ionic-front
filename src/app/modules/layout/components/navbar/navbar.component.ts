import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/modules/auth/pages/data-access';
import { IconComponent } from 'src/ui';
import { MenuService } from '../../services/menu.service';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
})
export class NavbarComponent {
  readonly menuService = inject(MenuService);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  readonly $user = this.#auth.$user;

  logout() {
    this.#auth.clearSession();
    this.#router.navigate(['/auth/sign-in']);
  }
}
