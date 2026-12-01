import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WhoamiService } from 'src/app/core/services/whoami';
import { CrestComponent } from 'src/ui';
import { agreementTag, clock, dayText, Minutes, minutesTitle, ownerText } from './minutes';

/**
 * El acta como documento (contrato 46): la identidad del cuerpo, el número, la sesión, la asistencia con el quórum, los
 * puntos con lo tratado y sus acuerdos, la aprobación y la fe de erratas, para leer en la app. En papel:
 * `app-minutes-print`.
 */
@Component({
  selector: 'app-minutes-document',
  imports: [CrestComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-4 border p-4' },
  template: `
    @let minutes = $minutes();
    <div class="flex items-center gap-3">
      <app-crest [src]="$crestUrl()" [name]="$tenantName()" [size]="40" />
      <div class="flex flex-col">
        <span class="font-display text-card-title font-bold uppercase">{{ $tenantName() }}</span>
        <span class="text-body">{{ minutes.book.label }}</span>
      </div>
    </div>
    <div class="flex flex-col gap-0.5">
      <span class="font-display text-screen-title font-bold">{{ title() }}</span>
      <span class="text-body-lg">{{ minutes.meeting.title }}</span>
      <span class="text-body">
        {{ day(minutes.meeting.startsAt) }}{{ minutes.meeting.place ? ' · ' + minutes.meeting.place : '' }}
        @if (minutes.openedAt) {
          · se abre a las {{ time(minutes.openedAt) }}{{ minutes.closedAt ? ' y se cierra a las ' + time(minutes.closedAt) : '' }}
        }
      </span>
      @if (minutes.presidedBy || minutes.secretary) {
        <span class="text-body">
          {{ minutes.presidedBy ? 'Preside: ' + person(minutes.presidedBy) : '' }}{{ minutes.presidedBy && minutes.secretary ? ' · ' : '' }}{{ minutes.secretary ? 'Secretario: ' + person(minutes.secretary) : '' }}
        </span>
      }
    </div>

    @if (minutes.attendance; as attendance) {
      <p class="text-body">
        <b>Asistencia:</b> {{ attendance.present }} {{ attendance.present === 1 ? 'presente' : 'presentes' }} de {{ attendance.invited }} citados · {{ attendance.excused }} con excusa · {{ attendance.absent }} {{ attendance.absent === 1 ? 'ausente' : 'ausentes' }}.
        @if (attendance.quorum) {
          Quórum {{ attendance.quorum.required }}: {{ attendance.quorum.reached ? 'se alcanzó' : 'no se alcanzó' }}.
        }
      </p>
    }

    @for (item of $items(); track item.id; let i = $index) {
      <section class="flex flex-col gap-1.5">
        <b class="text-body-lg">{{ i + 1 }}. {{ item.title }}</b>
        @if (item.notes) {
          <p class="text-body whitespace-pre-line">{{ item.notes }}</p>
        }
        @for (agreement of item.agreements; track agreement.id) {
          <p class="text-body">
            <b>Acuerdo {{ agreement.code }}:</b> {{ agreement.text }} · Responsable: {{ owner(agreement) }} · Plazo: {{ day(agreement.dueOn) }}
            · {{ tag(agreement).label }}
          </p>
        }
      </section>
    }

    @if (minutes.approval; as approval) {
      <p class="text-body"><b>Aprobada</b> en «{{ approval.meetingTitle }}» el {{ day(approval.approvedAt) }}{{ approval.notes ? '. Observaciones: ' + approval.notes : '.' }}</p>
    }
    @for (erratum of minutes.errata; track erratum.id) {
      <p class="text-body"><b>Fe de erratas</b> ({{ day(erratum.at) }}{{ erratum.by ? ', ' + erratum.by : '' }}): {{ erratum.text }}</p>
    }
    @if (minutes.voided; as voided) {
      <p class="text-body"><b>Anulada</b> el {{ day(voided.at) }}: {{ voided.reason }}</p>
    }

  `,
})
export class MinutesDocumentComponent {
  readonly #whoami = inject(WhoamiService);

  readonly $minutes = input.required<Minutes>({ alias: 'minutes' });

  protected readonly $items = computed(() => this.$minutes().items.filter((item) => !item.removed).sort((a, b) => a.order - b.order));
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);

  protected title = () => minutesTitle(this.$minutes());
  protected day = dayText;
  protected time = clock;
  protected owner = (agreement: Minutes['items'][number]['agreements'][number]) => ownerText(agreement.owner);
  protected tag = agreementTag;
  protected person = (person: NonNullable<Minutes['presidedBy']>) => `${person.name}${person.position ? ', ' + person.position : ''}`;
}
