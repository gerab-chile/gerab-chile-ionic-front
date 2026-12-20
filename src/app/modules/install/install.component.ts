import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OperationsApi } from 'src/app/core/api/operations';
import { findPublicTenant } from 'src/app/core/api/operations/functions';
import { NativeService } from 'src/app/core/services/native';
import { readApiError } from 'src/app/core/utils';
import { environment } from 'src/environments/environment';
import { ButtonComponent, CrestComponent, HeadingComponent, IconComponent, NoticeComponent, SkeletonComponent, TplSplitAuthComponent } from 'src/ui';

/**
 * Instalar GERAB (T-157, contrato 67): `/instalar/{slug}`, sin sesión. Es el destino del código QR del afiche del
 * cuartel. Muestra el cuerpo y ofrece lo que exista: Google Play o App Store según el celular (`appStoreUrls` del
 * ambiente) y, mientras la app no esté publicada, la versión web. Dentro de la app instalada lleva directo a entrar.
 */
@Component({
  selector: 'app-install',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TplSplitAuthComponent, HeadingComponent, ButtonComponent, IconComponent, NoticeComponent, CrestComponent, SkeletonComponent],
  template: `
    <app-tpl-split-auth brandText="Siempre 0-9">
      @if (tenant.error()) {
        <div class="flex flex-col gap-2">
          <h1 app-heading level="alarm-title">Este código ya no sirve</h1>
          <p class="text-body-lg text-muted-foreground">{{ $problem() }}</p>
        </div>
      } @else if (tenant.value(); as t) {
        <div class="flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <app-crest [src]="t.crestUrl" [name]="t.name" [size]="56" />
            <p class="text-body-lg font-bold">{{ t.name }}</p>
          </div>
          <h1 app-heading level="alarm-title">Instala GERAB para recibir las alarmas</h1>
          <p class="text-body-lg text-muted-foreground">Después entra con el enlace personal que te llegó por WhatsApp.</p>
        </div>

        <div class="flex flex-col gap-2.5">
          @if (native.isNative) {
            <a app-button size="lg" routerLink="/auth/sign-in">Ya tienes la app: entrar</a>
          } @else {
            @for (store of $stores(); track store.url) {
              <a app-button size="lg" [href]="store.url" rel="noopener">
                <app-icon name="download" [size]="20" />
                {{ store.label }}
              </a>
            }
            @if (!$stores().length) {
              <app-notice variant="info" title="La app todavía no está en las tiendas">
                Mientras tanto, usa GERAB desde el navegador. En el iPhone, agrégala a la pantalla de inicio para recibir avisos.
              </app-notice>
            }
            <a app-button [variant]="$stores().length ? 'text' : 'primary'" size="lg" routerLink="/auth/sign-in">Usar GERAB en el navegador</a>
          }
        </div>
        <ol class="text-body flex list-decimal flex-col gap-1 pl-5">
          <li>Instala la app o ábrela en el navegador.</li>
          <li>Abre tu enlace personal de WhatsApp y crea tu contraseña.</li>
          <li>Deja activadas las notificaciones: así te suena la alarma.</li>
        </ol>
      } @else {
        <app-skeleton class="h-64" />
      }
    </app-tpl-split-auth>
  `,
})
export class InstallComponent {
  readonly #api = inject(OperationsApi);
  readonly native = inject(NativeService);
  readonly #slug = inject(ActivatedRoute).snapshot.paramMap.get('slug') ?? '';

  readonly tenant = rxResource({ stream: () => this.#api.invoke(findPublicTenant, { slug: this.#slug }) });

  readonly $problem = computed(() => {
    const { status } = readApiError(this.tenant.error());
    if (status === 0) return 'No hay conexión. Revisa tu internet y vuelve a escanear el código.';
    return 'El cuerpo cambió su código de instalación. Pide el afiche nuevo en tu cuartel.';
  });

  /** Primero la tienda del celular que abrió la página. */
  readonly $stores = computed(() => {
    const { android, ios } = environment.appStoreUrls;
    const agent = navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(agent);
    const isAndroid = /Android/i.test(agent);
    const stores = [
      android ? { url: android, label: 'Descargar en Google Play', first: isAndroid } : null,
      ios ? { url: ios, label: 'Descargar en App Store', first: isIos } : null,
    ].filter((store): store is { url: string; label: string; first: boolean } => !!store);
    // En un celular se ofrece solo su tienda; en un computador, las dos.
    const own = stores.filter((store) => store.first);
    return isIos || isAndroid ? own : stores;
  });
}
