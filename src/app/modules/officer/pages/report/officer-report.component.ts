import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, FormSheetComponent, IconComponent, NoticeComponent, PinPadComponent, ToastService, TopBarComponent, SKELETONS} from 'src/ui';
import { blockerText, IncidentReport, OfficerApi, ReportPdf, ReportPreview } from '../../data-access';
import { ReportPreviewComponent } from '../../ui/report-preview.component';

const PDF_POLL_MS = 3000;

/**
 * Firmar el parte (contrato 11, M8): la vista previa, lo que falta para cerrar (`closeBlockers`) y «Firmar con mi PIN»
 * (el PIN de marcaje). Firmado, la emergencia queda cerrada y el PDF se arma en segundo plano: «PDF en preparación»
 * hasta que está listo, y entonces «Ver PDF» (URL firmada de 10 minutos).
 */
@Component({
  selector: 'app-officer-report',
  imports: [...SKELETONS, ButtonComponent, FormSheetComponent, IconComponent, NoticeComponent, PinPadComponent, ReportPreviewComponent, TopBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    @let preview = $preview();
    @let report = $report();
    <app-top-bar title="Parte" backLabel="Panel" (back)="back()" />

    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div class="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-3.5 pb-8">
        @if (report) {
          <section class="bg-success-muted text-success-muted-foreground rounded-card flex flex-col gap-2 p-4" role="status">
            <p class="text-body-lg flex items-center gap-2 font-bold"><app-icon name="circle-check" [size]="24" />Parte firmado</p>
            <p class="text-body">Versión {{ report.version }} · {{ report.signedBy }} · {{ dateTime(report.signedAt) }}. La emergencia quedó cerrada.</p>
          </section>
          @switch ($pdf()?.status ?? report.status) {
            @case ('READY') {
              <a app-button size="lg" target="_blank" rel="noopener" [href]="$pdf()?.url" (click)="openPdf($event)">
                <app-icon name="file-text" [size]="22" />
                Ver PDF
              </a>
            }
            @case ('FAILED') {
              <app-notice variant="critical">No se pudo generar el PDF. Avisa a la administración del cuerpo; el parte firmado quedó guardado.</app-notice>
            }
            @default {
              <app-notice variant="info" icon="clock">PDF en preparación. Toma menos de un minuto.</app-notice>
            }
          }
        }

        @if (preview) {
          @if (!report) {
            @if ($blockers().length) {
              <section class="bg-warning-muted rounded-card flex flex-col gap-2 p-4" aria-labelledby="blockers-title">
                <h2 id="blockers-title" class="text-body font-bold">Falta para firmar</h2>
                <ul class="text-body flex list-disc flex-col gap-1 pl-5">
                  @for (blocker of $blockers(); track blocker.code) {
                    <li>{{ blocker.text }}</li>
                  }
                </ul>
              </section>
            } @else {
              <app-notice variant="success">Todo listo. Revisa el parte y fírmalo con tu PIN de marcaje.</app-notice>
            }
          }
          <app-report-preview [content]="preview.content" />
        } @else if ($loadError()) {
          <app-notice variant="critical">{{ $loadError() }}</app-notice>
          <button app-button variant="tonal" type="button" class="self-start" (click)="load()">Reintentar</button>
        } @else {
          <app-card-skeleton [lines]="3" />
          <app-card-skeleton [lines]="10" label="Cargando el parte…" />
        }
      </div>
    </div>

    @if (preview && !report) {
      <div class="pb-safe bg-card border-border flex shrink-0 border-t px-4 pt-3 pb-3">
        <button app-button size="lg" class="flex-1" type="button" [disabled]="$blockers().length > 0" (click)="openSign()">
          <app-icon name="pencil" [size]="22" />
          Firmar con mi PIN
        </button>
      </div>
    }

    <app-form-sheet [open]="$signing()" title="Firmar el parte" description="Con tu PIN de marcaje, el mismo del marcador y la tablet." (dismiss)="$signing.set(false)">
      <app-pin-pad action="Firmar" [busy]="$saving()" (entered)="sign($event)" (dismiss)="$signing.set(false)" />
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$signing.set(false)">Cancelar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerReportComponent {
  readonly #api = inject(OfficerApi);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #toast = inject(ToastService);

  readonly incidentId = input.required<string>();

  protected readonly $preview = signal<ReportPreview | null>(null);
  protected readonly $loadError = signal<string | null>(null);
  /** Recién firmado aquí, o firmado antes (viene en la vista previa). */
  readonly #signed = signal<IncidentReport | null>(null);
  protected readonly $report = computed(() => this.#signed() ?? this.$preview()?.report ?? null);
  protected readonly $pdf = signal<ReportPdf | null>(null);
  protected readonly $blockers = computed(() => (this.$preview()?.closeBlockers ?? []).map((blocker) => ({ code: blocker.code, text: blockerText(blocker) })));
  protected readonly $signing = signal(false);
  protected readonly $saving = signal(false);
  protected readonly $error = signal<string | null>(null);
  readonly #signId = crypto.randomUUID();
  private readonly pinPad = viewChild(PinPadComponent);
  #pdfTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      this.incidentId();
      this.load();
    });
    // Firmado: se pregunta por el PDF hasta que esté listo.
    effect(() => {
      const report = this.$report();
      if (report) this.#pollPdf(report.id);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#pdfTimer));
  }

  load() {
    this.$loadError.set(null);
    this.#api.report(this.incidentId()).subscribe({
      next: (preview) => this.$preview.set(preview),
      error: (error) => {
        const { status } = readApiError(error);
        this.$loadError.set(status === 0 ? 'No hay conexión. El parte se abre al recuperarla.' : status === 403 ? 'Tu cuenta no tiene permiso para ver el parte.' : 'No se pudo cargar el parte.');
      },
    });
  }

  back() {
    void this.#router.navigate(['..'], { relativeTo: this.#route });
  }

  openSign() {
    this.$error.set(null);
    this.$signing.set(true);
  }

  sign(pin: string) {
    this.$saving.set(true);
    this.$error.set(null);
    this.#api.sign(this.incidentId(), this.#signId, pin).subscribe({
      next: (report) => {
        this.$saving.set(false);
        this.$signing.set(false);
        this.#signed.set(report);
        this.#toast.show('Parte firmado. La emergencia quedó cerrada.', 'success');
      },
      error: (error) => {
        this.$saving.set(false);
        this.pinPad()?.clear();
        const { code, details, status } = readApiError(error);
        switch (code) {
          case 'INVALID_PIN': {
            const left = Number(details['remainingAttempts']);
            return this.$error.set(Number.isFinite(left) ? `PIN incorrecto. Te quedan ${left} intentos.` : 'PIN incorrecto.');
          }
          case 'PIN_LOCKED':
            return this.$error.set('Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.');
          case 'PIN_NOT_SET':
            return this.$error.set('No tienes PIN de marcaje. Créalo en Mi perfil y vuelve a firmar.');
          case 'REPORT_BLOCKED':
            this.$signing.set(false);
            this.load();
            return this.#toast.show('Todavía falta algo para firmar. Revisa la lista.', 'warning');
          case 'INCIDENT_CLOSED':
            this.$signing.set(false);
            this.load();
            return this.#toast.show('La emergencia ya estaba cerrada.', 'warning');
          default:
            return this.$error.set(status === 0 ? 'No hay conexión. Vuelve a firmar al recuperarla.' : 'No se pudo firmar. Vuelve a intentarlo.');
        }
      },
    });
  }

  /** La URL dura 10 minutos: si ya venció, se pide otra antes de abrir. */
  openPdf(event: MouseEvent) {
    const pdf = this.$pdf();
    const report = this.$report();
    if (pdf?.url && pdf.expiresAt && Date.parse(pdf.expiresAt) - Date.now() > 30_000) return;
    event.preventDefault();
    if (!report) return;
    this.#api.pdf(report.id).subscribe({
      next: (fresh) => {
        this.$pdf.set(fresh);
        if (fresh.url) window.open(fresh.url, '_blank', 'noopener');
      },
      error: () => this.#toast.show('No se pudo abrir el PDF. Vuelve a intentarlo.', 'error'),
    });
  }

  #pollPdf(reportId: string) {
    clearTimeout(this.#pdfTimer);
    this.#api.pdf(reportId).subscribe({
      next: (pdf) => {
        this.$pdf.set(pdf);
        if (pdf.status === 'GENERATING') this.#pdfTimer = setTimeout(() => this.#pollPdf(reportId), PDF_POLL_MS);
      },
      error: () => (this.#pdfTimer = setTimeout(() => this.#pollPdf(reportId), PDF_POLL_MS * 2)),
    });
  }

  protected dateTime(iso: string): string {
    const date = new Date(iso);
    return `${date.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  }
}
