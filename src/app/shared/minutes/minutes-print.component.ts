import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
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
import { clock, dayText, Minutes, MINUTES_STATUS, ownerText } from './minutes';

/**
 * El acta en papel (contrato 46), para firmar: el encabezado del cuerpo con «Acta de sesión · N° 12 · 2026», los datos de
 * la sesión en recuadros, la asistencia con el quórum, cada punto con lo tratado y la tabla de sus acuerdos, la
 * aprobación y la fe de erratas, y las firmas de quien preside y del secretario. Un borrador lo dice en el título.
 */
@Component({
  selector: 'app-minutes-print',
  imports: [PrintFieldComponent, PrintSectionComponent, PrintSignaturesComponent, PrintTableComponent, PrintTdComponent, PrintThComponent, PrintTrComponent, TplPrintDocumentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let minutes = $minutes();
    <app-tpl-print-document
      [tenantName]="$tenantName()"
      [crestUrl]="$crestUrl()"
      [unit]="minutes.book.label"
      docType="Acta de sesión"
      [code]="'N° ' + minutes.number + ' · ' + minutes.year"
      [title]="minutes.meeting.title"
      [subtitle]="$state()">
      <div printMeta class="grid grid-cols-3 gap-2">
        <app-print-field label="Fecha">{{ day(minutes.meeting.startsAt) }}</app-print-field>
        <app-print-field label="Lugar">{{ minutes.meeting.place || '—' }}</app-print-field>
        <app-print-field label="Apertura y cierre" mono>{{ time(minutes.openedAt) || '—' }} a {{ time(minutes.closedAt) || '—' }}</app-print-field>
        <app-print-field label="Preside">{{ minutes.presidedBy ? person(minutes.presidedBy) : '—' }}</app-print-field>
        <app-print-field label="Secretario">{{ minutes.secretary ? person(minutes.secretary) : '—' }}</app-print-field>
        <app-print-field label="Estado">{{ status() }}</app-print-field>
      </div>

      @if (minutes.attendance; as attendance) {
        <app-print-section label="Asistencia">
          <div class="grid grid-cols-5 gap-2">
            <app-print-field label="Citados" mono>{{ attendance.invited }}</app-print-field>
            <app-print-field label="Presentes" mono>{{ attendance.present }}</app-print-field>
            <app-print-field label="Con excusa" mono>{{ attendance.excused }}</app-print-field>
            <app-print-field label="Ausentes" mono>{{ attendance.absent }}</app-print-field>
            <app-print-field label="Quórum">{{ attendance.quorum ? attendance.quorum.required + (attendance.quorum.reached ? ' · se alcanzó' : ' · no se alcanzó') : '—' }}</app-print-field>
          </div>
        </app-print-section>
      }

      @for (item of $items(); track item.id; let i = $index) {
        <app-print-section [number]="i + 1" [label]="item.title">
          @if (item.notes) {
            <p class="whitespace-pre-line">{{ item.notes }}</p>
          } @else {
            <p class="text-print-muted">Sin observaciones.</p>
          }
          @if (item.agreements.length) {
            <table app-print-table>
              <thead>
                <tr>
                  <th app-print-th>N°</th>
                  <th app-print-th>Acuerdo</th>
                  <th app-print-th>Responsable</th>
                  <th app-print-th>Plazo</th>
                </tr>
              </thead>
              <tbody>
                @for (agreement of item.agreements; track agreement.id) {
                  <tr app-print-tr>
                    <td app-print-td class="font-mono whitespace-nowrap">{{ agreement.code }}</td>
                    <td app-print-td>{{ agreement.text }}</td>
                    <td app-print-td>{{ owner(agreement) }}</td>
                    <td app-print-td class="whitespace-nowrap">{{ day(agreement.dueOn) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </app-print-section>
      }

      @if (minutes.approval || minutes.errata.length || minutes.voided) {
        <app-print-section label="Constancias">
          @if (minutes.approval; as approval) {
            <p>Aprobada en «{{ approval.meetingTitle }}» el {{ day(approval.approvedAt) }}.{{ approval.notes ? ' Observaciones: ' + approval.notes : '' }}</p>
          }
          @for (erratum of minutes.errata; track erratum.id) {
            <p>Fe de erratas del {{ day(erratum.at) }}{{ erratum.by ? ' (' + erratum.by + ')' : '' }}: {{ erratum.text }}</p>
          }
          @if (minutes.voided; as voided) {
            <p>Anulada el {{ day(voided.at) }}: {{ voided.reason }}</p>
          }
        </app-print-section>
      }

      <app-print-signatures [signers]="$signers()" />
    </app-tpl-print-document>
  `,
})
export class MinutesPrintComponent {
  readonly #whoami = inject(WhoamiService);

  readonly $minutes = input.required<Minutes>({ alias: 'minutes' });

  protected readonly $items = computed(() => this.$minutes().items.filter((item) => !item.removed).sort((a, b) => a.order - b.order));
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  /** Un acta sin aprobar lo dice bajo el título, para que no se confunda con la definitiva. */
  protected readonly $state = computed(() => {
    const status = this.$minutes().status;
    if (status === 'APPROVED') return null;
    if (status === 'VOIDED') return 'Acta anulada';
    return status === 'DRAFT' ? 'Borrador · sin aprobar' : 'Por aprobar en la próxima sesión';
  });
  protected readonly $signers = computed(() => {
    const minutes = this.$minutes();
    return [
      { name: minutes.presidedBy?.name ?? '', role: minutes.presidedBy?.position ? `${minutes.presidedBy.position} · preside` : 'Preside' },
      { name: minutes.secretary?.name ?? '', role: minutes.secretary?.position ? `${minutes.secretary.position} · secretario` : 'Secretario' },
    ];
  });

  protected day = dayText;
  protected time = clock;
  protected status = () => MINUTES_STATUS[this.$minutes().status].label;
  protected owner = (agreement: Minutes['items'][number]['agreements'][number]) => ownerText(agreement.owner);
  protected person = (person: NonNullable<Minutes['presidedBy']>) => `${person.name}${person.position ? ', ' + person.position : ''}`;
}
