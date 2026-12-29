import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { EXPORT_NAMES_LABELS, FREE_TEXT_MODE_LABELS, IncidentReplayApi, ReplayExportNames, ReplayFreeTextMode, ReplaySettings, RETENTION_RANGE } from 'src/app/shared/incident-replay';
import { ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, ToastService } from 'src/ui';

/**
 * Administración › «Repetición de emergencias» (T-155 · contrato 71). Lo que elige cada cuerpo:
 * - cuánto se guarda el recorrido simplificado de los voluntarios (de 30 días a 5 años);
 * - qué pasa con las notas escritas a mano en la vista sin nombres;
 * - si el registro para la fiscalía se puede exportar con nombres.
 * Lo fijo (nombres ocultos por defecto, la auditoría y lo que nunca viaja) no se cambia aquí.
 */
@Component({
  selector: 'app-replay-admin',
  imports: [ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-3.5' },
  template: `
    <h1 app-heading>Repetición de emergencias</h1>
    @if (!$canManage()) {
      <app-notice variant="info">Solo lectura: para cambiar estos ajustes hace falta el permiso para configurar el cuerpo.</app-notice>
    }
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="replay-settings">
        <app-section-label id="replay-settings">Lo que decide el cuerpo</app-section-label>
        <p class="text-body text-muted-foreground">
          Después del cierre operativo, la revisión puede ver la emergencia en el mapa: carros, voluntarios, marcas y bitácora en su momento. Los nombres van ocultos por defecto y cada lectura con nombres queda registrada.
        </p>
        <app-field label="Guardar el recorrido de los voluntarios (días)" for="replay-days" [hint]="'De ' + range.min + ' a ' + range.max + ' días desde el cierre. Un punto por minuto; las posiciones completas se borran a los 30 días.'">
          <input app-input mono id="replay-days" inputmode="numeric" enterkeyhint="done" [disabled]="!$canManage()" [value]="$days()" (input)="$days.set($any($event.target).value)" (keydown.enter)="save(settings)" />
        </app-field>
        <span class="text-label text-muted-foreground">Notas escritas a mano, sin nombres</span>
        <app-segmented label="Notas escritas a mano, sin nombres" [options]="freeTextOptions" [value]="$freeText()" (valueChange)="$canManage() && $freeText.set($event)" />
        <p class="text-caption text-muted-foreground">GERAB reemplaza los nombres conocidos, pero una nota puede traer otros datos. Ocultas, se ven solo con «Mostrar nombres».</p>
        <span class="text-label text-muted-foreground">Registro para la fiscalía</span>
        <app-segmented label="Registro para la fiscalía" [options]="exportOptions" [value]="$exportNames()" (valueChange)="$canManage() && $exportNames.set($event)" />
        @if (settings.updatedAt) {
          <p class="text-caption text-muted-foreground">Último cambio: {{ day(settings.updatedAt) }}{{ settings.updatedBy ? ' · ' + settings.updatedBy.name : '' }}</p>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        @if ($canManage()) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save(settings)"><app-icon name="save" [size]="20" />Guardar</button>
        }
      </section>
    } @else if ($loadError()) {
      <app-notice variant="warning">No se pudieron cargar los ajustes de la repetición.</app-notice>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }
  `,
})
export class ReplayAdminComponent {
  readonly #api = inject(IncidentReplayApi);
  readonly #whoami = inject(WhoamiService);
  readonly #toast = inject(ToastService);

  protected readonly range = RETENTION_RANGE;
  protected readonly freeTextOptions: SegmentedOption<ReplayFreeTextMode>[] = (['SHOW', 'HIDE'] as const).map((value) => ({ value, label: FREE_TEXT_MODE_LABELS[value] }));
  protected readonly exportOptions: SegmentedOption<ReplayExportNames>[] = (['ALLOWED', 'WITHOUT_NAMES'] as const).map((value) => ({ value, label: EXPORT_NAMES_LABELS[value] }));

  protected readonly $canManage = computed(() => this.#whoami.$permissions().has(PERMISSIONS.TENANT_SETTINGS.MANAGE));
  protected readonly $settings = signal<ReplaySettings | null>(null);
  protected readonly $loadError = signal(false);
  protected readonly $days = signal('');
  protected readonly $freeText = signal<ReplayFreeTextMode>('SHOW');
  protected readonly $exportNames = signal<ReplayExportNames>('ALLOWED');
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    this.#load();
  }

  #load() {
    this.#api.settings().subscribe({ next: (settings) => this.#apply(settings), error: () => this.$loadError.set(true) });
  }

  #apply(settings: ReplaySettings) {
    this.$settings.set(settings);
    this.$days.set(String(settings.trackRetentionDays));
    this.$freeText.set(settings.freeTextMode);
    this.$exportNames.set(settings.exportWithNames);
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  protected save(current: ReplaySettings) {
    if (!this.$canManage() || this.$busy()) return;
    const days = Number(this.$days().trim());
    if (!Number.isInteger(days) || days < RETENTION_RANGE.min || days > RETENTION_RANGE.max) return this.$error.set(`Los días van de ${RETENTION_RANGE.min} a ${RETENTION_RANGE.max}.`);
    this.$error.set(null);
    this.$busy.set(true);
    this.#api.saveSettings({ version: current.version, trackRetentionDays: days, freeTextMode: this.$freeText(), exportWithNames: this.$exportNames() }).subscribe({
      next: (saved) => {
        this.$busy.set(false);
        this.#apply(saved);
        this.#toast.show('Guardado.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        const { code, status, details } = readApiError(error);
        if (code === 'STALE_REPLAY_SETTINGS') {
          this.#toast.show('Alguien cambió estos ajustes recién. Cargamos lo vigente: revisa y vuelve a guardar.', 'warning');
          const fresh = details['current'] as ReplaySettings | undefined;
          return fresh ? this.#apply(fresh) : this.#load();
        }
        this.$error.set(status === 400 ? 'Revisa los valores: alguno está fuera de rango.' : status === 0 ? 'No hay conexión. Intenta de nuevo.' : 'No se pudo guardar.');
      },
    });
  }
}
