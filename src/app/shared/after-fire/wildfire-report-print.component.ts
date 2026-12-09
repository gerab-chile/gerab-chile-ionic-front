import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  PrintFieldComponent,
  PrintSectionComponent,
  PrintSignaturesComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  TplPrintDocumentComponent,
} from 'src/ui';
import { clock, COST_KIND_LABELS, Damage, incidentLabel, MANUAL_COST_LABELS, MATERIAL_REASON_LABELS, minutesText, money, numberText, REPORT_STATUS_LABELS, WildfireReport } from './after-fire';
import { PerimeterSketchComponent } from './perimeter-sketch.component';

/**
 * El informe del incendio en papel (contrato 56) o, con `reimbursement`, la «Solicitud de reembolso» para la
 * municipalidad o el gobierno regional: solo el resumen, los costos y los gastos con su comprobante. Manda la identidad
 * del cuerpo; GERAB al pie.
 */
@Component({
  selector: 'app-wildfire-report-print',
  imports: [PerimeterSketchComponent, PrintFieldComponent, PrintSectionComponent, PrintSignaturesComponent, PrintTableComponent, PrintTdComponent, PrintThComponent, PrintTrComponent, TplPrintDocumentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = report();
    @let s = r.summary;
    <app-tpl-print-document
      [tenantName]="tenantName()"
      [crestUrl]="crestUrl()"
      [docType]="reimbursement() ? 'Solicitud de reembolso' : 'Informe de incendio forestal'"
      [code]="code()"
      [title]="(s.typeCode ? s.typeCode + ' · ' : '') + (s.typeName ?? 'Incendio forestal')"
      [subtitle]="subtitle()">
      <div printMeta class="grid grid-cols-4 gap-2">
        <app-print-field label="Dirección">{{ s.address ?? '—' }}{{ s.communeName ? ', ' + s.communeName : '' }}</app-print-field>
        <app-print-field label="Alarma" mono>{{ when(s.alarmAt) }}</app-print-field>
        <app-print-field label="6-7 controlado" mono>{{ when(s.controlledAt) }}</app-print-field>
        <app-print-field label="Cierre operativo" mono>{{ when(s.operationallyClosedAt) }}</app-print-field>
        <app-print-field label="Duración">{{ minutes(s.durationMinutes) }}</app-print-field>
        <app-print-field label="Superficie">{{ number(s.hectares, 'ha') }}</app-print-field>
        <app-print-field label="Daños">{{ damagesText() }}</app-print-field>
        <app-print-field label="Estado">{{ statusLabels[r.status] }}</app-print-field>
      </div>

      @if (!reimbursement()) {
        @if (r.perimeter.final; as final) {
          <app-print-section label="Perímetro final">
            <app-perimeter-sketch class="mx-auto max-w-lg" [geometry]="final.geometry" [damages]="damages()" />
            @if (r.perimeter.versions.length > 1) {
              <ul class="text-caption mt-2">
                @for (version of r.perimeter.versions; track version.version) {
                  <li>{{ version.text }}</li>
                }
              </ul>
            }
          </app-print-section>
        }

        <app-print-section label="Carros">
          <table app-print-table>
            <thead>
              <tr app-print-tr>
                <th app-print-th>Carro</th><th app-print-th>Salida</th><th app-print-th>6-3</th><th app-print-th>6-9</th><th app-print-th>6-10</th>
                <th app-print-th>Horas</th><th app-print-th>Km</th><th app-print-th>Bomba</th><th app-print-th>Agua (l)</th><th app-print-th>Combustible (l)</th>
              </tr>
            </thead>
            <tbody>
              @for (v of r.vehicles; track v.vehicleId) {
                <tr app-print-tr>
                  <td app-print-td>{{ v.code }}</td><td app-print-td>{{ when(v.departedAt) }}</td><td app-print-td>{{ when(v.onSceneAt) }}</td>
                  <td app-print-td>{{ when(v.leftSceneAt) }}</td><td app-print-td>{{ when(v.inStationAt) }}</td><td app-print-td>{{ minutes(v.minutes) }}</td>
                  <td app-print-td>{{ number(v.km) }}</td><td app-print-td>{{ minutes(v.pumpMinutes) }}</td><td app-print-td>{{ number(v.waterUsedLiters) }}</td><td app-print-td>{{ number(v.fuelLiters) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </app-print-section>

        <app-print-section label="Personas">
          <table app-print-table>
            <thead><tr app-print-tr><th app-print-th>Quién</th><th app-print-th>Personas</th><th app-print-th>En terreno</th><th app-print-th>Logística</th></tr></thead>
            <tbody>
              @for (c of r.people.companies; track c.name) {
                <tr app-print-tr><td app-print-td>{{ c.name }}</td><td app-print-td>{{ c.people }}</td><td app-print-td>{{ minutes(c.fieldMinutes) }}</td><td app-print-td>{{ minutes(c.logisticsMinutes) }}</td></tr>
              }
              @for (u of r.people.externalUnits; track u.callSign) {
                <tr app-print-tr><td app-print-td>{{ u.callSign }} · {{ u.agencyName }}</td><td app-print-td>{{ u.people }}</td><td app-print-td>{{ minutes(u.minutes) }}</td><td app-print-td>—</td></tr>
              }
              @for (a of r.people.airAssets; track a.callSign) {
                <tr app-print-tr><td app-print-td>{{ a.callSign }} · {{ a.agencyName ?? a.kind }}</td><td app-print-td>—</td><td app-print-td>{{ minutes(a.minutes) }}</td><td app-print-td>—</td></tr>
              }
            </tbody>
          </table>
          <p class="text-caption mt-2">
            Agua de cisternas: {{ number(r.water.tankerLiters, 'l') }} · de los carros: {{ number(r.water.vehicleLiters, 'l') }} · raciones: {{ r.supply.portions }} ·
            donaciones recibidas: {{ r.supply.donationsIn }} · salud: {{ r.health.withSymptoms }} con síntomas, {{ r.health.injuries }} {{ r.health.injuries === 1 ? 'lesión' : 'lesiones' }}
          </p>
        </app-print-section>

        @if (r.material.length) {
          <app-print-section label="Material">
            <table app-print-table>
              <thead><tr app-print-tr><th app-print-th>Pieza</th><th app-print-th>Motivo</th><th app-print-th>Cantidad</th><th app-print-th>Costo unitario</th><th app-print-th>Total</th></tr></thead>
              <tbody>
                @for (m of r.material; track m.itemId + m.reason) {
                  <tr app-print-tr><td app-print-td>{{ m.name }}</td><td app-print-td>{{ reasons[m.reason] ?? m.reason }}</td><td app-print-td>{{ m.quantity }}</td><td app-print-td>{{ money(m.unitCost) }}</td><td app-print-td>{{ money(m.total) }}</td></tr>
                }
              </tbody>
            </table>
          </app-print-section>
        }
      }

      <app-print-section label="Costos">
        <table app-print-table>
          <thead><tr app-print-tr><th app-print-th>Concepto</th><th app-print-th>Cantidad</th><th app-print-th>Tarifa</th><th app-print-th>Monto</th></tr></thead>
          <tbody>
            @for (c of r.costs.computed; track $index) {
              <tr app-print-tr><td app-print-td>{{ costKinds[c.kind] }} · {{ c.label }}</td><td app-print-td>{{ number(c.quantity, c.unit) }}</td><td app-print-td>{{ money(c.rate) }}</td><td app-print-td>{{ money(c.amount) }}</td></tr>
            }
            @for (m of r.costs.manual; track m.id) {
              <tr app-print-tr><td app-print-td>{{ manualKinds[m.kind] }} · {{ m.description }}</td><td app-print-td>—</td><td app-print-td>—</td><td app-print-td>{{ money(m.amount) }}</td></tr>
            }
          </tbody>
        </table>
        @if (r.costs.expenses.length) {
          <p class="text-body mt-3 font-bold">Gastos de tesorería</p>
          <table app-print-table>
            <thead><tr app-print-tr><th app-print-th>Fecha</th><th app-print-th>Detalle</th><th app-print-th>Categoría</th><th app-print-th>Comprobante</th><th app-print-th>Monto</th></tr></thead>
            <tbody>
              @for (e of r.costs.expenses; track e.movementId) {
                <tr app-print-tr><td app-print-td>{{ e.occurredOn }}</td><td app-print-td>{{ e.description }}</td><td app-print-td>{{ e.categoryName }}</td><td app-print-td>{{ e.hasReceipt ? 'Sí' : 'Falta' }}</td><td app-print-td>{{ money(e.amount) }}</td></tr>
              }
            </tbody>
          </table>
        }
        <div class="mt-3 grid grid-cols-4 gap-2">
          <app-print-field label="Gastos reales">{{ money(r.costs.totals.expenses) }}</app-print-field>
          <app-print-field label="Valorización">{{ money(r.costs.totals.valuation) }}</app-print-field>
          <app-print-field label="Material">{{ money(r.costs.totals.material) }}</app-print-field>
          <app-print-field label="Total">{{ money(r.costs.totals.total) }}</app-print-field>
        </div>
        @if (r.missing.length) {
          <p class="text-caption mt-2">Sin dato (no suma): {{ missingText() }}</p>
        }
      </app-print-section>

      @if (r.notes) {
        <app-print-section label="Notas"><p class="text-body whitespace-pre-line">{{ r.notes }}</p></app-print-section>
      }
      <app-print-signatures [signers]="signers()" />
    </app-tpl-print-document>
  `,
})
export class WildfireReportPrintComponent {
  readonly report = input.required<WildfireReport>();
  readonly damages = input<readonly Damage[]>([]);
  readonly tenantName = input('');
  readonly crestUrl = input<string | null>(null);
  readonly reimbursement = input(false);

  protected readonly money = money;
  protected readonly minutes = minutesText;
  protected readonly number = numberText;
  protected readonly when = clock;
  protected readonly costKinds = COST_KIND_LABELS;
  protected readonly manualKinds = MANUAL_COST_LABELS;
  protected readonly reasons = MATERIAL_REASON_LABELS;
  protected readonly statusLabels = REPORT_STATUS_LABELS;
  protected readonly code = computed(() => incidentLabel(this.report().summary.number, this.report().isDrill));
  protected readonly subtitle = computed(() => {
    const r = this.report();
    const state = r.status === 'CLOSED' ? `Cerrado ${clock(r.closedAt)}${r.closedBy ? ' por ' + r.closedBy : ''}` : 'Borrador: los números pueden cambiar';
    return `${r.isDrill ? 'SIMULACRO · ' : ''}${state}`;
  });
  protected readonly damagesText = computed(() => {
    const d = this.report().damages;
    return `${d.protected} protegidas · ${d.affected} con daño · ${d.destroyed} destruidas`;
  });
  protected readonly signers = computed(() => [
    { name: this.report().closedBy ?? '', role: 'Oficial a cargo' },
    { name: '', role: this.reimbursement() ? 'Tesorero' : 'Comandante' },
  ]);
  protected readonly missingText = computed(() => this.report().missing.map((m) => m.text).join(' · '));
}
