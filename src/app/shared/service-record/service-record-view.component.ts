import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  ButtonComponent,
  ChipComponent,
  EmptyStateComponent,
  IconButtonComponent,
  IconComponent,
  ProgressBarComponent,
  SectionLabelComponent,
  StatComponent,
} from 'src/ui';
import {
  ACT_KIND,
  ACT_SOURCE,
  ACT_STATUS,
  actsText,
  awardName,
  AWARD_STATUS,
  CLAIM_STATUS,
  CLAIMED_LABEL,
  ClaimedAttendance,
  KindSummary,
  Leave,
  LEAVE_STATUS,
  longDate,
  MEMBERSHIP_LABEL,
  nextAwardText,
  rangeText,
  rateText,
  rateTone,
  ServiceAct,
  ServiceClaimTarget,
  serviceLength,
  ServiceRecord,
  shortDate,
  targetText,
} from './service-record';


/**
 * La hoja de servicios (contrato 44): ingreso y antigüedad, el año con su porcentaje por tipo y la meta del premio, los
 * premios, los años anteriores, las licencias y los actos. La usan «Mi hoja de servicios» (`self`, con reclamos y
 * licencias) y la ficha que abre el oficial desde «Asistencia» (solo lectura).
 */
@Component({
  selector: 'app-service-record-view',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, IconButtonComponent, IconComponent, ProgressBarComponent, SectionLabelComponent, StatComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let record = $record();
    @let attendance = record.attendance;

    <!-- Quién es y desde cuándo -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4 @2xl:col-span-2" aria-labelledby="sr-who">
      <span id="sr-who" class="font-display text-card-title font-bold">{{ record.firefighter.name }}</span>
      <span class="text-body text-muted-foreground">
        {{ record.firefighter.companyNumber }}ª Compañía · {{ membership(record.firefighter.membershipType) }}
        @if (record.firefighter.registryNumber) {
          · N° de registro <span class="font-mono">{{ record.firefighter.registryNumber }}</span>
        }
      </span>
      @if (record.service; as service) {
        <span class="text-body-lg">
          Voluntario desde el {{ joined(record) }} · <b>{{ length(service.years, service.months) }}</b>
        </span>
        @if (record.firefighter.joinedOn && service.since !== record.firefighter.joinedOn) {
          <span class="text-caption text-muted-foreground">Antigüedad efectiva desde el {{ date(service.since) }}: se descuentan las suspensiones y renuncias.</span>
        }
      } @else {
        <app-chip variant="warning" class="self-start"><app-icon name="circle-alert" [size]="16" />Sin fecha de ingreso</app-chip>
        <span class="text-caption text-muted-foreground">
          {{ $self() ? 'Pide a tu compañía que la registre en tu ficha: de ella salen la antigüedad y los premios.' : 'Regístrala en la ficha del voluntario: de ella salen la antigüedad y los premios.' }}
        </span>
      }
    </section>

    <!-- El año -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4 @2xl:col-span-2" aria-labelledby="sr-year">
      <div class="flex items-center gap-2">
        <app-section-label id="sr-year" class="grow">{{ $isCurrent() ? 'Este año' : 'Año' }} · {{ record.period.year }}</app-section-label>
        @if (record.period.closed) {
          <app-chip><app-icon name="lock" [size]="14" />Cerrado</app-chip>
        }
        <button app-icon-button type="button" variant="ghost" icon="chevron-left" label="Año anterior" aria-label="Año anterior" [disabled]="!$prevYear()" (click)="yearChange.emit($prevYear()!)"></button>
        <button app-icon-button type="button" variant="ghost" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" [disabled]="!$nextYear()" (click)="yearChange.emit($nextYear()!)"></button>
      </div>

      <div class="flex items-baseline gap-3">
        <span class="font-display text-alarm-title font-bold" [class]="$rateClass()">{{ rate(attendance.rate) }}</span>
        <span class="text-body-lg">{{ acts(attendance.attended, attendance.required) }}</span>
      </div>
      @if (attendance.rate !== null) {
        <app-progress-bar [value]="attendance.rate * 100" [tone]="$tone()" [label]="'Asistencia ' + rate(attendance.rate)" />
      } @else {
        <span class="text-caption text-muted-foreground">
          {{ record.firefighter.membershipType === 'HONORARY' ? 'Los honorarios no tienen actos obligatorios; sus asistencias se ven igual.' : 'Todavía no hay actos obligatorios este año.' }}
        </span>
      }
      @if ($target(); as target) {
        <span class="text-body inline-flex items-center gap-2" [class]="attendance.target!.met ? 'text-success' : 'text-warning'" role="status">
          <app-icon [name]="attendance.target!.met ? 'circle-check' : 'flag'" [size]="18" />
          {{ target }}
        </span>
      }

      <div class="grid grid-cols-2 gap-2 @md:grid-cols-4">
        @for (kind of attendance.byKind; track kind.kind) {
          <app-stat [value]="kindValue(kind)">{{ kindLabel(kind) }}</app-stat>
        }
        <app-stat [value]="attendance.excused" tone="info">Con licencia</app-stat>
        <app-stat [value]="attendance.extra">Extra</app-stat>
      </div>
      @if (attendance.extra) {
        <span class="text-caption text-muted-foreground">Los extra son actos a los que fue sin que le fueran obligatorios: se ven, pero no suben el porcentaje.</span>
      }
    </section>

    <!-- Premios -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="sr-awards">
      <div class="flex items-center gap-2">
        <app-icon name="award" [size]="20" class="text-muted-foreground" />
        <app-section-label id="sr-awards">Premios</app-section-label>
      </div>
      @for (award of record.awards.next; track award.awardId + (award.periodYear ?? '')) {
        <div class="flex flex-wrap items-center gap-2">
          <app-chip [variant]="awardTag(award.status).tone"><app-icon [name]="awardTag(award.status).icon" [size]="14" />{{ awardTag(award.status).label }}</app-chip>
          <span class="text-body min-w-0 grow">{{ next(award) }}</span>
        </div>
      }
      @for (award of record.awards.granted; track award.id) {
        <div class="flex flex-col">
          <span class="text-body inline-flex items-center gap-2"><app-icon name="award" [size]="16" class="text-success" /><b>{{ named(award.name, award.periodYear) }}</b></span>
          <span class="text-caption text-muted-foreground">Entregado el {{ date(award.grantedOn) }}{{ award.minutes ? ' · ' + award.minutes : '' }}</span>
        </div>
      }
      @if (!record.awards.next.length && !record.awards.granted.length) {
        <span class="text-body text-muted-foreground">Sin premios todavía.</span>
      }
    </section>

    <!-- Por año -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="sr-years">
      <app-section-label id="sr-years">Por año</app-section-label>
      @for (year of record.years; track year.year) {
        <button type="button" class="min-h-touch hover:bg-muted -mx-2 flex items-center gap-3 rounded-lg px-2 text-left" [attr.aria-current]="year.year === record.period.year ? 'true' : null" (click)="yearChange.emit(year.year)">
          <span class="font-mono text-body w-12" [class.font-bold]="year.year === record.period.year">{{ year.year }}</span>
          <span class="text-body w-14 font-bold">{{ rate(year.rate) }}</span>
          <span class="text-caption text-muted-foreground min-w-0 grow">{{ acts(year.attended, year.required) }}{{ year.closed ? '' : ' · abierto' }}</span>
          @if (year.award; as award) {
            <app-chip [variant]="awardTag(award.status).tone"><app-icon name="award" [size]="14" />{{ award.status === 'GRANTED' ? award.name : awardTag(award.status).label }}</app-chip>
          }
        </button>
      } @empty {
        <span class="text-body text-muted-foreground">Sin años anteriores en GERAB.</span>
      }
    </section>

    <!-- Licencias -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="sr-leaves">
      <div class="flex items-center gap-2">
        <app-icon name="calendar-x" [size]="20" class="text-muted-foreground" />
        <app-section-label id="sr-leaves" class="grow">Licencias</app-section-label>
        @if ($self()) {
          <button app-button type="button" variant="tonal" (click)="requestLeave.emit()">Pedir licencia</button>
        }
      </div>
      @for (leave of record.leaves; track leave.id) {
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex min-w-0 grow flex-col">
            <span class="text-body font-bold">{{ range(leave) }}</span>
            <span class="text-caption text-muted-foreground">{{ leave.reason }}{{ leave.note ? ' · ' + leave.note : '' }}{{ leave.decidedBy ? ' · ' + leave.decidedBy : '' }}</span>
          </div>
          <app-chip [variant]="leaveTag(leave).tone"><app-icon [name]="leaveTag(leave).icon" [size]="14" />{{ leaveTag(leave).label }}</app-chip>
          @if ($self() && leave.status === 'PENDING') {
            <button app-button type="button" variant="text" [loading]="$busy() === leave.id" (click)="withdrawLeave.emit(leave)">Retirar</button>
          }
        </div>
      } @empty {
        <span class="text-body text-muted-foreground">Sin licencias.</span>
      }
    </section>

    <!-- Actos -->
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4 @2xl:col-span-2" aria-labelledby="sr-acts">
      <app-section-label id="sr-acts" class="mb-1">{{ $self() ? 'Mis actos' : 'Actos' }} · {{ record.period.year }}</app-section-label>
      @if ($acts(); as acts) {
        @for (act of acts; track act.kind + act.id) {
          <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 last:border-b-0">
            <app-icon [name]="kindIcon(act)" [size]="20" class="text-muted-foreground" />
            <div class="flex min-w-0 grow basis-48 flex-col">
              <span class="text-body">{{ act.label }}</span>
              <span class="text-caption text-muted-foreground"><span class="font-mono">{{ short(act.date) }}</span> · {{ source(act) }}</span>
            </div>
            <app-chip [variant]="statusTag(act).tone"><app-icon [name]="statusTag(act).icon" [size]="14" />{{ statusTag(act).label }}</app-chip>
            @if (act.claim; as claim) {
              <app-chip [variant]="claimTag(claim.status).tone">{{ claimTag(claim.status).label }} · {{ claimedLabel(claim.claimed) }}</app-chip>
            } @else if ($self() && !record.period.closed && claimFor(act); as claimed) {
              <button app-button type="button" variant="text" (click)="claim.emit({ act, claimed })">{{ claimedLabel(claimed) }}</button>
            }
          </div>
        } @empty {
          <app-empty-state icon="clipboard-list" title="Sin actos este año" description="Las emergencias, academias y guardias aparecen solas al registrarse la asistencia." />
        }
        @if ($hasMore()) {
          <button app-button type="button" variant="text" class="self-center" [loading]="$loadingMore()" (click)="loadMore.emit()">Ver más actos</button>
        }
      } @else {
        <span class="text-body text-muted-foreground" role="status">Cargando los actos…</span>
      }
    </section>
  `,
})
export class ServiceRecordViewComponent {
  readonly $record = input.required<ServiceRecord>({ alias: 'record' });
  readonly $acts = input<readonly ServiceAct[] | null>(null, { alias: 'acts' });
  readonly $hasMore = input(false, { alias: 'hasMore' });
  readonly $loadingMore = input(false, { alias: 'loadingMore' });
  /** «Mi hoja de servicios»: textos en segunda persona, licencias y reclamos. */
  readonly $self = input(false, { alias: 'self', transform: booleanAttribute });
  readonly $busy = input<string | null>(null, { alias: 'busy' });

  readonly yearChange = output<number>();
  readonly loadMore = output<void>();
  readonly claim = output<ServiceClaimTarget>();
  readonly requestLeave = output<void>();
  readonly withdrawLeave = output<Leave>();

  protected readonly $isCurrent = computed(() => this.$record().period.year === new Date().getFullYear());
  readonly #years = computed(() => {
    const record = this.$record();
    return [...new Set([record.period.year, ...record.years.map((y) => y.year)])].sort((a, b) => a - b);
  });
  protected readonly $prevYear = computed(() => {
    const years = this.#years();
    const index = years.indexOf(this.$record().period.year);
    return index > 0 ? years[index - 1] : null;
  });
  protected readonly $nextYear = computed(() => {
    const year = this.$record().period.year;
    const later = this.#years().find((y) => y > year);
    return later ?? (year < new Date().getFullYear() ? year + 1 : null);
  });
  protected readonly $tone = computed(() => {
    const attendance = this.$record().attendance;
    return rateTone(attendance.rate, attendance.target?.rate);
  });
  protected readonly $rateClass = computed(() => ({ success: 'text-success', warning: 'text-warning', primary: 'text-foreground' })[this.$tone()]);
  protected readonly $target = computed(() => targetText(this.$record().attendance.target, this.$self()));

  protected rate = rateText;
  protected named = awardName;
  protected acts = actsText;
  protected date = longDate;
  protected short = shortDate;
  protected length = serviceLength;
  protected membership = (type: string) => MEMBERSHIP_LABEL[type] ?? type;
  protected joined = (record: ServiceRecord) => longDate(record.firefighter.joinedOn ?? record.service?.since);
  protected kindLabel = (kind: KindSummary) => ACT_KIND[kind.kind].plural;
  protected kindValue = (kind: KindSummary) => `${kind.attended}/${kind.required}`;
  protected kindIcon = (act: ServiceAct) => ACT_KIND[act.kind].icon;
  protected statusTag = (act: ServiceAct) => ACT_STATUS[act.status];
  protected source = (act: ServiceAct) => ACT_SOURCE[act.source];
  protected claimTag = (status: keyof typeof CLAIM_STATUS) => CLAIM_STATUS[status];
  protected claimedLabel = (claimed: ClaimedAttendance) => CLAIMED_LABEL[claimed];
  protected awardTag = (status: keyof typeof AWARD_STATUS) => AWARD_STATUS[status];
  protected leaveTag = (leave: Leave) => LEAVE_STATUS[leave.status];
  protected range = (leave: Leave) => rangeText(leave.from, leave.to);
  protected next = (award: ServiceRecord['awards']['next'][number]) => nextAwardText(award, this.$self());

  /** Lo contrario de lo que dice el acto: «No estuve» si aparece que fue, «Sí estuve» si aparece que no. */
  protected claimFor(act: ServiceAct): ClaimedAttendance | null {
    if (act.status === 'ABSENT') return 'ATTENDED';
    if (act.status === 'ATTENDED' || act.status === 'EXTRA') return 'ABSENT';
    return null;
  }
}
