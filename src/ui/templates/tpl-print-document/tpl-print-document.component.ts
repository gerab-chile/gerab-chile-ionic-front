import { booleanAttribute, ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

/**
 * Documento impreso del cuerpo (actas, citaciones, asistencia): siempre tinta sobre papel blanco, en claro y en noche.
 * Manda la identidad del cuerpo (manual de marca): insignia y nombre arriba; GERAB solo al pie, chico y en gris. El pie
 * con la fecha y «Página X de Y» lo pone `printSheet` en los márgenes de cada hoja.
 *
 * <app-tpl-print-document tenantName="…" crestUrl="…" docType="Acta" code="N° 12 · 2026" title="…" subtitle="…">
 *   <div printMeta> <app-print-field label="Fecha">…</app-print-field> … </div>
 *   <app-print-section label="Tabla">…</app-print-section>
 * </app-tpl-print-document>
 */
@Component({
  selector: 'app-tpl-print-document',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-qr-paper text-qr-ink font-sans text-body block space-y-6' },
  template: `
    <header class="border-qr-accent flex items-center gap-4 border-b-4 pb-3">
      @if ($crestUrl() && !$crestFailed()) {
        <img [src]="$crestUrl()" [alt]="'Insignia de ' + $tenantName()" class="size-16 shrink-0 object-contain" (error)="$crestFailed.set(true)" />
      }
      <div class="flex min-w-0 grow flex-col">
        <span class="font-display text-card-title font-bold uppercase">{{ $tenantName() }}</span>
        @if ($unit()) {
          <span class="text-print-muted text-caption">{{ $unit() }}</span>
        }
      </div>
      <div class="flex shrink-0 flex-col items-end text-right">
        <span class="text-qr-accent text-label uppercase">{{ $docType() }}</span>
        @if ($code()) {
          <span class="text-body-lg" [class.font-mono]="$codeMono()">{{ $code() }}</span>
        }
      </div>
    </header>

    <div class="flex flex-col gap-1">
      <h1 class="font-display text-screen-title font-bold">{{ $title() }}</h1>
      @if ($subtitle()) {
        <p class="text-print-muted text-body">{{ $subtitle() }}</p>
      }
    </div>

    <ng-content select="[printMeta]" />
    <ng-content />
  `,
})
export class TplPrintDocumentComponent {
  readonly $tenantName = input<string>('', { alias: 'tenantName' });
  readonly $crestUrl = input<string | null>(null, { alias: 'crestUrl' });
  /** La compañía o el libro, bajo el nombre del cuerpo. */
  readonly $unit = input<string | null>(null, { alias: 'unit' });
  /** «Acta», «Citación», «Asistencia». */
  readonly $docType = input.required<string>({ alias: 'docType' });
  /** «N° 12 · 2026». */
  readonly $code = input<string | null>(null, { alias: 'code' });
  /** Números y fechas en IBM Plex Mono; un texto («Sesión de compañía»), no. */
  readonly $codeMono = input(true, { alias: 'codeMono', transform: booleanAttribute });
  readonly $title = input.required<string>({ alias: 'title' });
  readonly $subtitle = input<string | null>(null, { alias: 'subtitle' });

  /** Sin insignia (o si la URL firmada venció), el encabezado va solo con el nombre. */
  protected readonly $crestFailed = signal(false);
}

/** Los datos del documento en recuadros: `<div printMeta class="…">` con varios `app-print-field`. */
@Component({
  selector: 'app-print-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-print-band flex flex-col gap-0.5 rounded-md px-3 py-2 break-inside-avoid' },
  template: `
    <span class="text-print-muted text-label uppercase">{{ $label() }}</span>
    <span class="text-body" [class.font-mono]="$mono()"><ng-content /></span>
  `,
})
export class PrintFieldComponent {
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $mono = input(false, { alias: 'mono', transform: booleanAttribute });
}

/** Una sección con su título en mayúsculas y una línea fina. */
@Component({
  selector: 'app-print-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <h2 class="border-print-rule text-label flex items-baseline gap-2 border-b pb-1 uppercase">
      @if ($number()) {
        <span class="text-qr-accent font-mono">{{ $number() }}</span>
      }
      {{ $label() }}
    </h2>
    <ng-content />
  `,
})
export class PrintSectionComponent {
  readonly $label = input.required<string>({ alias: 'label' });
  /** Numeración de los puntos de la tabla («1», «2»…). */
  readonly $number = input<string | number | null>(null, { alias: 'number' });
}

/** Las firmas al final: una línea por persona, con su nombre y cargo debajo. No se corta entre páginas. */
@Component({
  selector: 'app-print-signatures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mt-14 grid grid-cols-2 gap-16 break-inside-avoid' },
  template: `
    @for (signer of $signers(); track $index) {
      <div class="border-qr-ink flex flex-col items-center border-t pt-1.5 text-center">
        <span class="text-body font-bold">{{ signer.name }}</span>
        <span class="text-print-muted text-caption">{{ signer.role }}</span>
      </div>
    }
  `,
})
export class PrintSignaturesComponent {
  readonly $signers = input.required<readonly { name: string; role: string }[]>({ alias: 'signers' });
}

/** Tabla de papel: `<table app-print-table><thead><tr><th app-print-th>…` con filas `tr[app-print-tr]` en franjas. */
@Component({
  selector: 'table[app-print-table]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'text-caption w-full border-collapse text-left' },
  template: `<ng-content />`,
})
export class PrintTableComponent {}

@Component({
  selector: 'th[app-print-th]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-qr-ink text-label border-b-2 px-2 py-1.5 align-bottom uppercase', scope: 'col' },
  template: `<ng-content />`,
})
export class PrintThComponent {}

@Component({
  selector: 'tr[app-print-tr]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'border-print-rule even:bg-print-band border-b break-inside-avoid' },
  template: `<ng-content />`,
})
export class PrintTrComponent {}

@Component({
  selector: 'td[app-print-td]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'px-2 py-1.5 align-top' },
  template: `<ng-content />`,
})
export class PrintTdComponent {}
