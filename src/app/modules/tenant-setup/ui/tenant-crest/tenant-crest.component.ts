import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from 'src/app/core/api/auth';
import { createTenantLogo, createTenantLogoConfirmation, deleteTenantLogo } from 'src/app/core/api/auth/functions';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { FilesService } from 'src/app/core/services/files';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ConfirmService, CrestComponent, IconComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';

const TYPES = ['image/png', 'image/jpeg'];
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Insignia del cuerpo (contrato 29): la que va en la central junto a «Siempre 0-9», en el parte y en el reporte de
 * búsqueda. PNG o JPEG de hasta 2 MB; se sube directo al almacenamiento con la URL prefirmada y después se confirma.
 * Solo quien administra el cuerpo (`tenant-settings:manage`) la cambia; es la única imagen pública (no vence).
 */
@Component({
  selector: 'app-tenant-crest',
  imports: [ButtonComponent, CrestComponent, IconComponent, NoticeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <app-section-label id="crest-title">Insignia del cuerpo</app-section-label>
    <section class="bg-card border-border rounded-card flex flex-wrap items-center gap-4 border p-4" aria-labelledby="crest-title">
      <app-crest [src]="$logoUrl()" [name]="$tenantName()" [size]="72" />
      <div class="flex min-w-48 grow basis-0 flex-col gap-0.5">
        <span class="text-body font-bold">{{ $logoUrl() ? 'Así se ve en la central, el parte y los reportes' : 'Sin insignia' }}</span>
        <span class="text-caption text-muted-foreground">PNG o JPEG de hasta 2 MB, cuadrada y con fondo transparente si se puede.</span>
      </div>
      @if (canManage) {
        <div class="flex flex-wrap gap-2">
          @if ($logoUrl()) {
            <button app-button type="button" variant="text" [disabled]="$busy()" (click)="remove()">Quitar</button>
          }
          <button app-button type="button" variant="tonal" [loading]="$busy()" (click)="fileInput.click()">
            <app-icon name="upload" [size]="18" />
            {{ $logoUrl() ? 'Cambiar insignia' : 'Subir insignia' }}
          </button>
        </div>
      }
      <input #fileInput type="file" class="sr-only" accept="image/png,image/jpeg" tabindex="-1" aria-hidden="true" (change)="picked(fileInput)" />
    </section>
    @if ($problem()) {
      <app-notice variant="critical">{{ $problem() }}</app-notice>
    }
  `,
})
export class TenantCrestComponent {
  readonly #api = inject(AuthApi);
  readonly #files = inject(FilesService);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  protected readonly canManage = inject(AccessService).can(PERMISSIONS.TENANT_SETTINGS.MANAGE);
  protected readonly $logoUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? 'el cuerpo');
  protected readonly $busy = signal(false);
  protected readonly $problem = signal<string | null>(null);

  protected async picked(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) return this.$problem.set('La insignia tiene que ser PNG o JPEG.');
    if (file.size > MAX_BYTES) return this.$problem.set('La insignia pesa más de 2 MB. Achícala e inténtalo de nuevo.');
    this.$problem.set(null);
    this.$busy.set(true);
    try {
      const upload = await firstValueFrom(this.#api.invoke(createTenantLogo, { body: { contentType: file.type, sizeBytes: file.size } }));
      await this.#files.put(upload.uploadUrl, upload.uploadHeaders, file);
      const { tenantLogoUrl } = await firstValueFrom(this.#api.invoke(createTenantLogoConfirmation, { fileId: upload.fileId }));
      this.#whoami.patchUser({ tenantLogoUrl });
      this.#toast.show('Insignia guardada.');
    } catch (error) {
      this.$problem.set(fileErrorText(error));
    } finally {
      this.$busy.set(false);
    }
  }

  protected async remove() {
    const ok = await this.#confirm.ask({ title: '¿Quitar la insignia?', message: 'La central, el parte y los reportes quedan sin insignia hasta que subas otra.', confirmText: 'Quitar' });
    if (!ok) return;
    this.$busy.set(true);
    try {
      await firstValueFrom(this.#api.invoke(deleteTenantLogo));
      this.#whoami.patchUser({ tenantLogoUrl: null });
    } catch {
      this.$problem.set('No pudimos quitar la insignia. Inténtalo de nuevo.');
    } finally {
      this.$busy.set(false);
    }
  }
}

/** Los errores de subir un archivo (contrato 29), en palabras. */
export function fileErrorText(error: unknown): string {
  const { code } = readApiError(error);
  if (code === 'FILE_TYPE_NOT_ALLOWED') return 'Ese tipo de archivo no se acepta. Usa PNG o JPEG.';
  if (code === 'FILE_TOO_LARGE') return 'El archivo pesa más de lo permitido.';
  if (code === 'FILE_NOT_UPLOADED') return 'El archivo no alcanzó a subirse. Inténtalo de nuevo.';
  if (code === 'PERMISSION_DENIED') return 'No tienes permiso para hacer este cambio.';
  return 'No pudimos subir el archivo. Revisa la conexión e inténtalo de nuevo.';
}
