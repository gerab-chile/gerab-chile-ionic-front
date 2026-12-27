import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { clockSeconds, IncidentReplay, longDate, MILESTONE_SHORT, ReplayEntry, ReplayExport, replayTitle, toMs } from 'src/app/shared/incident-replay';
import { PrintFieldComponent, PrintSectionComponent, PrintTableComponent, PrintTdComponent, PrintThComponent, PrintTrComponent, TplPrintDocumentComponent } from 'src/ui';

/**
 * El registro de la emergencia para la fiscalía (T-155 · contrato 71): la identidad del cuerpo arriba, los hitos, la
 * bitácora completa con su hora y los comentarios de la revisión. El número y la huella (SHA-256) los entrega el backend
 * al registrar la exportación y van en cada hoja.
 */
@Component({
  selector: 'app-replay-print',
  imports: [PrintFieldComponent, PrintSectionComponent, PrintTableComponent, PrintTdComponent, PrintThComponent, PrintTrComponent, TplPrintDocumentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let replay = $replay();
    @let record = $export();
    <app-tpl-print-document
      [tenantName]="$tenantName()"
      [crestUrl]="$crestUrl()"
      docType="Registro de la emergencia"
      [code]="record?.number ?? null"
      [title]="title()"
      [subtitle]="replay.isDrill ? 'Simulacro: no es una emergencia real.' : null">
      <div printMeta class="grid grid-cols-3 gap-2">
        <app-print-field label="Emergencia" mono>N° {{ replay.number }} · {{ replay.year }}</app-print-field>
        <app-print-field label="Desde" mono>{{ stamp(replay.range.from) }}</app-print-field>
        <app-print-field label="Hasta" mono>{{ stamp(replay.range.to) }}</app-print-field>
        <app-print-field label="Personas">{{ replay.names ? 'Con nombres' : 'Sin nombres (rótulos por rol)' }}</app-print-field>
        <app-print-field label="Registro" mono>{{ record?.number ?? '' }}</app-print-field>
        <app-print-field label="Exportado" mono>{{ record ? stamp(record.exportedAt) : '' }}</app-print-field>
        <div class="col-span-3"><app-print-field label="Huella del contenido (SHA-256)" mono>{{ record?.hash ?? '' }}</app-print-field></div>
      </div>

      <app-print-section label="Hitos">
        <table app-print-table>
          <thead>
            <tr><th app-print-th>Hora</th><th app-print-th>Hito</th><th app-print-th>Detalle</th></tr>
          </thead>
          <tbody>
            @for (milestone of replay.milestones; track milestone.eventId + milestone.type) {
              <tr app-print-tr>
                <td app-print-td class="font-mono whitespace-nowrap">{{ time(milestone.at) }}</td>
                <td app-print-td class="whitespace-nowrap">{{ short[milestone.type] }}</td>
                <td app-print-td>{{ milestone.label }}</td>
              </tr>
            }
          </tbody>
        </table>
      </app-print-section>

      <app-print-section label="Bitácora">
        <table app-print-table>
          <thead>
            <tr><th app-print-th>Hora</th><th app-print-th>Registro</th></tr>
          </thead>
          <tbody>
            @for (entry of $entries(); track entry.id) {
              <tr app-print-tr>
                <td app-print-td class="font-mono whitespace-nowrap">{{ timeMs(entry.t) }}</td>
                <td app-print-td>
                  {{ entry.kind === 'comment' ? 'Comentario de la revisión' + (entry.author ? ' (' + entry.author + ')' : '') + ': ' : '' }}{{ entry.text }}{{ entry.freeText && !replay.names ? ' (texto escrito a mano)' : '' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
        @if (replay.truncated) {
          <p class="text-print-muted">La bitácora tiene más de 10.000 líneas: aquí van las primeras 10.000.</p>
        }
      </app-print-section>
    </app-tpl-print-document>
  `,
})
export class ReplayPrintComponent {
  readonly #whoami = inject(WhoamiService);

  readonly $replay = input.required<IncidentReplay>({ alias: 'replay' });
  readonly $entries = input.required<readonly ReplayEntry[]>({ alias: 'entries' });
  readonly $export = input<ReplayExport | null>(null, { alias: 'export' });

  protected readonly short = MILESTONE_SHORT;
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);

  protected title(): string {
    return replayTitle(this.$replay());
  }

  protected stamp(iso: string): string {
    return `${longDate(toMs(iso))} · ${clockSeconds(toMs(iso))}`;
  }

  protected time(iso: string): string {
    return clockSeconds(toMs(iso));
  }

  protected timeMs(ms: number): string {
    return clockSeconds(ms);
  }
}
