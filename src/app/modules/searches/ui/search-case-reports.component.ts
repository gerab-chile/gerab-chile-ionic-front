import { booleanAttribute, ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { readApiError } from 'src/app/core/utils';
import {
  CASE_REPORT_RECIPIENT_LABELS,
  CASE_REPORT_RECIPIENTS,
  CASE_REPORT_STATUS_LABELS,
  clock,
  SearchCaseReport,
  SearchesApi,
  searchErrorText,
} from 'src/app/shared/searches';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, MapContextLevel, MapVectorContext, NoticeComponent, SectionLabelComponent, SegmentedComponent, ToastService, ToggleComponent } from 'src/ui';

type Recipient = (typeof CASE_REPORT_RECIPIENTS)[number];

/**
 * «Reportes de búsqueda» del tablero (contrato 27): el PDF para Carabineros, PDI, la Fiscalía o SENAPRED, que no entran a
 * GERAB (T-104). Cada uno es una versión con su hora de corte; la lista dice qué se entregó a quién. El PDF se pide con
 * una URL firmada de 10 minutos justo al abrirlo. `refresh` cambia cuando llega `search.updated`.
 */
@Component({
  selector: 'app-search-case-reports',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="grow"><app-section-label>Reportes entregados · {{ $reports().length }}</app-section-label></h2>
      @if ($canGenerate()) {
        <button app-button type="button" variant="text" (click)="openSheet()">
          <app-icon name="file-text" [size]="18" />
          Generar reporte
        </button>
      }
    </div>
    @for (report of $reports(); track report.id) {
      <article class="bg-card border-border rounded-card flex flex-col gap-1.5 border p-3" [attr.aria-label]="'Reporte versión ' + report.version">
        <span class="flex items-center gap-2">
          <span class="text-body grow font-bold">v{{ report.version }} · {{ recipientOf(report) }}</span>
          <app-chip [variant]="report.status === 'READY' ? 'success' : report.status === 'GENERATING' ? 'info' : 'neutral'">{{ statusLabels[report.status] }}</app-chip>
        </span>
        @if (report.origin === 'OPERATIONAL_CLOSE') {
          <!-- Contrato 38: el informe final que se generó solo al cerrar. -->
          <span class="text-caption text-muted-foreground flex items-center gap-1.5"><app-icon name="archive" [size]="14" />Generado al cerrar la emergencia</span>
        }
        <span class="text-caption text-muted-foreground">
          Datos hasta las {{ clock(report.cutoffAt) }} · {{ report.createdBy ?? 'sin dato' }} · {{ report.includeMedical ? 'con datos médicos' : 'sin datos médicos' }} · {{ report.includePersonnelNames ? 'con nombres' : 'sin nombres' }}
        </span>
        @if (report.status === 'READY' || report.status === 'FAILED') {
          <span class="flex flex-wrap gap-2 pt-1">
            <button app-button type="button" variant="tonal" [loading]="$opening() === report.id" (click)="open(report, 'view')">
              <app-icon name="file-text" [size]="16" />
              {{ report.status === 'FAILED' ? 'Volver a armar' : 'Ver PDF' }}
            </button>
            @if (report.status === 'READY') {
              <button app-button type="button" variant="text" (click)="open(report, 'share')">Compartir</button>
              <button app-button type="button" variant="text" (click)="open(report, 'download')">Descargar</button>
            }
          </span>
        }
      </article>
    } @empty {
      <p class="text-body text-muted-foreground">Ningún reporte generado. Se arma uno para cada institución que lo pida, en cualquier momento de la búsqueda.</p>
    }

    <app-form-sheet [open]="$sheetOpen()" title="Generar reporte de búsqueda" description="Con los datos que hay a esta hora: la ficha, el resumen, el esquema del terreno, la cronología, los indicios con su custodia y el hallazgo." (dismiss)="$sheetOpen.set(false)">
      <app-segmented label="Para quién" [options]="recipientOptions" [(value)]="$recipient" />
      <app-field [label]="$recipient() === 'OTHER' ? 'Institución' : 'Unidad (opcional)'" for="report-recipient" hint="Por ejemplo: Carabineros de Lanco, Fiscalía Local de Panguipulli.">
        <input app-input id="report-recipient" maxlength="120" [value]="$detail()" (input)="$detail.set($any($event.target).value)" />
      </app-field>
      @if (canSeeSensitive) {
        <div class="flex items-center gap-3">
          <span class="flex grow flex-col">
            <span class="text-body font-bold">Incluir datos médicos</span>
            <span class="text-caption text-muted-foreground">Condición médica, medicamentos y quien avisó. Solo si la institución los necesita.</span>
          </span>
          <app-toggle ariaLabel="Incluir datos médicos" [checked]="$medical()" (changed)="$medical.set($event)" />
        </div>
      }
      <div class="flex items-center gap-3">
        <span class="flex grow flex-col">
          <span class="text-body font-bold">Incluir nombres del personal</span>
          <span class="text-caption text-muted-foreground">Sin nombres van los totales por institución. Nunca van teléfonos.</span>
        </span>
        <app-toggle ariaLabel="Incluir nombres del personal" [checked]="$names()" (changed)="$names.set($event)" />
      </div>
      <app-notice variant="info" icon="lock">El reporte tiene datos personales: entrégalo solo a la institución destinataria.</app-notice>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheetOpen.set(false)">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="generate()">Generar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class SearchCaseReportsComponent {
  readonly #api = inject(SearchesApi);
  readonly #toast = inject(ToastService);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $canGenerate = input(false, { alias: 'canGenerate', transform: booleanAttribute });
  /** Cambia con cada `search.updated`: vuelve a pedir la lista (el PDF pasa a listo). */
  readonly $refresh = input<unknown>(null, { alias: 'refresh' });
  /** Junta los caminos, el agua y los lugares de la zona (el mapa del tablero), para el esquema del PDF. */
  readonly $context = input<((level: MapContextLevel) => Promise<MapVectorContext | null>) | null>(null, { alias: 'context' });

  protected readonly canSeeSensitive = inject(AccessService).can(PERMISSIONS.SEARCHES.SEE_SENSITIVE);
  protected readonly statusLabels = CASE_REPORT_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly recipientOptions = CASE_REPORT_RECIPIENTS.map((value) => ({ value, label: CASE_REPORT_RECIPIENT_LABELS[value] }));
  protected readonly $reports = signal<readonly SearchCaseReport[]>([]);
  protected readonly $sheetOpen = signal(false);
  protected readonly $recipient = signal<Recipient>('POLICE');
  protected readonly $detail = signal('');
  protected readonly $medical = signal(false);
  protected readonly $names = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $opening = signal<string | null>(null);
  #requestId = crypto.randomUUID();

  constructor() {
    effect(() => {
      const id = this.$incidentId();
      this.$refresh();
      untracked(() => this.#load(id));
    });
  }

  protected recipientOf(report: SearchCaseReport): string {
    return report.recipientDetail || CASE_REPORT_RECIPIENT_LABELS[report.recipient];
  }

  protected openSheet() {
    this.#requestId = crypto.randomUUID();
    this.$recipient.set('POLICE');
    this.$detail.set('');
    this.$medical.set(false);
    this.$names.set(false);
    this.$problem.set(null);
    this.$sheetOpen.set(true);
  }

  protected async generate(level: MapContextLevel = 1) {
    const detail = this.$detail().trim();
    if (this.$recipient() === 'OTHER' && !detail) return this.$problem.set('Escribe a qué institución va el reporte.');
    this.$saving.set(true);
    // El contexto del terreno (caminos y agua): si el mapa no lo tiene, el esquema sale sin él.
    const context = (await this.$context()?.(level).catch(() => null)) ?? null;
    const hasContext = !!context && (context.roads.length + context.water.length + context.waterAreas.length + context.places.length > 0);
    this.#api
      .createCaseReport(this.$incidentId(), {
        id: this.#requestId,
        recipient: this.$recipient(),
        recipientDetail: detail || null,
        includeMedical: this.canSeeSensitive && this.$medical(),
        includePersonnelNames: this.$names(),
        ...(hasContext ? { context } : {}),
      } as Parameters<SearchesApi['createCaseReport']>[1])
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (report) => {
          this.$sheetOpen.set(false);
          this.#toast.show(`Reporte v${report.version} en preparación. Aparece «Ver PDF» cuando esté listo.`);
          this.#load(this.$incidentId());
        },
        error: (error) => {
          const { code, details } = readApiError(error);
          // Demasiado contexto: se simplifica más y se reintenta una vez.
          if (code === 'CONTEXT_TOO_LARGE' && level === 1) return void this.generate(2);
          this.$problem.set(code === 'PERMISSION_DENIED' ? 'No tienes permiso para incluir datos médicos.' : searchErrorText(code, details));
        },
      });
  }

  /** Pide la URL firmada al momento (dura 10 min) y abre, comparte o descarga. Si falló al armarse, se vuelve a armar. */
  protected open(report: SearchCaseReport, how: 'view' | 'share' | 'download') {
    // Se abre la ventana antes de pedir la URL: el navegador no bloquea una ventana abierta por el toque.
    const target = how === 'share' ? null : window.open('', '_blank');
    this.$opening.set(report.id);
    this.#api
      .caseReportPdf(this.$incidentId(), report.id)
      .pipe(finalize(() => this.$opening.set(null)))
      .subscribe({
        next: async (pdf) => {
          if (!pdf.url) {
            target?.close();
            this.#toast.show(pdf.status === 'PURGED' ? 'El PDF se borró por el plazo del cuerpo.' : 'El reporte se está armando de nuevo. Aparece «Ver PDF» en un momento.', 'warning');
            this.#load(this.$incidentId());
            return;
          }
          if (how !== 'share') {
            if (target) target.location.href = pdf.url;
            else window.open(pdf.url, '_blank', 'noopener');
            return;
          }
          await this.#share(report, pdf.url);
        },
        error: (error) => {
          target?.close();
          const { code } = readApiError(error);
          this.#toast.show(code === 'PERMISSION_DENIED' ? 'Este reporte trae datos médicos: necesitas permiso para abrirlo.' : 'No pudimos abrir el PDF. Inténtalo de nuevo.', 'error');
        },
      });
  }

  /** Comparte el archivo (no el enlace, que vence en 10 minutos). Si el equipo no puede, se abre para compartir desde el visor. */
  async #share(report: SearchCaseReport, url: string) {
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `reporte-busqueda-v${report.version}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Reporte de búsqueda v${report.version}` });
        return;
      }
    } catch (error) {
      if ((error as DOMException)?.name === 'AbortError') return;
    }
    window.open(url, '_blank', 'noopener');
    this.#toast.show('Este equipo no comparte archivos desde aquí: compártelo desde el visor del PDF.', 'warning');
  }

  #load(incidentId: string) {
    this.#api.caseReports(incidentId).subscribe({ next: (reports) => this.$reports.set(reports), error: () => undefined });
  }
}
