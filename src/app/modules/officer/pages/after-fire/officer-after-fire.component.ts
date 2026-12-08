import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { afterFireErrorText, AfterFireApi, DamagesComponent, HealthRecord, HealthSummary, incidentLabel, INJURY_KIND_LABELS, INJURY_KINDS, InjuryKind, minutesText, SYMPTOM_LABELS, WildfireReportComponent } from 'src/app/shared/after-fire';
import { WhoamiService } from 'src/app/core/services/whoami';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SelectComponent, ToastService, TopBarComponent } from 'src/ui';
import { OfficerPanelStore } from '../../data-access';

type Tab = 'damages' | 'report' | 'health';
interface InjuryDraft {
  firefighterId: string;
  kind: InjuryKind | null;
  bodyPart: string;
  needsCare: boolean;
  carePlace: string;
  note: string;
}

/**
 * «Después del incendio» en el celular del oficial (contrato 56): el catastro de daños, el informe del incendio con sus
 * costos, y la salud (solo conteos; la lesión que vio el oficial se registra aquí y queda unida al voluntario). Solo para
 * emergencias con modo forestal. `?tab=report` abre el informe (push `REPORT_READY`).
 */
@Component({
  selector: 'app-officer-after-fire',
  imports: [
    ButtonComponent,
    DamagesComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    TopBarComponent,
    WildfireReportComponent,
  ],
  providers: [OfficerPanelStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background' },
  template: `
    <app-top-bar title="Después del incendio" backLabel="Volver" (back)="back()" />
    <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <app-segmented label="Sección" [options]="tabs" [value]="$tab()" (valueChange)="$tab.set($event)" />
      @if (store.$panel(); as panel) {
        @switch ($tab()) {
          @case ('damages') {
            <app-damages [incidentId]="incidentId()" [editable]="$canCommand()" [near]="panel.incident.location" [incidentCode]="code()" [title]="panel.incident.address.label" />
          }
          @case ('report') {
            <app-wildfire-report [incidentId]="incidentId()" />
          }
          @case ('health') {
            <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="health-title">
              <h2 id="health-title"><app-section-label>Salud de quienes estuvieron</app-section-label></h2>
              @if ($health(); as h) {
                <p class="text-body-lg font-bold">{{ h.checked }} de {{ h.inField }} respondieron «¿Cómo quedaste?»</p>
                <p class="text-body">{{ h.ok }} bien · {{ h.withSymptoms }} con síntomas · {{ h.injuries }} {{ h.injuries === 1 ? 'lesión' : 'lesiones' }} · {{ h.pending }} sin responder</p>
                <p class="text-caption text-muted-foreground">El detalle lo ven el voluntario y quien tiene acceso a datos sensibles. La pregunta llega 2 horas después del cierre operativo.</p>
              } @else {
                <p class="text-body text-muted-foreground" role="status">Cargando…</p>
              }
              @if ($records(); as records) {
                <ul class="flex flex-col gap-2" aria-label="Detalle de salud">
                  @for (r of records; track r.firefighterId) {
                    <li class="border-border flex flex-col border-t pt-2">
                      <span class="text-body font-bold">{{ r.companyNumber ? r.companyNumber + '.ª · ' : '' }}{{ r.name }}</span>
                      <span class="text-caption text-muted-foreground">{{ recordText(r) }}</span>
                    </li>
                  } @empty {
                    <li class="text-body text-muted-foreground">Nadie ha respondido todavía.</li>
                  }
                </ul>
              }
              @if ($canCommand()) {
                <button app-button type="button" variant="tonal" class="self-start" (click)="openInjury()"><app-icon name="stethoscope" [size]="20" />Registrar una lesión</button>
              }
            </section>
          }
        }
      } @else if (store.$loadError()) {
        <app-notice variant="critical">No pudimos abrir la emergencia. Revisa la conexión.</app-notice>
      } @else {
        <p class="text-body text-muted-foreground" role="status">Cargando…</p>
      }
    </div>

    <app-form-sheet [open]="!!$injury()" title="Registrar una lesión" description="Queda en la historia de salud del voluntario. Al oficial y al capitán solo les llega el aviso, sin el tipo." [autofocus]="false" (dismiss)="$injury.set(null)">
      @if ($injury(); as draft) {
        <app-field label="Voluntario" for="injury-person">
          <select app-select id="injury-person" [value]="draft.firefighterId" (change)="patch({ firefighterId: $any($event.target).value })">
            <option value="">Elegir…</option>
            @for (person of $people(); track person.firefighterId) {
              <option [value]="person.firefighterId">{{ person.label }}</option>
            }
          </select>
        </app-field>
        <div class="flex flex-col gap-2">
          <span class="text-body font-bold">Qué lesión</span>
          <div class="flex flex-wrap gap-2">
            @for (kind of injuryKinds; track kind.value) {
              <button app-button type="button" [variant]="draft.kind === kind.value ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.kind === kind.value" (click)="patch({ kind: kind.value })">{{ kind.label }}</button>
            }
          </div>
        </div>
        <app-field label="Parte del cuerpo" for="injury-part" hint="Por ejemplo: mano derecha.">
          <input app-input id="injury-part" maxlength="80" autocomplete="off" enterkeyhint="next" [value]="draft.bodyPart" (input)="patch({ bodyPart: $any($event.target).value })" />
        </app-field>
        <span class="text-body font-bold">¿Necesitó atención?</span>
        <app-segmented label="¿Necesitó atención?" [options]="careOptions" [value]="draft.needsCare ? 'yes' : 'no'" (valueChange)="patch({ needsCare: $event === 'yes' })" />
        @if (draft.needsCare) {
          <app-field label="Dónde lo atendieron (opcional)" for="injury-place" hint="Por ejemplo: SAMU en el lugar, Hospital de Lanco.">
            <input app-input id="injury-place" maxlength="120" autocomplete="off" [value]="draft.carePlace" (input)="patch({ carePlace: $any($event.target).value })" />
          </app-field>
        }
        <app-field label="Nota (opcional)" for="injury-note">
          <input app-input id="injury-note" maxlength="300" autocomplete="off" enterkeyhint="done" [value]="draft.note" (input)="patch({ note: $any($event.target).value })" />
        </app-field>
      }
      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$injury.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$injury()?.firefighterId || !$injury()?.kind || !$injury()?.bodyPart?.trim()" (click)="saveInjury()">Registrar lesión</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerAfterFireComponent {
  readonly #router = inject(Router);
  readonly #api = inject(AfterFireApi);
  readonly #toast = inject(ToastService);
  protected readonly store = inject(OfficerPanelStore);

  readonly incidentId = input.required<string>();
  readonly tab = input<string | undefined>();

  protected readonly tabs = [
    { value: 'damages' as const, label: 'Daños' },
    { value: 'report' as const, label: 'Informe' },
    { value: 'health' as const, label: 'Salud' },
  ];
  protected readonly careOptions = [
    { value: 'no' as const, label: 'No' },
    { value: 'yes' as const, label: 'Sí' },
  ];
  protected readonly injuryKinds = INJURY_KINDS;
  protected readonly $tab = signal<Tab>('damages');
  protected readonly $health = signal<HealthSummary | null>(null);
  /** El detalle por voluntario: solo con `personnel:see-sensitive` (cada lectura queda auditada). */
  protected readonly $records = signal<readonly HealthRecord[] | null>(null);
  readonly #whoami = inject(WhoamiService);
  readonly #sensitive = computed(() => this.#whoami.$permissions().has('personnel:see-sensitive'));
  /** Registran daños y lesiones los oficiales con `incidents:command`, no solo quien tiene el mando (contrato 56). */
  protected readonly $canCommand = computed(() => this.#whoami.$permissions().has('incidents:command'));
  protected readonly $injury = signal<InjuryDraft | null>(null);
  protected readonly $saving = signal(false);
  protected readonly code = computed(() => {
    const incident = this.store.$panel()?.incident;
    return incident ? incidentLabel(incident.number, incident.isDrill) : null;
  });
  /** Quienes respondieron a la alarma, por compañía. */
  protected readonly $people = computed(() =>
    (this.store.$panel()?.incident.responders ?? []).flatMap((company) => company.people.map((person) => ({ firefighterId: person.firefighterId, label: `${company.companyNumber}.ª · ${person.name}` }))),
  );

  constructor() {
    void this.#whoami.load();
    effect(() => this.store.connect(this.incidentId()));
    effect(() => {
      const tab = this.tab();
      if (tab === 'report' || tab === 'health' || tab === 'damages') this.$tab.set(tab);
    });
    effect(() => {
      if (this.$tab() === 'health') this.#loadHealth();
    });
  }

  #loadHealth() {
    this.#api.healthSummary(this.incidentId()).subscribe({ next: (h) => this.$health.set(h), error: () => this.$health.set(null) });
    if (this.#sensitive()) this.#api.healthRecords({ incidentId: this.incidentId() }).subscribe({ next: (r) => this.$records.set(r), error: () => this.$records.set(null) });
  }

  /** «Tos, ojos irritados · lesión: quemadura (mano) · 3 h en terreno · ERA». */
  protected recordText(r: HealthRecord): string {
    const status = r.status === 'OK' ? 'Está bien' : r.status === 'SYMPTOMS' ? r.symptoms.map((s) => (s === 'OTHER' && r.symptomText ? r.symptomText : SYMPTOM_LABELS[s])).join(', ') || 'Con síntomas' : 'Sin responder';
    const injuries = r.injuries.map((i) => `lesión: ${INJURY_KIND_LABELS[i.kind].toLowerCase()} (${i.bodyPart})${i.needsCare ? ', con atención' : ''}`);
    return [status, ...injuries, r.fieldMinutes !== null ? `${minutesText(r.fieldMinutes)} en terreno` : null, r.usedEra ? 'ERA' : null].filter(Boolean).join(' · ');
  }

  protected back() {
    void this.#router.navigate(['/officer', this.incidentId()]);
  }

  protected openInjury() {
    this.$injury.set({ firefighterId: '', kind: null, bodyPart: '', needsCare: false, carePlace: '', note: '' });
  }

  protected patch(change: Partial<InjuryDraft>) {
    this.$injury.update((draft) => draft && { ...draft, ...change });
  }

  protected saveInjury() {
    const draft = this.$injury();
    if (!draft?.firefighterId || !draft.kind || !draft.bodyPart.trim() || this.$saving()) return;
    this.$saving.set(true);
    this.#api
      .reportInjury(this.incidentId(), {
        firefighterId: draft.firefighterId,
        kind: draft.kind,
        bodyPart: draft.bodyPart.trim(),
        needsCare: draft.needsCare,
        carePlace: draft.carePlace.trim() || null,
        note: draft.note.trim() || null,
      })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$injury.set(null);
          this.#toast.show('Lesión registrada. Se avisó al capitán.', 'success');
          this.#loadHealth();
        },
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error), 'error'),
      });
  }
}
