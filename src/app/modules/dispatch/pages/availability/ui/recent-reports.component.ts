import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectionLabelComponent } from 'src/ui';
import { AvailabilityReport, clock } from 'src/app/modules/kiosk/data-access';

const BORDER: Record<AvailabilityReport['state'], string> = {
  AT_STATION: 'border-success',
  ON_DUTY_AWAY: 'border-info',
  OFF_DUTY: 'border-warning',
  NO_REPORT: 'border-inactive',
};
const STATE: Record<AvailabilityReport['state'], string> = { AT_STATION: '0-9', ON_DUTY_AWAY: '0-9', OFF_DUTY: '0-8', NO_REPORT: 'sin reporte' };
const SOURCE: Record<AvailabilityReport['source'], string> = {
  KIOSK: 'Marcador del cuartel',
  APP: 'Desde la app',
  RADIO: 'Por radio',
  PHONE: 'Por teléfono',
  WHATSAPP: 'Mensaje al WhatsApp del cuerpo',
};

/** «Últimos reportes» de la pantalla de disponibilidad (lienzo-central/08). */
@Component({
  selector: 'app-recent-reports',
  imports: [SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-2 border p-4' },
  template: `
    <app-section-label id="reports-title">Últimos reportes</app-section-label>
    <ol class="flex flex-col gap-2" aria-labelledby="reports-title">
      @for (report of $reports(); track report.id) {
        <li class="bg-background rounded-field flex gap-3 border-l-4 px-3 py-2" [class]="border[report.state]">
          <span class="text-body text-muted-foreground font-mono">{{ time(report.at) }}</span>
          <span class="flex flex-col">
            <span class="text-body">{{ line(report) }}</span>
            <span class="text-caption text-muted-foreground">{{ origin(report) }}</span>
          </span>
        </li>
      } @empty {
        <li class="text-body text-muted-foreground">Aún no hay reportes desde el cambio de guardia.</li>
      }
    </ol>
  `,
})
export class RecentReportsComponent {
  readonly $reports = input.required<readonly AvailabilityReport[]>({ alias: 'reports' });

  protected readonly time = clock;
  protected readonly border = BORDER;
  protected readonly source = SOURCE;

  /** «Vol. Rojas · entró al cuartel · 0-9 · 1ª Cía», «… · salió del cuartel · 0-9 fuera» o «Vol. Silva · 0-8 · 3ª Cía». */
  protected line(report: AvailabilityReport): string {
    const company = `${report.companyNumber}ª Cía`;
    if (report.kind === 'CHECK_IN') return `${report.name} · entró al cuartel · 0-9 · ${company}`;
    if (report.kind === 'CHECK_OUT') return `${report.name} · salió del cuartel · ${report.state === 'ON_DUTY_AWAY' ? '0-9 fuera' : STATE[report.state]} · ${company}`;
    return `${report.name} · ${STATE[report.state]} · ${company}`;
  }

  /**
   * Entradas y salidas según `method`: «Marcador · Cuartel 1ª-2ª» (PIN), «Marcador · desde el celular · Cuartel 1ª-2ª»
   * (código), «Corregida por M. Rojas · Cuartel 1ª-2ª», «Marcó en otro cuartel · Cuartel 3ª». Las salidas del cambio de
   * guardia (SHIFT_CHANGE) no llegan a esta lista. Reportes: «Por radio, registrado por M. Rojas».
   */
  protected origin(report: AvailabilityReport): string {
    if (report.kind !== 'AVAILABILITY') {
      const station = report.stationName ? ` · ${report.stationName}` : '';
      // Contrato 63: el backend manda `ALERT`, aunque el OpenAPI todavía lo tipa como `CheckOutMethod`.
      switch (report.method as string | null) {
        case 'CODE':
          return `Marcador · desde el celular${station}`;
        case 'ALERT':
          return `Informado por la alerta («Llegué al cuartel»)${station}`;
        case 'MANUAL':
          return `${report.registeredBy ? `Corregida por ${report.registeredBy}` : 'Corregida por la central'}${station}`;
        case 'STATION_CHANGE':
          return `Marcó en otro cuartel${station}`;
        default:
          return `Marcador${station}`;
      }
    }
    return report.registeredBy ? `${SOURCE[report.source]}, registrado por ${report.registeredBy}` : SOURCE[report.source];
  }
}
