import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ConfirmService, CrestComponent, IconComponent, NoticeComponent, QrCodeComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { AttendanceApi, VehicleQr } from '../data-access';

/**
 * El QR impreso dentro del carro (contrato 15): el voluntario lo escanea con «Escanear» y queda en la tripulación o en la
 * asistencia de la emergencia. Imprimir saca una hoja con dos copias (la identidad del cuerpo arriba y «Generado con
 * GERAB» al pie); regenerar invalida los impresos anteriores. Lo ve y lo maneja quien administra la flota.
 */
@Component({
  selector: 'app-vehicle-qr-card',
  imports: [ButtonComponent, CrestComponent, IconComponent, NoticeComponent, QrCodeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <h3><app-section-label>QR del carro</app-section-label></h3>
    @if ($qr(); as qr) {
      <div class="flex items-center gap-4">
        <app-qr-code [value]="qr.value" [label]="'QR del carro ' + $vehicleCode()" size="132" />
        <div class="flex min-w-0 flex-col gap-2">
          <p class="text-caption text-muted-foreground">
            Pégalo dentro del carro. El voluntario lo escanea y queda en la tripulación o en la asistencia de la emergencia.
            Versión {{ qr.version }}{{ qr.rotatedAt ? ' · regenerado el ' + day(qr.rotatedAt) : '' }}.
          </p>
          <div class="flex flex-wrap gap-2">
            <button app-button variant="tonal" type="button" (click)="print()">
              <app-icon name="printer" [size]="20" />
              Imprimir
            </button>
            <button app-button variant="text" type="button" [loading]="$regenerating()" (click)="regenerate()">Regenerar</button>
          </div>
        </div>
      </div>
    } @else if ($error(); as error) {
      <app-notice variant="info">{{ error }}</app-notice>
    } @else {
      <p class="text-caption text-muted-foreground">Cargando el QR…</p>
    }

    <!-- Hoja para imprimir: dos copias. No se ve en pantalla; print() la copia a un iframe. -->
    @if ($qr(); as qr) {
      <div #sheet class="hidden">
        <div class="bg-qr-paper text-qr-ink flex min-h-screen flex-col items-center justify-around gap-8 p-8">
          @for (copy of [1, 2]; track copy) {
            <div class="border-qr-ink flex w-full max-w-md flex-col items-center gap-4 rounded-tile border-2 border-dashed p-6 text-center">
              <div class="flex items-center gap-3">
                <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="48" />
                <span class="font-display text-card-title font-bold uppercase">{{ $tenantName() }}</span>
              </div>
              <app-qr-code [value]="qr.value" [label]="'QR del carro ' + $vehicleCode()" size="260" />
              <span class="font-mono text-alarm-title font-bold">{{ $vehicleCode() }}</span>
              <span class="text-body">Escanea con «Escanear» en la app para marcar que vas en el carro.</span>
              <span class="text-caption">Generado con GERAB</span>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class VehicleQrCardComponent {
  readonly #api = inject(AttendanceApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #whoami = inject(WhoamiService);

  readonly $vehicleId = input.required<string>({ alias: 'vehicleId' });
  readonly $vehicleCode = input.required<string>({ alias: 'vehicleCode' });

  protected readonly $qr = signal<VehicleQr | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $regenerating = signal(false);
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  constructor() {
    effect(() => {
      const id = this.$vehicleId();
      untracked(() => {
        this.$qr.set(null);
        this.$error.set(null);
        this.#api.vehicleQr(id).subscribe({ next: (qr) => this.$qr.set(qr), error: (error) => this.$error.set(errorText(error)) });
      });
    });
  }

  protected async regenerate() {
    const ok = await this.#confirm.ask({
      title: 'Regenerar el QR',
      message: `Los QR impresos del ${this.$vehicleCode()} dejan de servir. Tendrás que imprimir y pegar el nuevo.`,
      confirmText: 'Regenerar',
      destructive: true,
    });
    if (!ok) return;
    this.$regenerating.set(true);
    this.#api.regenerateVehicleQr(this.$vehicleId()).subscribe({
      next: (qr) => {
        this.$regenerating.set(false);
        this.$qr.set(qr);
        this.#toast.show(`QR del ${this.$vehicleCode()} regenerado. Imprime el nuevo.`, 'success');
      },
      error: (error) => {
        this.$regenerating.set(false);
        this.#toast.show(errorText(error), 'error');
      },
    });
  }

  /** Copia la hoja (con los estilos de la app) a un iframe y la imprime: sin el marco de la app ni su scroll. */
  protected print() {
    const sheet = this.sheet()?.nativeElement.firstElementChild;
    if (!sheet) return;
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title>QR del carro</title></head><body style="margin:0"></body></html>');
    doc.close();
    for (const style of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) doc.head.appendChild(style.cloneNode(true));
    doc.body.appendChild(sheet.cloneNode(true));
    const images = Array.from(doc.images).map((image) => (image.complete ? Promise.resolve() : new Promise((done) => (image.onload = image.onerror = done))));
    void Promise.all(images).then(() => {
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
      setTimeout(() => frame.remove(), 1000);
    });
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}

function errorText(error: unknown): string {
  const { status } = readApiError(error);
  if (status === 403) return 'Solo quien administra la flota de este carro puede ver e imprimir su QR.';
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo.';
  return 'No se pudo cargar el QR del carro.';
}
