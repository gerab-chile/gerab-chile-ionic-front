import { ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvatarComponent, IconComponent } from '../../atoms';
import { ClickOutsideDirective } from '../../utils';

export interface AccountMenuItem {
  label: string;
  icon: string;
  link: string;
  fragment?: string;
}

/**
 * Menú de la cuenta (avatar arriba a la derecha): quién está conectado, accesos de la cuenta y «Cerrar sesión».
 * Patrón de menú accesible: Escape lo cierra y devuelve el foco al avatar; flechas, Inicio y Fin recorren las opciones.
 */
@Component({
  selector: 'app-account-menu',
  imports: [AvatarComponent, IconComponent, RouterLink, ClickOutsideDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block', '(keydown)': 'onKeydown($event)' },
  template: `
    <div (appClickOutside)="close(false)">
      <button
        #trigger
        type="button"
        class="size-touch active:bg-muted flex items-center justify-center rounded-full"
        aria-haspopup="menu"
        [attr.aria-expanded]="$open()"
        aria-controls="account-menu"
        [attr.aria-label]="'Cuenta de ' + $name()"
        (click)="toggle()">
        <app-avatar [name]="$name()" size="s" />
      </button>

      @if ($open()) {
        <div
          id="account-menu"
          class="bg-card text-card-foreground border-border rounded-card animate-fade-in-down absolute top-full right-0 z-50 mt-2 flex w-72 flex-col border py-2 shadow-xl"
          role="menu"
          [attr.aria-label]="'Cuenta de ' + $name()">
          <div class="flex items-center gap-3 px-4 pt-2 pb-3">
            <app-avatar [name]="$name()" size="m" />
            <div class="flex min-w-0 flex-col">
              <span class="text-body truncate font-bold">{{ $name() }}</span>
              @if ($email()) {
                <span class="text-caption text-muted-foreground truncate">{{ $email() }}</span>
              }
              @if ($subtitle()) {
                <span class="text-caption text-muted-foreground truncate">{{ $subtitle() }}</span>
              }
            </div>
          </div>
          <div class="bg-border my-1 h-px" role="separator"></div>

          @for (item of $items(); track item.label) {
            <a
              #option
              role="menuitem"
              class="min-h-touch text-body active:bg-muted focus-visible:bg-muted flex items-center gap-3 px-4 outline-none hover:bg-muted"
              [routerLink]="item.link"
              [fragment]="item.fragment"
              (click)="close(false)">
              <app-icon [name]="item.icon" [size]="20" />
              {{ item.label }}
            </a>
          }

          <div class="bg-border my-1 h-px" role="separator"></div>
          <button
            #option
            type="button"
            role="menuitem"
            class="min-h-touch text-body text-destructive active:bg-muted focus-visible:bg-muted flex items-center gap-3 px-4 text-left font-bold outline-none hover:bg-muted"
            (click)="close(false); $signOut.emit()">
            <app-icon name="log-out" [size]="20" />
            Cerrar sesión
          </button>
        </div>
      }
    </div>
  `,
})
export class AccountMenuComponent {
  readonly $name = input.required<string>({ alias: 'name' });
  readonly $email = input<string | null>(null, { alias: 'email' });
  /** Cargos: «Capitán · Maquinista». */
  readonly $subtitle = input<string | null>(null, { alias: 'subtitle' });
  readonly $items = input<AccountMenuItem[]>([], { alias: 'items' });
  readonly $signOut = output<void>({ alias: 'signOut' });

  protected readonly $open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly options = viewChildren<ElementRef<HTMLElement>>('option');

  toggle() {
    if (this.$open()) return this.close(true);
    this.$open.set(true);
    // Al abrir, el foco va a la primera opción (cuando ya está en el DOM).
    setTimeout(() => this.focusOption(0));
  }

  close(returnFocus: boolean) {
    if (!this.$open()) return;
    this.$open.set(false);
    if (returnFocus) this.trigger().nativeElement.focus();
  }

  protected onKeydown(event: KeyboardEvent) {
    if (!this.$open()) return;
    const options = this.options().map((option) => option.nativeElement);
    const current = options.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: options.length - 1 };
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close(true);
    } else if (event.key === 'Tab') {
      this.close(false);
    } else if (event.key in moves) {
      event.preventDefault();
      this.focusOption((moves[event.key] + options.length) % options.length);
    }
  }

  private focusOption(index: number) {
    this.options()[index]?.nativeElement.focus();
  }
}
