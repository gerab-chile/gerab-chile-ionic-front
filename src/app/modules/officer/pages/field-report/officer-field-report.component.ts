import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, IconComponent, NoticeComponent, ProgressBarComponent, SectionLabelComponent, ToastService, TopBarComponent, SKELETONS} from 'src/ui';
import { FieldReport, FieldValue, OfficerApi, OfficerOutbox, OfficerPhotos, TypeOption } from '../../data-access';
import { OfficerTypeSheetComponent, TypeChoice } from '../../ui/officer-type-sheet.component';
import { FieldReportFieldComponent } from '../../ui/field-report-field.component';

/**
 * Toma de datos (contrato 11, `save-field-report`): el formulario de la clave confirmada, con herencia de la clave
 * padre. Cada campo se guarda solo al salir de él, primero en el celular (cola sin señal) y después en el backend, donde
 * gana el más nuevo por campo. Arriba, cuántos obligatorios faltan; abajo, las fotos.
 */
@Component({
  selector: 'app-officer-field-report',
  imports: [...SKELETONS, ButtonComponent, FieldReportFieldComponent, IconComponent, NoticeComponent, OfficerTypeSheetComponent, ProgressBarComponent, SectionLabelComponent, TopBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Toma de datos" backLabel="Panel" (back)="back()" />

    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-3.5 pb-8">
        @if ($report(); as report) {
          <section class="flex flex-col gap-2" aria-label="Avance">
            <p class="text-body flex items-baseline justify-between gap-3">
              <b>{{ $requiredDone() }} de {{ $requiredTotal() }} datos obligatorios</b>
              <span class="text-caption text-muted-foreground">{{ $saveState() }}</span>
            </p>
            <app-progress-bar tone="alarm" [value]="$requiredTotal() ? ($requiredDone() / $requiredTotal()) * 100 : 100" label="Datos obligatorios" />
            @if ($missingLabels().length) {
              <p class="text-caption text-muted-foreground">Faltan: {{ $missingLabels().join(', ') }}.</p>
            }
          </section>

          @if (!report.typeConfirmed) {
            <app-notice variant="info" title="Clave sin confirmar">La subclave puede agregar campos. Confírmala antes de llenar.</app-notice>
            <button app-button variant="tonal" type="button" class="-mt-2 self-start" [loading]="$typeLoading()" (click)="openType()">
              <app-icon name="pencil" [size]="20" />
              Confirmar la clave
            </button>
          }
          @for (rejection of $rejections(); track $index) {
            <app-notice variant="critical" dismissible (dismissed)="outbox.dismissRejections()">{{ rejection }}</app-notice>
          }

          <section class="bg-card border-border rounded-card flex flex-col gap-5 border p-4" aria-label="Campos">
            @for (field of $fields(); track field.key) {
              <app-field-report-field [field]="field" [value]="$values()[field.key] ?? null" [disabled]="$closed()" (changed)="save(field.key, $event)" />
            }
          </section>

          <section class="flex flex-col gap-2.5" aria-labelledby="photos-title">
            <h2 id="photos-title"><app-section-label>Fotos</app-section-label></h2>
            @if (report.photos.length) {
              <ul class="grid grid-cols-3 gap-2">
                @for (photo of report.photos; track photo.id) {
                  <li class="bg-muted rounded-tile aspect-square overflow-hidden">
                    @if (photo.url) {
                      <img class="size-full object-cover" [src]="photo.url" [alt]="photo.caption ?? 'Foto de la emergencia'" loading="lazy" />
                    } @else {
                      <span class="text-muted-foreground flex size-full items-center justify-center"><app-icon name="image-off" [size]="24" /></span>
                    }
                  </li>
                }
              </ul>
            }
            @if ($pendingPhotos()) {
              <p class="text-caption text-muted-foreground">{{ $pendingPhotos() === 1 ? '1 foto' : $pendingPhotos() + ' fotos' }} por subir.</p>
            } @else if (!report.photos.length) {
              <p class="text-body text-muted-foreground">Sin fotos todavía.</p>
            }
            @if (!$closed()) {
              <button app-button variant="tonal" type="button" class="self-start" (click)="photoInput.click()">
                <app-icon name="camera" [size]="20" />
                Tomar foto
              </button>
              <input #photoInput type="file" accept="image/*" capture="environment" hidden (change)="photoPicked($event)" />
            }
          </section>
        } @else if ($loadError(); as error) {
          <app-notice [variant]="error.offline ? 'warning' : 'critical'">{{ error.text }}</app-notice>
          <button app-button variant="tonal" type="button" class="self-start" (click)="load()">Reintentar</button>
        } @else {
          <app-skeleton size="text" class="w-1/2" />
          <app-skeleton size="text" shape="pill" />
          <div class="bg-card border-border rounded-card border p-4"><app-form-skeleton [fields]="5" long label="Cargando la toma de datos…" /></div>
        }
      </div>
    </div>

    <app-officer-type-sheet
      [open]="$typeOpen()"
      [options]="$typeOptions()"
      [saving]="$typeSaving()"
      [error]="$typeError()"
      [needsNote]="$typeNeedsNote()"
      (confirmed)="confirmType($event)"
      (dismiss)="$typeOpen.set(false)" />
  `,
})
export class OfficerFieldReportComponent {
  readonly #api = inject(OfficerApi);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #toast = inject(ToastService);
  readonly #photos = inject(OfficerPhotos);
  readonly outbox = inject(OfficerOutbox);

  readonly incidentId = input.required<string>();

  readonly #loaded = signal<FieldReport | null>(null);
  protected readonly $loadError = signal<{ text: string; offline: boolean } | null>(null);
  /** El backend respondió 409 INCIDENT_CLOSED: ya no se edita. */
  protected readonly $closed = signal(false);

  /** Lo último del backend: la carga o la respuesta del último guardado (trae lo de otros celulares). */
  protected readonly $report = computed<FieldReport | null>(() => this.outbox.$fieldReportSaved()[this.incidentId()] ?? this.#loaded());
  protected readonly $fields = computed(() => [...(this.$report()?.fields ?? [])].sort((a, b) => a.position - b.position));
  /** Lo guardado más lo escrito en el celular que todavía no sale. */
  protected readonly $values = computed(() => {
    const values: Record<string, FieldValue> = {};
    for (const [key, entry] of Object.entries(this.$report()?.values ?? {})) values[key] = entry.value;
    for (const field of this.outbox.$fields()) if (field.incidentId === this.incidentId()) values[field.key] = field.value;
    return values;
  });
  protected readonly $missingLabels = computed(() => {
    const values = this.$values();
    return this.$fields()
      .filter((field) => field.required && !filled(values[field.key]))
      .map((field) => field.label);
  });
  protected readonly $requiredTotal = computed(() => this.$fields().filter((field) => field.required).length);
  protected readonly $requiredDone = computed(() => this.$requiredTotal() - this.$missingLabels().length);
  protected readonly $pendingFields = computed(() => this.outbox.$fields().filter((field) => field.incidentId === this.incidentId()).length);
  protected readonly $pendingPhotos = computed(() => this.outbox.$photos().filter((photo) => photo.incidentId === this.incidentId()).length);
  protected readonly $saveState = computed(() => {
    if (this.$pendingFields()) return this.outbox.$offline() ? 'Sin señal: se guarda al recuperarla' : 'Guardando…';
    return 'Guardado';
  });
  protected readonly $rejections = computed(() =>
    this.outbox
      .$rejections()
      .filter((rejection) => rejection.incidentId === this.incidentId() && rejection.what === 'field')
      .map((rejection) => {
        const label = this.$fields().find((field) => field.key === rejection.label)?.label ?? rejection.label;
        return rejection.code === 'INCIDENT_CLOSED' ? 'La emergencia ya está cerrada: no se guardó.' : `«${label}» no se guardó: el dato no es válido.`;
      }),
  );

  constructor() {
    effect(() => {
      this.incidentId();
      this.load();
    });
    // Al terminar de subir una foto, se recarga para verla con su URL.
    let photos = 0;
    effect(() => {
      const pending = this.$pendingPhotos();
      if (pending < photos) this.load();
      photos = pending;
    });
    effect(() => {
      // Solo el rechazo de la toma de datos: en el cierre operativo los hitos ya no entran, pero la toma de datos sí
      // (contrato 11); se cierra con la emergencia CLOSED.
      const closed = this.outbox.$rejections().some(
        (rejection) => rejection.incidentId === this.incidentId() && rejection.what === 'field' && rejection.code === 'INCIDENT_CLOSED',
      );
      if (closed) this.$closed.set(true);
    });
  }

  load() {
    this.$loadError.set(null);
    this.#api.fieldReport(this.incidentId()).subscribe({
      next: (report) => this.#loaded.set(report),
      error: (error) => {
        const { status } = readApiError(error);
        this.$loadError.set(
          status === 0
            ? { text: 'No hay conexión. La toma de datos se abre al recuperarla.', offline: true }
            : status === 403
              ? { text: 'Tu cuenta no tiene permiso para la toma de datos.', offline: false }
              : { text: 'No se pudo cargar la toma de datos.', offline: false },
        );
      },
    });
  }

  // ---------- Confirmar la clave aquí mismo ----------
  protected readonly $typeOptions = signal<readonly TypeOption[]>([]);
  protected readonly $typeOpen = signal(false);
  protected readonly $typeLoading = signal(false);
  protected readonly $typeSaving = signal(false);
  protected readonly $typeError = signal<string | null>(null);
  protected readonly $typeNeedsNote = signal(false);

  /** Las subclaves vienen en el panel. */
  openType() {
    this.$typeLoading.set(true);
    this.$typeError.set(null);
    this.#api.panel(this.incidentId()).subscribe({
      next: (panel) => {
        this.$typeLoading.set(false);
        this.$typeOptions.set(panel.typeOptions);
        this.$typeOpen.set(true);
      },
      error: () => {
        this.$typeLoading.set(false);
        this.#toast.show('No hay conexión. Confirma la clave al recuperarla.', 'error');
      },
    });
  }

  confirmType(choice: TypeChoice) {
    this.$typeSaving.set(true);
    this.$typeError.set(null);
    this.#api.confirmType(this.incidentId(), choice).subscribe({
      next: ({ confirmedType }) => {
        this.$typeSaving.set(false);
        this.$typeOpen.set(false);
        this.#toast.show(`Clave confirmada: ${confirmedType.code}. Se actualizaron los campos.`, 'success');
        this.load();
      },
      error: (error) => {
        this.$typeSaving.set(false);
        const { code, status } = readApiError(error);
        this.$typeNeedsNote.set(code === 'INCIDENT_TYPE_NOT_DESCENDANT' || code === 'NOTE_REQUIRED');
        this.$typeError.set(
          code === 'INCIDENT_TYPE_NOT_DESCENDANT' || code === 'NOTE_REQUIRED'
            ? 'Esa clave no es de la preliminar: escribe por qué cambia y vuelve a confirmar.'
            : code === 'STALE_UPDATE'
            ? 'Alguien confirmó otra clave hace un momento. Vuelve a abrir la lista.'
            : code === 'INCIDENT_CLOSED'
              ? 'La emergencia ya está cerrada.'
              : status === 0
                ? 'No hay conexión. Vuelve a intentarlo al recuperarla.'
                : 'No se pudo confirmar la clave.',
        );
      },
    });
  }

  back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }

  async save(key: string, value: FieldValue) {
    await this.outbox.setField(this.incidentId(), key, value);
    void this.outbox.flush();
  }

  async photoPicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const result = await this.#photos.add(this.incidentId(), file);
    this.#toast.show(result.message, result.ok ? 'success' : 'error');
  }
}

function filled(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}
