import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { IncidentSummaryResponseDto } from 'src/app/core/api/operations/models';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  bannerDetail,
  clockOf,
  CONTINGENCY_REASONS,
  ContingencyApi,
  contingencyErrorText,
  ContingencyReason,
  GeneralCall,
  MajorEvent,
  numberOf,
  PRIORITY_LABELS,
  QUEUE_STATE_LABELS,
  waitingText,
} from 'src/app/shared/contingency';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  ConfirmService,
  ContingencyBannerComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import { NewCallApi } from '../../../data-access';
import { CentralContingencyStore } from './central-contingency.store';
import { MajorEventSheetComponent } from './major-event-sheet.component';

type Sheet = 'declare' | 'call' | 'event' | null;

/**
 * La contingencia en la columna de la central (T-065, contrato 40): declararla o cambiar su grado (la franja), la cola
 * de las emergencias que esperan recursos con la sugerencia y «Despachar» en un toque, el llamado general con su conteo
 * por compañía y los eventos mayores. Real y simulacro van por separado.
 */
@Component({
  selector: 'app-central-contingency',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    ContingencyBannerComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    MajorEventSheetComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
  ],
  providers: [CentralContingencyStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let active = store.$active();
    @if (store.$drill()?.active && store.$real()?.active) {
      <app-segmented label="Serie" [options]="seriesOptions" [value]="store.$series()" (valueChange)="store.pick($event)" />
    }
    @if (active) {
      <app-contingency-banner actionable [level]="active.level" [name]="active.name" [detail]="detail(active)" [drill]="active.isDrill" (open)="openSheet('declare')" />

      @if (store.$queue(); as queue) {
        <p class="text-caption text-muted-foreground flex flex-wrap gap-x-3" aria-label="Carros">
          <span><b class="text-foreground">{{ queue.vehicles.available }}</b> libres</span>
          <span><b class="text-foreground">{{ queue.vehicles.committed }}</b> en emergencias</span>
          <span><b class="text-foreground">{{ queue.vehicles.returning }}</b> volviendo</span>
          <span><b class="text-foreground">{{ queue.vehicles.outOfService }}</b> fuera de servicio</span>
        </p>
        <section class="flex flex-col gap-2" aria-labelledby="queue-title">
          <h2 id="queue-title"><app-section-label>Cola · {{ queue.items.length }} {{ queue.items.length === 1 ? 'espera' : 'esperan' }} recursos</app-section-label></h2>
          @for (item of queue.items; track item.incidentId) {
            <article class="bg-card rounded-card flex flex-col gap-1 border p-3" [class]="item.state === 'NO_DISPATCH' ? 'border-accent border-2' : 'border-border'" [attr.aria-label]="'En cola: ' + number(item)">
              <span class="flex items-center gap-2">
                <button type="button" class="text-body grow text-left font-bold underline-offset-4 hover:underline" (click)="$openIncident.emit(item.incidentId)">
                  <span class="font-mono">{{ number(item) }}</span> · {{ item.type ? item.type.code + ' ' + item.type.name : 'Sin clave' }}
                </button>
                @if (item.priority) {
                  <app-chip [variant]="item.priority === 'LIFE_THREAT' || item.priority === 'HIGH' ? 'critical' : 'neutral'" dot>{{ priorities[item.priority] }}</app-chip>
                }
              </span>
              <span class="text-caption text-muted-foreground">{{ item.address ?? 'Punto marcado en el mapa' }} · espera {{ wait(item.waitingSeconds) }}</span>
              <span class="text-body inline-flex items-center gap-1.5" [class]="item.state === 'NO_DISPATCH' ? 'text-accent font-bold' : ''">
                <app-icon [name]="item.state === 'WAITING_RETURN' ? 'rotate-ccw' : 'triangle-alert'" [size]="16" />
                {{ states[item.state] }}{{ item.assigned.length ? ' · van ' + item.assigned.join(', ') : '' }}{{ item.missing ? ' · ' + item.missing : '' }}
              </span>
              @if (item.suggestion; as suggestion) {
                <span class="flex flex-wrap items-center gap-2 pt-1">
                  <span class="text-caption grow">Sugerido: <b class="font-mono">{{ suggestion.vehicleCodes.join(', ') }}</b>{{ suggestion.etaMinutes !== null ? ' · ~' + suggestion.etaMinutes + ' min' : '' }} · {{ suggestion.reason }}</span>
                  <button app-button type="button" (click)="$dispatch.emit({ incidentId: item.incidentId, vehicleIds: suggestion.vehicleIds })">
                    <app-icon name="truck" [size]="18" />
                    Despachar
                  </button>
                </span>
              }
            </article>
          } @empty {
            <p class="text-body text-muted-foreground">Ninguna emergencia espera recursos.</p>
          }
        </section>
      }

      @if (store.$call(); as call) {
        <section class="bg-card border-border rounded-card flex flex-col gap-2 border p-3" aria-labelledby="call-title">
          <h2 id="call-title" class="inline-flex items-center gap-1.5"><app-icon name="megaphone" [size]="18" /><app-section-label>Llamado general{{ call.isDrill ? ' · simulacro' : '' }} · desde las {{ clock(call.startedAt) }}</app-section-label></h2>
          <p class="text-body">{{ call.reportTo === 'STATION' ? 'A su cuartel' : 'A ' + (call.reference ?? 'un punto') }}{{ call.message ? ' · ' + call.message : '' }}</p>
          <dl class="grid grid-cols-2 gap-2">
            <div><dt class="text-caption text-muted-foreground">Van</dt><dd class="text-card-title font-bold">{{ call.totals.going }}</dd></div>
            <div><dt class="text-caption text-muted-foreground">No pueden</dt><dd class="text-card-title font-bold">{{ call.totals.cannot }}</dd></div>
            <div><dt class="text-caption text-muted-foreground">Sin respuesta</dt><dd class="text-card-title font-bold">{{ call.totals.noAnswer }}</dd></div>
            <div><dt class="text-caption text-muted-foreground">En el cuartel</dt><dd class="text-card-title font-bold">{{ call.totals.atStation ?? '—' }}</dd></div>
          </dl>
          <details class="group">
            <summary class="min-h-touch flex cursor-pointer list-none items-center gap-2 text-body">Por compañía <app-icon name="chevron-down" [size]="16" class="transition group-open:rotate-180" /></summary>
            <ul class="flex flex-col gap-1">
              @for (company of call.byCompany; track company.companyId) {
                <li class="text-caption">{{ company.number }}ª: {{ company.going }} van · {{ company.cannot }} no pueden · {{ company.noAnswer }} sin respuesta{{ company.atStation !== null ? ' · ' + company.atStation + ' en el cuartel' : '' }} (de {{ company.recipients }})</li>
              }
            </ul>
          </details>
          <button app-button type="button" variant="outline" class="self-start" [loading]="$busy() === 'call-end'" (click)="endCall(call)">Terminar llamado</button>
        </section>
      }

      @for (event of store.$events(); track event.id) {
        <section class="bg-card border-border rounded-card flex flex-col gap-1.5 border p-3" [attr.aria-label]="'Evento mayor ' + event.name">
          <h2 class="text-body inline-flex items-center gap-1.5 font-bold"><app-icon name="layers" [size]="18" />{{ event.name }}</h2>
          <p class="text-caption text-muted-foreground">{{ event.commander?.name ? 'Coordina ' + event.commander!.name + ' · ' : '' }}{{ event.totals.active }} de {{ event.totals.incidents }} activas · {{ event.totals.vehicles }} carros · {{ event.totals.peopleInZone }} en zona{{ event.totals.activeMaydays ? ' · ' + event.totals.activeMaydays + ' MAYDAY' : '' }}</p>
          <p class="flex flex-wrap gap-1.5">
            @for (incident of event.incidents; track incident.incidentId) {
              <button type="button" class="bg-muted text-caption min-h-touch rounded-full px-3 font-mono" (click)="$openIncident.emit(incident.incidentId)">{{ number({ number: incident.number, isDrill: event.isDrill }) }}</button>
            }
          </p>
          <span class="flex gap-2">
            <button app-button type="button" variant="text" (click)="openEvent(event)">Editar</button>
            <button app-button type="button" variant="text" [loading]="$busy() === event.id" (click)="closeEvent(event)">Cerrar evento</button>
          </span>
        </section>
      }

      <div class="grid grid-cols-2 gap-2">
        @if (!store.$call()) {
          <button app-button type="button" [variant]="active.levelSettings.suggestGeneralCall ? 'primary' : 'tonal'" (click)="openSheet('call')">
            <app-icon name="megaphone" [size]="18" />
            Llamado general
          </button>
        }
        <button app-button type="button" variant="tonal" (click)="openEvent(null)">
          <app-icon name="layers" [size]="18" />
          Evento mayor
        </button>
      </div>
    } @else if (store.$state() && $canDeclare()) {
      <button app-button type="button" variant="outline" full (click)="openSheet('declare')">
        <app-icon name="triangle-alert" [size]="20" />
        Contingencia
      </button>
    }

    <!-- Declarar o cambiar el grado. -->
    <app-form-sheet [open]="$sheet() === 'declare'" [title]="active ? 'Contingencia · grado ' + active.level : 'Declarar contingencia'" description="Todos la ven en su pantalla. El despacho sugiere menos carros según el grado; nunca bloquea." (dismiss)="$sheet.set(null)">
      <fieldset class="flex flex-col gap-2" role="radiogroup" aria-label="Grado">
        @for (level of store.$state()?.settings?.levels ?? []; track level.level) {
          <button type="button" role="radio" [attr.aria-checked]="$level() === level.level" class="rounded-card min-h-touch flex flex-col items-start gap-0.5 border-2 p-3 text-left" [class]="$level() === level.level ? 'border-primary bg-primary-muted' : 'border-border'" (click)="$level.set(level.level)">
            <span class="text-body font-bold">Grado {{ level.level }} · {{ level.name }}{{ active?.level === level.level ? ' (actual)' : '' }}</span>
            <span class="text-caption text-muted-foreground">{{ levelText(level) }}</span>
          </button>
        }
      </fieldset>
      <app-field label="Motivo" for="contingency-reason">
        <select app-select id="contingency-reason" [value]="$reason()" [disabled]="!!active" (change)="$reason.set($any($event.target).value)">
          @for (reason of reasons; track reason.value) {
            <option [value]="reason.value">{{ reason.label }}</option>
          }
        </select>
      </app-field>
      <app-field label="Nota (opcional)" for="contingency-note">
        <input app-input id="contingency-note" maxlength="300" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" (keydown.enter)="declare()" />
      </app-field>
      @if (!active) {
        <app-checkbox [checked]="$drillDeclare()" (checkedChange)="$drillDeclare.set($event)">Es simulacro: solo cuentan los simulacros</app-checkbox>
      }
      <ng-container sheetActions>
        @if (active) {
          <button app-button type="button" variant="text" [loading]="$busy() === 'end'" (click)="end()">Terminar contingencia</button>
        }
        <button app-button type="button" variant="outline" (click)="$sheet.set(null)">Volver</button>
        <button app-button type="button" [loading]="$busy() === 'declare'" [disabled]="active?.level === $level() && !$note().trim()" (click)="declare()">{{ active ? 'Cambiar grado' : 'Declarar' }}</button>
      </ng-container>
    </app-form-sheet>

    <!-- Llamado general. -->
    <app-form-sheet [open]="$sheet() === 'call'" [title]="'Llamado general' + (store.$isDrill() ? ' · simulacro' : '')" description="Les llega una alarma a pantalla completa con «Voy» o «No puedo»." (dismiss)="$sheet.set(null)">
      <app-segmented label="A quiénes" [options]="scopeOptions" [value]="$scope()" (valueChange)="$scope.set($event)" />
      @if (store.$isDrill() && $scope() === 'ALL') {
        <app-notice variant="info">En simulacro el llamado va solo a algunas compañías.</app-notice>
      }
      @if ($scope() === 'COMPANIES') {
        <fieldset class="grid grid-cols-2 gap-1" aria-label="Compañías">
          @for (company of companies.value() ?? []; track company.id) {
            <app-checkbox [checked]="$companyIds().includes(company.id)" (checkedChange)="toggleCompany(company.id, $event)">{{ company.number }}ª Compañía</app-checkbox>
          }
        </fieldset>
      }
      <app-segmented label="Dónde se presentan" [options]="reportOptions" [value]="$reportTo()" (valueChange)="$reportTo.set($event)" />
      @if ($reportTo() === 'POINT') {
        <app-field label="Punto" for="call-point" hint="El lugar de una emergencia activa.">
          <select app-select id="call-point" [value]="$pointIncident() ?? ''" (change)="$pointIncident.set($any($event.target).value || null)">
            <option value="" disabled>Elige la emergencia</option>
            @for (incident of $seriesIncidents(); track incident.id) {
              @if (incident.location) {
                <option [value]="incident.id">{{ number(incident) }} · {{ incident.address?.label ?? 'Punto en el mapa' }}</option>
              }
            }
          </select>
        </app-field>
        <app-field label="Referencia" for="call-reference">
          <input app-input id="call-reference" maxlength="200" placeholder="Por ejemplo: Plaza de Malalhue" [value]="$reference()" (input)="$reference.set($any($event.target).value)" />
        </app-field>
      }
      <app-field label="Mensaje (opcional)" for="call-message">
        <input app-input id="call-message" maxlength="200" enterkeyhint="send" [value]="$message()" (input)="$message.set($any($event.target).value)" (keydown.enter)="call()" />
      </app-field>
      @if ($problem()) {
        <app-notice variant="critical">{{ $problem() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheet.set(null)">Volver</button>
        <button app-button type="button" variant="alarm" [loading]="$busy() === 'call'" (click)="call()">Llamar</button>
      </ng-container>
    </app-form-sheet>

    <app-major-event-sheet [open]="$sheet() === 'event'" [event]="$editing()" [incidents]="$incidents()" [drill]="store.$isDrill()" [preselect]="$selectedId()" (saved)="eventSaved()" (dismiss)="$sheet.set(null)" />
  `,
})
export class CentralContingencyComponent {
  protected readonly store = inject(CentralContingencyStore);
  readonly #api = inject(ContingencyApi);
  readonly #calls = inject(NewCallApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #whoami = inject(WhoamiService);

  /** Las emergencias activas de la central, para el evento mayor y el punto del llamado. */
  readonly $incidents = input<readonly IncidentSummaryResponseDto[]>([], { alias: 'incidents' });
  /** La emergencia abierta en la central: ya marcada al crear un evento. */
  readonly $selectedId = input<string | null>(null, { alias: 'selectedId' });
  readonly $dispatch = output<Readonly<{ incidentId: string; vehicleIds: readonly string[] }>>({ alias: 'dispatch' });
  readonly $openIncident = output<string>({ alias: 'openIncident' });

  protected readonly $canDeclare = computed(() => {
    const permissions = this.#whoami.$permissions();
    return permissions.has('dispatch-center:operate') || permissions.has('contingency:declare');
  });
  protected readonly reasons = CONTINGENCY_REASONS;
  protected readonly priorities = PRIORITY_LABELS;
  protected readonly states = QUEUE_STATE_LABELS;
  protected readonly number = numberOf;
  protected readonly seriesOptions = [
    { value: 'real' as const, label: 'Real' },
    { value: 'drill' as const, label: 'Simulacro' },
  ];
  protected readonly scopeOptions = [
    { value: 'ALL' as const, label: 'Todo el personal' },
    { value: 'COMPANIES' as const, label: 'Algunas compañías' },
  ];
  protected readonly reportOptions = [
    { value: 'STATION' as const, label: 'En su cuartel' },
    { value: 'POINT' as const, label: 'En un punto' },
  ];

  protected readonly $sheet = signal<Sheet>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $level = signal(1);
  protected readonly $reason = signal<ContingencyReason>('STORM');
  protected readonly $note = signal('');
  protected readonly $drillDeclare = signal(false);
  protected readonly $scope = signal<'ALL' | 'COMPANIES'>('ALL');
  protected readonly $companyIds = signal<readonly string[]>([]);
  protected readonly $reportTo = signal<'STATION' | 'POINT'>('STATION');
  protected readonly $pointIncident = signal<string | null>(null);
  protected readonly $reference = signal('');
  protected readonly $message = signal('');
  protected readonly $editing = signal<MajorEvent | null>(null);

  protected readonly companies = rxResource({ stream: () => this.#calls.companies().pipe(catchError(() => of([]))) });
  protected readonly $seriesIncidents = computed(() => this.$incidents().filter((incident) => incident.isDrill === this.store.$isDrill()));

  constructor() {
    // Simulacro: el llamado va a algunas compañías.
    effect(() => {
      if (this.$sheet() === 'call' && this.store.$isDrill()) untracked(() => this.$scope.set('COMPANIES'));
    });
  }

  protected openSheet(sheet: Exclude<Sheet, null>) {
    this.$problem.set(null);
    const active = this.store.$active();
    if (sheet === 'declare') {
      this.$level.set(active ? Math.min(3, active.level + 1) : 2);
      this.$reason.set(active?.reason ?? 'STORM');
      this.$note.set('');
      this.$drillDeclare.set(false);
    }
    if (sheet === 'call') {
      this.$message.set('');
      this.$reference.set('');
      this.$pointIncident.set(this.$selectedId());
    }
    this.$sheet.set(sheet);
  }

  protected openEvent(event: MajorEvent | null) {
    this.$editing.set(event);
    this.$sheet.set('event');
  }

  protected eventSaved() {
    this.$sheet.set(null);
    this.store.refresh();
  }

  protected detail(active: Readonly<{ reason: ContingencyReason; startedAt: string }>): string {
    return bannerDetail(active);
  }

  /** «Hasta 1 carro en prioridad media y baja · deja 1 por cuartel · sugiere llamado general». */
  protected levelText(level: Readonly<{ reducedDispatch: Readonly<Record<'HIGH' | 'MEDIUM' | 'LOW', number | null>>; stationReserve: number; suggestGeneralCall: boolean }>): string {
    const limits = (['HIGH', 'MEDIUM', 'LOW'] as const).filter((key) => level.reducedDispatch[key] !== null).map((key) => `${PRIORITY_LABELS[key]!.toLowerCase()} hasta ${level.reducedDispatch[key]}`);
    const parts = [
      limits.length ? `Carros por emergencia: ${limits.join(', ')}` : 'Despacho normal',
      level.stationReserve ? `deja ${level.stationReserve} por cuartel` : null,
      level.suggestGeneralCall ? 'sugiere llamado general' : null,
    ];
    return parts.filter(Boolean).join(' · ') + '.';
  }

  protected declare() {
    if (this.$busy()) return;
    const active = this.store.$active();
    const drill = active ? active.isDrill : this.$drillDeclare();
    this.$busy.set('declare');
    this.#api
      .declare({ level: this.$level(), reason: this.$reason(), note: this.$note().trim() || null, isDrill: drill })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: ({ contingency }) => {
          this.$sheet.set(null);
          this.#toast.show(active ? `Contingencia en grado ${contingency?.level ?? this.$level()}.` : `Contingencia declarada: grado ${contingency?.level ?? this.$level()}. Todos la ven.`, 'success');
          if (drill) this.store.pick('drill');
          else this.store.refresh();
        },
        error: (error) => this.#fail(error),
      });
  }

  protected async end() {
    const active = this.store.$active();
    if (!active) return;
    const accepted = await this.#confirm.ask({
      title: 'Terminar la contingencia',
      message: `Vuelve el despacho normal.${this.store.$call() ? ' También termina el llamado general.' : ''} Los eventos mayores siguen hasta cerrarlos.`,
      confirmText: 'Terminar',
    });
    if (!accepted) return;
    this.$busy.set('end');
    this.#api
      .end(active.isDrill, this.$note().trim() || null)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.$sheet.set(null);
          this.#toast.show('Contingencia terminada.', 'success');
          this.store.refresh();
        },
        error: (error) => this.#fail(error),
      });
  }

  protected toggleCompany(id: string, checked: boolean) {
    this.$companyIds.update((ids) => (checked ? [...ids, id] : ids.filter((item) => item !== id)));
  }

  protected call() {
    if (this.$busy()) return;
    if (this.$scope() === 'COMPANIES' && !this.$companyIds().length) return this.$problem.set('Elige al menos una compañía.');
    const point = this.$reportTo() === 'POINT' ? this.$seriesIncidents().find((incident) => incident.id === this.$pointIncident())?.location : null;
    if (this.$reportTo() === 'POINT' && !point) return this.$problem.set('Elige el punto donde se presentan.');
    this.$busy.set('call');
    this.$problem.set(null);
    this.#api
      .callAll({
        scope: this.$scope(),
        ...(this.$scope() === 'COMPANIES' ? { companyIds: [...this.$companyIds()] } : {}),
        reportTo: this.$reportTo(),
        ...(point ? { point: { lat: point.lat, lng: point.lng }, reference: this.$reference().trim() || null } : {}),
        message: this.$message().trim() || null,
        isDrill: this.store.$isDrill(),
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (call) => {
          this.$sheet.set(null);
          this.#toast.show(`Llamado general enviado a ${call.totals.recipients} personas.`, 'success');
          this.store.refresh();
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.$problem.set(contingencyErrorText(code, status));
        },
      });
  }

  protected async endCall(call: GeneralCall) {
    const accepted = await this.#confirm.ask({ title: 'Terminar el llamado general', message: 'Ya no se cuentan respuestas nuevas. Quienes ya están en el cuartel siguen ahí.', confirmText: 'Terminar' });
    if (!accepted) return;
    this.$busy.set('call-end');
    this.#api
      .endCall(call.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => this.store.refresh(), error: (error) => this.#fail(error) });
  }

  protected async closeEvent(event: MajorEvent) {
    const accepted = await this.#confirm.ask({ title: `Cerrar «${event.name}»`, message: 'Solo se cierra con todas sus emergencias en cierre operativo. Queda en la bitácora.', confirmText: 'Cerrar evento' });
    if (!accepted) return;
    this.$busy.set(event.id);
    this.#api
      .closeEvent(event.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`Evento «${event.name}» cerrado.`, 'success');
          this.store.refresh();
        },
        error: (error) => this.#fail(error),
      });
  }

  #fail(error: unknown) {
    const { code, status } = readApiError(error);
    this.#toast.show(contingencyErrorText(code, status), 'error');
    this.store.refresh();
  }

  protected wait(seconds: number): string {
    return waitingText(seconds);
  }

  protected clock(iso: string): string {
    return clockOf(iso);
  }
}
