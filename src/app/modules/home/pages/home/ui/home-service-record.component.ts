import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { actsText, rateText, rateTone, ServiceRecord, ServiceRecordApi, targetText } from 'src/app/shared/service-record';
import { ButtonComponent, ChipComponent, IconComponent, ProgressBarComponent, SectionLabelComponent } from 'src/ui';

/**
 * «Mi asistencia» en el inicio del voluntario (contrato 44): el porcentaje del año, la meta del premio de constancia y
 * si le corresponde un premio. Abre «Mi hoja de servicios». Sin voluntario ligado o sin datos, la tarjeta no aparece.
 */
@Component({
  selector: 'app-home-service-record',
  imports: [ButtonComponent, ChipComponent, IconComponent, ProgressBarComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($record(); as record) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="home-service-record">
        <div class="flex items-center gap-2">
          <app-icon name="clipboard-list" [size]="20" class="text-muted-foreground" />
          <app-section-label class="grow" id="home-service-record">Mi asistencia · {{ record.period.year }}</app-section-label>
          <a app-button variant="text" routerLink="/service-record">Hoja de servicios</a>
        </div>
        <div class="flex items-baseline gap-2">
          <b class="font-display text-card-title" [class]="$rateClass()">{{ rate(record.attendance.rate) }}</b>
          <span class="text-body text-muted-foreground">{{ acts(record.attendance.attended, record.attendance.required) }}</span>
        </div>
        @if (record.attendance.rate !== null) {
          <app-progress-bar [value]="record.attendance.rate * 100" [tone]="$tone()" [label]="'Asistencia ' + rate(record.attendance.rate)" />
        }
        @if ($target(); as target) {
          <span class="text-caption inline-flex items-center gap-1.5" [class]="record.attendance.target!.met ? 'text-success' : 'text-warning'">
            <app-icon [name]="record.attendance.target!.met ? 'circle-check' : 'flag'" [size]="16" />
            {{ target }}
          </span>
        }
        @if ($due(); as due) {
          <app-chip variant="warning" class="self-start"><app-icon name="award" [size]="14" />Te corresponde: {{ due }}</app-chip>
        }
        @if ($pendingLeaves()) {
          <span class="text-caption text-muted-foreground inline-flex items-center gap-1.5"><app-icon name="hourglass" [size]="16" />Licencia pendiente de aprobación</span>
        }
      </section>
    }
  `,
})
export class HomeServiceRecordComponent {
  readonly #api = inject(ServiceRecordApi);

  protected readonly $record = signal<ServiceRecord | null>(null);
  protected readonly $tone = computed(() => {
    const attendance = this.$record()?.attendance;
    return rateTone(attendance?.rate ?? null, attendance?.target?.rate);
  });
  protected readonly $rateClass = computed(() => ({ success: 'text-success', warning: 'text-warning', primary: 'text-foreground' })[this.$tone()]);
  protected readonly $target = computed(() => targetText(this.$record()?.attendance.target ?? null));
  protected readonly $due = computed(() => this.$record()?.awards.next.find((award) => award.status === 'DUE')?.name ?? null);
  protected readonly $pendingLeaves = computed(() => this.$record()?.leaves.some((leave) => leave.status === 'PENDING') ?? false);

  constructor() {
    this.reload();
  }

  /** Al abrir y al deslizar hacia abajo (el celular no tiene sala en vivo). */
  reload() {
    this.#api.mine().subscribe({ next: (record) => this.$record.set(record), error: () => this.$record.set(null) });
  }

  protected rate = rateText;
  protected acts = actsText;
}
