import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { WhoamiService } from 'src/app/core/services/whoami';
import { printSheet } from 'src/app/shared/service-record/print-sheet';
import { ButtonComponent, ConfirmService, CrestComponent, HeadingComponent, IconComponent, NoticeComponent, QrCodeComponent, SkeletonComponent, ToastService, TplSetupWizardComponent } from 'src/ui';
import { OnboardingService, SetupAccess, SetupProgressService } from '../../data-access';

/**
 * Afiche del cuartel (T-157, contrato 67): el código QR del enlace de instalación del cuerpo (`/instalar/{slug}`), con
 * la insignia y el nombre del cuerpo arriba y tres pasos. Tinta sobre papel blanco, en claro y en noche; GERAB solo al
 * pie. El enlace se puede cambiar si se filtró (el afiche anterior deja de servir).
 */
@Component({
  selector: 'app-install-poster',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TplSetupWizardComponent, HeadingComponent, IconComponent, NoticeComponent, ButtonComponent, SkeletonComponent, QrCodeComponent, CrestComponent],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()" [substeps]="$substeps()">
      <div class="flex flex-col gap-1.5 md:flex-row md:items-end md:gap-4">
        <div class="flex grow flex-col gap-1.5">
          <h2 app-heading level="alarm-title">Afiche para el cuartel</h2>
          <p class="text-body-lg text-muted-foreground max-w-2xl">Imprímelo y pégalo junto al marcador. Quien lo escanea instala la app y entra con su enlace personal.</p>
        </div>
        <button app-button type="button" size="lg" [disabled]="!link.hasValue()" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir
        </button>
      </div>

      @if (link.error()) {
        <app-notice variant="critical">No pudimos cargar el enlace de instalación. Inténtalo de nuevo.</app-notice>
      } @else if (link.value(); as install) {
        <div #sheet class="rounded-card border-border w-full max-w-xl self-start overflow-hidden border">
          <article class="bg-qr-paper text-qr-ink flex flex-col items-center gap-6 px-10 py-12 text-center">
            <header class="flex flex-col items-center gap-3">
              <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="72" />
              <p class="font-display text-screen-title font-bold">{{ $tenantName() }}</p>
            </header>
            <h3 class="font-display text-alarm-title font-bold">Instala GERAB para recibir las alarmas</h3>
            <app-qr-code [value]="install.url" [label]="'Código QR para instalar GERAB: ' + install.url" [size]="280" />
            <p class="text-body font-mono break-all">{{ install.url }}</p>
            <ol class="text-body-lg flex max-w-sm list-decimal flex-col gap-1.5 pl-5 text-left">
              <li>Escanea el código con la cámara del celular.</li>
              <li>Instala la app y entra con el enlace que te llegó por WhatsApp.</li>
              <li>Deja activadas las notificaciones: así te suena la alarma.</li>
            </ol>
            <p class="text-caption text-print-muted">Generado con GERAB</p>
          </article>
        </div>

        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="outline" (click)="copy(install.url)">
            <app-icon name="copy" [size]="18" />
            Copiar el enlace
          </button>
          @if (canManage) {
            <button app-button type="button" variant="text" [loading]="$rotating()" (click)="rotate()">Cambiar el enlace</button>
          }
        </div>
      } @else {
        <app-skeleton class="h-96 max-w-xl" />
      }

      <ng-container tplFooter>
        <a app-button variant="outline" routerLink="/tenant-setup/invite">Volver a Acceso a la app</a>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class InstallPosterComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #onboarding = inject(OnboardingService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly canManage = inject(SetupAccess).canManageSettings();

  readonly $steps = computed(() => this.#progress.steps('invite'));
  readonly $substeps = computed(() => this.#progress.substeps('invite'));
  readonly $subtitle = this.#progress.$subtitle;
  readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? this.#progress.$tenantName() ?? '');
  readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);

  readonly link = rxResource({ stream: () => this.#onboarding.installLink() });
  readonly $rotating = signal(false);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Afiche GERAB · ${this.$tenantName()}`);
  }

  async copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      this.#toast.show('Enlace copiado.');
    } catch {
      this.#toast.show('No pudimos copiar el enlace. Cópialo desde el afiche.', 'error');
    }
  }

  async rotate() {
    const ok = await this.#confirm.ask({
      title: 'Cambiar el enlace de instalación',
      message: 'Los afiches impresos dejan de servir: tendrás que imprimir y pegar el nuevo. Úsalo si el enlace llegó a quien no debía.',
      confirmText: 'Cambiar el enlace',
    });
    if (!ok) return;
    this.$rotating.set(true);
    this.#onboarding.rotateInstallLink().subscribe({
      next: (install) => {
        this.$rotating.set(false);
        this.link.set(install);
        this.#toast.show('Enlace cambiado. Imprime el afiche nuevo.');
      },
      error: () => {
        this.$rotating.set(false);
        this.#toast.show('No pudimos cambiar el enlace. Inténtalo de nuevo.', 'error');
      },
    });
  }
}
