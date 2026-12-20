import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AccessLinkStatus } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, CheckboxComponent, ChipComponent, ChipVariant, IconComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent, ToastService } from 'src/ui';
import { AccessLink, OnboardingService } from '../../data-access/onboarding.service';
import { setupErrorMessage } from '../../data-access/operations-labels';
import { SetupProgressService } from '../../data-access/setup-progress.service';
import { companyShort, inviteMessage, whatsappUrl } from '../../pages/test-alarm-step/share';

const STATUS: Record<AccessLinkStatus, { label: string; chip: ChipVariant }> = {
  ACTIVE: { label: 'Enlace listo', chip: 'info' },
  USED: { label: 'Ya entró', chip: 'success' },
  EXPIRED: { label: 'Venció', chip: 'warning' },
  REVOKED: { label: 'Reemplazado', chip: 'neutral' },
};

/**
 * Acceso de los voluntarios importados (T-157, contrato 67): un enlace personal de un solo uso por persona, para mandar
 * por WhatsApp a su celular o copiar. Al abrirlo crea su contraseña y queda con la cuenta ligada a su ficha. Más el
 * afiche del cuartel con el código QR para instalar la app.
 */
@Component({
  selector: 'app-access-links',
  imports: [RouterLink, ButtonComponent, CheckboxComponent, ChipComponent, IconComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-5' },
  template: `
    <section class="flex flex-col gap-3" aria-labelledby="links-title">
      <app-section-label id="links-title">Enlaces personales para entrar</app-section-label>
      <p class="text-body text-muted-foreground">
        Cada voluntario recibe por WhatsApp su enlace. Con él crea su contraseña y entra a GERAB con su ficha, sin esperar un correo. Sirve una vez y dura 14 días.
      </p>
      @if (links.error()) {
        <app-notice variant="critical">No pudimos cargar los enlaces. Inténtalo de nuevo.</app-notice>
      } @else if (links.hasValue()) {
        <div class="flex flex-wrap items-center gap-3">
          <button app-button type="button" [loading]="$generating()" (click)="generate()">
            <app-icon name="link" [size]="18" />
            Crear enlaces para los voluntarios sin cuenta
          </button>
          <app-checkbox [(checked)]="$sendEmail">Mandarlo también por correo a quien lo tenga en su ficha</app-checkbox>
        </div>
        @if (links.value().length) {
          <ul class="bg-card border-border rounded-card flex flex-col border" aria-label="Enlaces de acceso">
            @for (link of links.value(); track link.firefighterId) {
              @let status = statusOf(link.status);
              <li class="border-border flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 last:border-b-0">
                <span class="flex min-w-0 grow flex-col">
                  <span class="text-body-lg truncate font-bold">{{ link.name }}</span>
                  <span class="text-caption text-muted-foreground">
                    {{ company(link.companyNumber) }}{{ link.phone ? ' · ' + link.phone : ' · sin celular en la ficha' }}{{ link.emailSent ? ' · correo enviado' : '' }}
                  </span>
                </span>
                <app-chip [variant]="status.chip">{{ status.label }}</app-chip>
                @if (link.status === 'ACTIVE' && link.url) {
                  <a app-button variant="outline" target="_blank" rel="noopener" [href]="whatsapp(link)">
                    <app-icon name="message-circle" [size]="18" />
                    WhatsApp
                  </a>
                  <button app-button type="button" variant="text" [attr.aria-label]="'Copiar el enlace de ' + link.name" (click)="copy(link)">
                    <app-icon name="copy" [size]="18" />
                    Copiar
                  </button>
                } @else if (link.status !== 'USED') {
                  <button app-button type="button" variant="text" [loading]="$generating()" (click)="generate([link.firefighterId])">Crear otro</button>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="text-body text-muted-foreground">Todavía no hay enlaces creados.</p>
        }
      } @else {
        <app-skeleton class="h-24" />
      }
    </section>

    <section class="rounded-card border-border bg-card flex flex-col gap-2 border p-4 md:flex-row md:items-center md:gap-4" aria-labelledby="poster-title">
      <app-icon class="text-muted-foreground shrink-0" name="qr-code" [size]="40" />
      <div class="flex grow flex-col gap-0.5">
        <h3 id="poster-title" class="text-body-lg font-bold">Afiche para el cuartel</h3>
        <p class="text-body text-muted-foreground">Un código QR para que cada voluntario instale la app. Imprímelo y pégalo junto al marcador.</p>
      </div>
      <a app-button variant="outline" class="shrink-0" routerLink="/tenant-setup/poster">
        <app-icon name="printer" [size]="18" />
        Ver e imprimir
      </a>
    </section>
  `,
})
export class AccessLinksComponent {
  readonly #onboarding = inject(OnboardingService);
  readonly #progress = inject(SetupProgressService);
  readonly #toast = inject(ToastService);

  readonly links = rxResource({ stream: () => this.#onboarding.accessLinks() });
  protected readonly $sendEmail = signal(false);
  protected readonly $generating = signal(false);
  protected readonly company = companyShort;

  protected statusOf(status: AccessLinkStatus) {
    return STATUS[status];
  }

  protected whatsapp(link: AccessLink): string {
    return whatsappUrl(link.phone, inviteMessage(link.name, this.#progress.$tenantName(), link.url!));
  }

  protected async copy(link: AccessLink) {
    try {
      await navigator.clipboard.writeText(link.url!);
      this.#toast.show(`Enlace de ${link.name} copiado.`);
    } catch {
      this.#toast.show('No pudimos copiar el enlace. Mantén presionado el botón de WhatsApp para copiarlo.', 'error');
    }
  }

  /** Sin ids: todos los activos sin cuenta (reemplaza los enlaces anteriores). */
  protected generate(firefighterIds?: string[]) {
    if (this.$generating()) return;
    this.$generating.set(true);
    this.#onboarding
      .createAccessLinks(firefighterIds, this.$sendEmail())
      .pipe(catchError((error) => of({ error })))
      .subscribe((result) => {
        this.$generating.set(false);
        if ('error' in result) {
          const { code } = readApiError(result.error);
          this.#toast.show(code === 'FIREFIGHTER_HAS_ACCOUNT' ? 'Esa persona ya tiene cuenta. Actualizamos la lista.' : setupErrorMessage(result.error, 'No pudimos crear los enlaces. Inténtalo de nuevo.'), 'error');
          this.links.reload();
          return;
        }
        const created = result.length;
        this.#toast.show(created ? (created === 1 ? 'Enlace listo para mandar.' : `${created} enlaces listos para mandar.`) : 'Todos los voluntarios activos ya tienen cuenta.');
        this.links.reload();
      });
  }
}
