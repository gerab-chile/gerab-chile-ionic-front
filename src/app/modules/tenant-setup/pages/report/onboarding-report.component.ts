import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { printSheet } from 'src/app/shared/service-record/print-sheet';
import {
  ButtonComponent,
  HeadingComponent,
  IconComponent,
  NoticeComponent,
  PrintFieldComponent,
  PrintSectionComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  SkeletonComponent,
  TplPrintDocumentComponent,
  TplSetupWizardComponent,
} from 'src/ui';
import { OnboardingReport, OnboardingService, READINESS_TEXT, SETUP_STEP_LABELS, SetupProgressService } from '../../data-access';
import { companyShort } from '../test-alarm-step/share';

/**
 * Informe de la puesta en marcha (T-157, contrato 67) para el directorio: cuándo empezó y terminó, quién hizo cada
 * paso, lo configurado, la alarma de prueba por compañía y lo que quedó pendiente. Manda la identidad del cuerpo;
 * GERAB solo al pie («Generado con GERAB»).
 */
@Component({
  selector: 'app-onboarding-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TplSetupWizardComponent,
    HeadingComponent,
    IconComponent,
    NoticeComponent,
    ButtonComponent,
    SkeletonComponent,
    TplPrintDocumentComponent,
    PrintFieldComponent,
    PrintSectionComponent,
    PrintTableComponent,
    PrintThComponent,
    PrintTrComponent,
    PrintTdComponent,
  ],
  template: `
    <app-tpl-setup-wizard title="Puesta en marcha" [subtitle]="$subtitle()" [steps]="$steps()">
      <div class="flex flex-col gap-1.5 md:flex-row md:items-end md:gap-4">
        <div class="flex grow flex-col gap-1.5">
          <h2 app-heading level="alarm-title">Informe de la puesta en marcha</h2>
          <p class="text-body-lg text-muted-foreground max-w-2xl">Para el directorio: lo configurado, la alarma de prueba y lo que quedó pendiente.</p>
        </div>
        <button app-button type="button" size="lg" [disabled]="!report.hasValue()" (click)="print()">
          <app-icon name="printer" [size]="20" />
          Imprimir
        </button>
      </div>

      @if (report.error()) {
        <app-notice variant="critical">No pudimos armar el informe. Inténtalo de nuevo.</app-notice>
      } @else if (report.value(); as r) {
        <div #sheet class="rounded-card border-border bg-qr-paper max-w-4xl overflow-hidden border p-6 md:p-10">
          <app-tpl-print-document
            [tenantName]="r.tenant.name"
            [crestUrl]="r.tenant.crestUrl"
            docType="Informe"
            [code]="day(r.generatedAt)"
            title="Puesta en marcha de GERAB"
            [subtitle]="r.completedAt ? 'El cuerpo quedó operando el ' + day(r.completedAt) : 'Todavía en curso'">
            <div printMeta class="grid grid-cols-3 gap-2">
              <app-print-field label="Empezó" mono>{{ r.startedAt ? dateTime(r.startedAt) : '—' }}</app-print-field>
              <app-print-field label="Terminó" mono>{{ r.completedAt ? dateTime(r.completedAt) : '—' }}</app-print-field>
              <app-print-field label="Duración">{{ duration(r) }}</app-print-field>
            </div>

            <app-print-section label="Pasos">
              <table app-print-table>
                <thead>
                  <tr><th app-print-th>Paso</th><th app-print-th>Listo</th><th app-print-th>Lo hizo</th><th app-print-th>Responsable</th></tr>
                </thead>
                <tbody>
                  @for (step of r.steps; track step.step) {
                    <tr app-print-tr>
                      <td app-print-td>{{ stepLabel(step.step) }}</td>
                      <td app-print-td class="font-mono">{{ step.completedAt ? dateTime(step.completedAt) : 'Pendiente' }}</td>
                      <td app-print-td>{{ step.completedBy ?? '—' }}</td>
                      <td app-print-td>{{ step.assignee ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </app-print-section>

            <app-print-section label="Lo configurado">
              <div class="grid grid-cols-3 gap-2">
                <app-print-field label="Compañías" mono>{{ r.configured.companies }}</app-print-field>
                <app-print-field label="Cuarteles" mono>{{ r.configured.stations }}</app-print-field>
                <app-print-field label="Carros" mono>{{ r.configured.vehicles }}</app-print-field>
                <app-print-field label="Voluntarios" mono>{{ r.configured.firefighters }}</app-print-field>
                <app-print-field label="Cuentas activas" mono>{{ r.configured.accounts }}</app-print-field>
                <app-print-field label="Cargos con titular" mono>{{ r.configured.positionsFilled }}</app-print-field>
                <app-print-field label="Plantilla de claves">{{ r.configured.codeTemplate }}</app-print-field>
                <app-print-field label="Claves y tipos" mono>{{ r.configured.radioCodes }} · {{ r.configured.incidentTypes }}</app-print-field>
                <app-print-field label="Equipos vinculados">{{ kiosksText(r) }}</app-print-field>
              </div>
            </app-print-section>

            <app-print-section label="Alarma de prueba">
              @if (r.testAlarm; as alarm) {
                <p class="text-body mb-2">
                  Enviada el {{ dateTime(alarm.sentAt) }}. Recibieron {{ alarm.totals.received }} de {{ alarm.totals.recipients }} y respondieron {{ alarm.totals.responded }}{{
                    alarm.totals.medianResponseSeconds !== null ? '; la mitad, en menos de ' + seconds(alarm.totals.medianResponseSeconds) : ''
                  }}.
                </p>
                <table app-print-table>
                  <thead>
                    <tr>
                      <th app-print-th>Compañía</th>
                      <th app-print-th>Recibieron</th>
                      <th app-print-th>Respondieron</th>
                      <th app-print-th>Sin la app</th>
                      <th app-print-th>Solo web</th>
                      <th app-print-th>Sin cuenta</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (company of alarm.byCompany; track company.companyId) {
                      <tr app-print-tr>
                        <td app-print-td>{{ companyName(company.companyNumber) }}</td>
                        <td app-print-td class="font-mono">{{ company.received }} de {{ company.recipients }}</td>
                        <td app-print-td class="font-mono">{{ company.responded }}</td>
                        <td app-print-td class="font-mono">{{ company.withoutApp }}</td>
                        <td app-print-td class="font-mono">{{ company.webOnly }}</td>
                        <td app-print-td class="font-mono">{{ company.withoutAccount }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              } @else {
                <p class="text-body">Todavía no se envía la alarma de prueba.</p>
              }
            </app-print-section>

            <app-print-section label="Pendiente">
              @if (r.pending.length) {
                <ul class="text-body flex list-disc flex-col gap-1 pl-5">
                  @for (item of r.pending; track item.code) {
                    <li>
                      {{ item.severity === 'BLOCKING' ? 'Impide operar: ' : '' }}{{ readiness(item.code, item.count) }}
                      @if (item.targets.length && item.code !== 'NO_TEST_ALARM') {
                        ({{ targets(item) }})
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-body">Nada pendiente.</p>
              }
            </app-print-section>
          </app-tpl-print-document>
        </div>
      } @else {
        <app-skeleton class="h-96 max-w-4xl" />
      }

      <ng-container tplFooter>
        <a app-button variant="outline" routerLink="/tenant-setup/test-alarm">Volver a la prueba</a>
      </ng-container>
    </app-tpl-setup-wizard>
  `,
})
export class OnboardingReportComponent {
  readonly #progress = inject(SetupProgressService);
  readonly #onboarding = inject(OnboardingService);
  readonly report = rxResource({ stream: () => this.#onboarding.report() });
  readonly $steps = computed(() => this.#progress.steps('test-alarm'));
  readonly $subtitle = this.#progress.$subtitle;
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  stepLabel = (step: keyof typeof SETUP_STEP_LABELS) => SETUP_STEP_LABELS[step];
  companyName = companyShort;
  readiness = (code: keyof typeof READINESS_TEXT, count: number) => READINESS_TEXT[code]?.(count) ?? '';

  targets(item: OnboardingReport['pending'][number]): string {
    const shown = item.targets.slice(0, 6).map((t) => t.label);
    return shown.join(', ') + (item.count > shown.length ? ` y ${item.count - shown.length} más` : '');
  }

  kiosksText(r: OnboardingReport): string {
    const { stations, vehicles, command } = r.configured.kiosks;
    return [`${stations} ${stations === 1 ? 'marcador' : 'marcadores'}`, `${vehicles} ${vehicles === 1 ? 'tablet de carro' : 'tablets de carro'}`, command ? `${command} de mando` : '']
      .filter(Boolean)
      .join(' · ');
  }

  day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  dateTime(iso: string): string {
    return new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  duration(r: OnboardingReport): string {
    if (!r.startedAt || !r.completedAt) return '—';
    const minutes = Math.round((new Date(r.completedAt).getTime() - new Date(r.startedAt).getTime()) / 60_000);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `${hours} h ${minutes % 60} min`;
    return `${Math.round(hours / 24)} días`;
  }

  seconds(total: number): string {
    if (total < 60) return `${Math.round(total)} s`;
    return `${Math.floor(total / 60)} min ${Math.round(total % 60)} s`;
  }

  print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, 'Informe de la puesta en marcha', { footer: true });
  }
}
