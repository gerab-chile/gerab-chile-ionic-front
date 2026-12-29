import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSIONS } from 'src/app/core/permissions';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  AUTOMATIC_REASONS,
  HIGH_IMPACT_ORDER,
  HIGH_IMPACT_REASON_LABELS,
  HighImpactReason,
  NOTIFY_TARGET_LABELS,
  RECIPIENTS_LABELS,
  REHAB_SETTING_RANGES,
  RehabNotifyTarget,
  RehabSettings,
  ResponderHealthApi,
  WELLBEING_LIMITS,
  WellbeingRecipients,
  WellbeingSettings,
} from 'src/app/shared/responder-health';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, ToastService, ToggleComponent } from 'src/ui';

type RangeKey = keyof typeof REHAB_SETTING_RANGES;
type RehabForm = Record<RangeKey, string>;

const RANGE_FIELDS: readonly Readonly<{ key: RangeKey; label: string; unit: string; decimal?: boolean }>[] = [
  { key: 'workLimitMinutes', label: 'Límite de trabajo continuo', unit: 'min' },
  { key: 'warnBeforeMinutes', label: 'Avisar antes', unit: 'min' },
  { key: 'cylindersBeforeRehab', label: 'Cilindros antes de rotar', unit: 'cilindros' },
  { key: 'minRestMinutes', label: 'Descanso mínimo', unit: 'min' },
];
const RULE_FIELDS: readonly Readonly<{ key: RangeKey; label: string; unit: string; decimal?: boolean }>[] = [
  { key: 'pulseBelow', label: 'Pulso bajo', unit: 'lpm' },
  { key: 'temperatureBelowC', label: 'Temperatura bajo', unit: '°C', decimal: true },
  { key: 'systolicBelow', label: 'Sistólica bajo', unit: 'mmHg' },
  { key: 'diastolicBelow', label: 'Diastólica bajo', unit: 'mmHg' },
  { key: 'spo2AtLeast', label: 'Saturación desde', unit: '%' },
];
const NOTIFY_ORDER: readonly RehabNotifyTarget[] = ['COMMANDER', 'COMMAND_POST', 'SECTOR_CHIEF', 'SAFETY_OFFICER', 'DISPATCH_CENTER'];

/**
 * Administración › «Salud del bombero» (T-153 · contrato 70). Dos funciones, cada una con su interruptor y apagadas por
 * defecto, que se congelan en cada emergencia nueva:
 * - «Rehabilitación en terreno»: el límite de trabajo continuo, la regla para volver a la línea, a quién llega el aviso
 *   de rotar y si hay encargado de rehabilitación.
 * - «Apoyo al voluntario»: qué deja una emergencia como de alto impacto, a quién se ofrece contención, el plazo, el
 *   mensaje del cuerpo y el contacto de apoyo.
 * Lo que protege la privacidad (quién ve qué, el umbral de 3) es fijo y no se puede cambiar.
 */
@Component({
  selector: 'app-responder-health-admin',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[1fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Salud del bombero</h1>
    @if (!$canManage()) {
      <app-notice variant="info" class="col-span-full">Solo lectura: para cambiar estos ajustes hace falta el permiso para configurar el cuerpo.</app-notice>
    }

    <!-- Rehabilitación en terreno -->
    @if ($rehab(); as rehab) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="rh-rehab">
        <app-section-label id="rh-rehab">Rehabilitación en terreno</app-section-label>
        <p class="text-body text-muted-foreground">
          En la tablet de mando y en el tablero del oficial, el trabajo continuo de cada voluntario en zona, el aviso de rotar y los signos en rehabilitación. GERAB no evalúa a nadie: aplica la regla del cuerpo.
        </p>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body font-bold">Usar rehabilitación en terreno</span>
          <app-toggle ariaLabel="Usar rehabilitación en terreno" [disabled]="!$canManage()" [checked]="$rehabEnabled()" (changed)="$rehabEnabled.set($event)" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          @for (field of rangeFields; track field.key) {
            <app-field [label]="field.label + ' (' + field.unit + ')'" [for]="'rh-' + field.key" [hint]="rangeHint(field.key)">
              <input app-input mono [id]="'rh-' + field.key" [attr.inputmode]="field.decimal ? 'decimal' : 'numeric'" enterkeyhint="next" [disabled]="!$canManage()" [value]="$form()[field.key]" (input)="patch(field.key, $any($event.target).value)" />
            </app-field>
          }
        </div>
        <span class="text-label text-muted-foreground">Regla para volver a la línea (tras el descanso mínimo)</span>
        <div class="grid grid-cols-2 gap-3">
          @for (field of ruleFields; track field.key) {
            <app-field [label]="field.label + ' (' + field.unit + ')'" [for]="'rh-' + field.key" [hint]="rangeHint(field.key)">
              <input app-input mono [id]="'rh-' + field.key" [attr.inputmode]="field.decimal ? 'decimal' : 'numeric'" enterkeyhint="next" [disabled]="!$canManage()" [value]="$form()[field.key]" (input)="patch(field.key, $any($event.target).value)" />
            </app-field>
          }
        </div>
        <p class="text-caption text-muted-foreground">Un signo que no se tomó no se exige, pero hace falta al menos uno después del descanso.</p>
        <span class="text-label text-muted-foreground">Avisar «Rotar ahora» y la salida a SAMU a</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="A quién avisar">
          @for (target of notifyOrder; track target) {
            <button app-choice-chip [disabled]="!$canManage()" [selected]="$notify().includes(target)" (click)="toggleNotify(target)">{{ notifyLabel(target) }}</button>
          }
        </div>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body">Encargado de rehabilitación con celular</span>
          <app-toggle ariaLabel="Encargado de rehabilitación con celular" [disabled]="!$canManage()" [checked]="$leadEnabled()" (changed)="$leadEnabled.set($event)" />
        </div>
        @if (rehab.updatedAt) {
          <p class="text-caption text-muted-foreground">Guardado {{ updated(rehab.updatedAt) }}{{ rehab.updatedBy?.name ? ' por ' + rehab.updatedBy?.name : '' }}.</p>
        }
        @if ($rehabError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        @if ($canManage()) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy() === 'rehab'" [disabled]="!!$busy()" (click)="saveRehab(rehab)"><app-icon name="save" [size]="20" />Guardar rehabilitación</button>
        }
      </section>
    } @else if ($loadError()) {
      <app-notice variant="warning">No se pudieron cargar los ajustes de rehabilitación.</app-notice>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }

    <!-- Apoyo al voluntario -->
    @if ($wellbeing(); as wellbeing) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="rh-wellbeing">
        <app-section-label id="rh-wellbeing">Apoyo al voluntario</app-section-label>
        <p class="text-body text-muted-foreground">
          Después de una emergencia de alto impacto, quien estuvo a cargo ofrece contención privada. Nadie ve quién respondió ni qué respondió: solo el contacto de apoyo, si la persona pide conversar.
        </p>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body font-bold">Ofrecer contención después de una emergencia difícil</span>
          <app-toggle ariaLabel="Ofrecer contención" [disabled]="!$canManage()" [checked]="$wbEnabled()" (changed)="$wbEnabled.set($event)" />
        </div>
        <span class="text-label text-muted-foreground">Cuenta sola como de alto impacto si hubo</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Criterios automáticos">
          @for (reason of automaticReasons; track reason) {
            <button app-choice-chip [disabled]="!$canManage()" [selected]="$criteria().includes(reason)" (click)="toggleCriteria(reason)">{{ reasonLabel(reason) }}</button>
          }
        </div>
        <p class="text-caption text-muted-foreground">Un niño o niña afectado y otros motivos los marca a mano quien está a cargo o el capitán.</p>
        <span class="text-label text-muted-foreground">A quién se ofrece</span>
        <app-segmented label="A quién se ofrece" [options]="recipientOptions" [value]="$recipients()" (valueChange)="$canManage() && $recipients.set($event)" />
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Plazo para ofrecerla (días)" for="wb-days" hint="De 1 a 14, desde el cierre operativo.">
            <input app-input mono id="wb-days" inputmode="numeric" enterkeyhint="next" [disabled]="!$canManage()" [value]="$days()" (input)="$days.set($any($event.target).value)" />
          </app-field>
          <div class="flex items-center justify-between gap-3 self-center">
            <span class="text-body">También en simulacros</span>
            <app-toggle ariaLabel="También en simulacros" [disabled]="!$canManage()" [checked]="$drills()" (changed)="$drills.set($event)" />
          </div>
        </div>
        <app-field label="Mensaje del cuerpo" for="wb-message" [hint]="'Lo recibe cada voluntario. Sin la clave, la dirección ni el número de la emergencia. Hasta ' + limits.message + ' caracteres.'">
          <textarea app-input id="wb-message" rows="4" [attr.maxlength]="limits.message" [disabled]="!$canManage()" [value]="$message()" (input)="$message.set($any($event.target).value)"></textarea>
        </app-field>
        <details class="flex flex-col gap-3">
          <summary class="text-body min-h-touch flex cursor-pointer items-center font-bold">Un mensaje distinto por motivo (opcional)</summary>
          @for (reason of reasonOrder; track reason) {
            <app-field [label]="reasonLabel(reason)" [for]="'wb-msg-' + reason" hint="Vacío: se usa el mensaje del cuerpo.">
              <textarea app-input [id]="'wb-msg-' + reason" rows="2" [attr.maxlength]="limits.message" [disabled]="!$canManage()" [value]="$byReason()[reason] ?? ''" (input)="patchReason(reason, $any($event.target).value)"></textarea>
            </app-field>
          }
        </details>
        <app-field label="Sesión de contención (opcional)" for="wb-session" hint="Por ejemplo: el martes a las 20:00 en el cuartel general.">
          <input app-input id="wb-session" [attr.maxlength]="limits.session" enterkeyhint="next" [disabled]="!$canManage()" [value]="$session()" (input)="$session.set($any($event.target).value)" />
        </app-field>
        <div class="grid gap-3 sm:grid-cols-2">
          <app-field label="Contacto de apoyo (nombre visible)" for="wb-support" hint="Por ejemplo: Ps. Andrea Rojas, en convenio.">
            <input app-input id="wb-support" [attr.maxlength]="limits.supportName" enterkeyhint="next" [disabled]="!$canManage()" [value]="$supportName()" (input)="$supportName.set($any($event.target).value)" />
          </app-field>
          <app-field label="Teléfono o WhatsApp" for="wb-phone" hint="Con +56, opcional.">
            <input app-input mono id="wb-phone" type="tel" inputmode="tel" enterkeyhint="done" [disabled]="!$canManage()" [value]="$supportPhone()" (input)="$supportPhone.set($any($event.target).value)" />
          </app-field>
        </div>
        <p class="text-caption text-muted-foreground">Quien atiende las solicitudes necesita un cargo con el permiso «Contacto de apoyo» (Administración › Cargos). Ningún cargo lo trae por defecto.</p>
        @if (wellbeing.updatedAt) {
          <p class="text-caption text-muted-foreground">Guardado {{ updated(wellbeing.updatedAt) }}{{ wellbeing.updatedBy?.name ? ' por ' + wellbeing.updatedBy?.name : '' }}.</p>
        }
        @if ($wbError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        @if ($canManage()) {
          <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy() === 'wellbeing'" [disabled]="!!$busy()" (click)="saveWellbeing(wellbeing)"><app-icon name="save" [size]="20" />Guardar apoyo al voluntario</button>
        }
      </section>
    } @else if ($loadError()) {
      <app-notice variant="warning">No se pudieron cargar los ajustes de apoyo al voluntario.</app-notice>
    }

    <p class="text-caption text-muted-foreground col-span-full">
      Los cambios valen para las emergencias nuevas: cada emergencia guarda los ajustes con que empezó. Fijo para todos los cuerpos: la central ve solo el estado, nunca los signos; después del cierre, los signos los ven la persona y
      quien cuida la salud del cuerpo; los indicadores no muestran cifras bajo 3.
    </p>
  `,
})
export class ResponderHealthAdminComponent {
  readonly #api = inject(ResponderHealthApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  protected readonly rangeFields = RANGE_FIELDS;
  protected readonly ruleFields = RULE_FIELDS;
  protected readonly notifyOrder = NOTIFY_ORDER;
  protected readonly automaticReasons = AUTOMATIC_REASONS;
  protected readonly reasonOrder = HIGH_IMPACT_ORDER;
  protected readonly limits = WELLBEING_LIMITS;
  protected readonly recipientOptions: SegmentedOption<WellbeingRecipients>[] = [
    { value: 'ALL_ATTENDANCE', label: RECIPIENTS_LABELS.ALL_ATTENDANCE },
    { value: 'IN_ZONE', label: RECIPIENTS_LABELS.IN_ZONE },
  ];

  protected readonly $canManage = computed(() => this.#whoami.$permissions().has(PERMISSIONS.TENANT_SETTINGS.MANAGE));
  protected readonly $loadError = signal(false);
  protected readonly $busy = signal<'rehab' | 'wellbeing' | null>(null);

  protected readonly $rehab = signal<RehabSettings | null>(null);
  protected readonly $rehabEnabled = signal(false);
  protected readonly $form = signal<RehabForm>({} as RehabForm);
  protected readonly $notify = signal<readonly RehabNotifyTarget[]>([]);
  protected readonly $leadEnabled = signal(true);
  protected readonly $rehabError = signal<string | null>(null);

  protected readonly $wellbeing = signal<WellbeingSettings | null>(null);
  protected readonly $wbEnabled = signal(false);
  protected readonly $criteria = signal<readonly HighImpactReason[]>([]);
  protected readonly $recipients = signal<WellbeingRecipients>('ALL_ATTENDANCE');
  protected readonly $drills = signal(false);
  protected readonly $days = signal('7');
  protected readonly $message = signal('');
  protected readonly $byReason = signal<Readonly<Partial<Record<HighImpactReason, string>>>>({});
  protected readonly $session = signal('');
  protected readonly $supportName = signal('');
  protected readonly $supportPhone = signal('');
  protected readonly $wbError = signal<string | null>(null);

  constructor() {
    this.#loadRehab();
    this.#loadWellbeing();
  }

  protected rangeHint(key: RangeKey) {
    const [min, max] = REHAB_SETTING_RANGES[key];
    const text = (value: number) => String(value).replace('.', ',');
    return `De ${text(min)} a ${text(max)}.`;
  }
  protected notifyLabel(target: RehabNotifyTarget) {
    return NOTIFY_TARGET_LABELS[target];
  }
  protected reasonLabel(reason: HighImpactReason) {
    return HIGH_IMPACT_REASON_LABELS[reason];
  }
  protected updated(iso: string) {
    return new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }
  protected patch(key: RangeKey, value: string) {
    this.$form.update((form) => ({ ...form, [key]: value }));
  }
  protected patchReason(reason: HighImpactReason, value: string) {
    this.$byReason.update((map) => ({ ...map, [reason]: value }));
  }
  protected toggleNotify(target: RehabNotifyTarget) {
    this.$notify.update((list) => (list.includes(target) ? list.filter((item) => item !== target) : NOTIFY_ORDER.filter((item) => item === target || list.includes(item))));
  }
  protected toggleCriteria(reason: HighImpactReason) {
    this.$criteria.update((list) => (list.includes(reason) ? list.filter((item) => item !== reason) : AUTOMATIC_REASONS.filter((item) => item === reason || list.includes(item))));
  }

  protected saveRehab(current: RehabSettings) {
    const values: Partial<Record<RangeKey, number>> = {};
    for (const field of [...RANGE_FIELDS, ...RULE_FIELDS]) {
      const value = Number(this.$form()[field.key].trim().replace(',', '.'));
      const [min, max] = REHAB_SETTING_RANGES[field.key];
      if (!Number.isFinite(value) || value < min || value > max || (!field.decimal && !Number.isInteger(value))) return this.$rehabError.set(`«${field.label}» va ${this.rangeHint(field.key).toLowerCase().replace(/\.$/, '')}.`);
      values[field.key] = value;
    }
    if (values.warnBeforeMinutes! >= values.workLimitMinutes!) return this.$rehabError.set('«Avisar antes» tiene que ser menor que el límite de trabajo continuo.');
    if (values.diastolicBelow! >= values.systolicBelow!) return this.$rehabError.set('La diastólica tiene que ser menor que la sistólica.');
    if (!this.$notify().length) return this.$rehabError.set('Elige al menos a quién avisar «Rotar ahora».');
    this.$rehabError.set(null);
    this.$busy.set('rehab');
    this.#api
      .saveRehabSettings({
        version: current.version,
        enabled: this.$rehabEnabled(),
        workLimitMinutes: values.workLimitMinutes!,
        warnBeforeMinutes: values.warnBeforeMinutes!,
        cylindersBeforeRehab: values.cylindersBeforeRehab!,
        minRestMinutes: values.minRestMinutes!,
        returnRule: { pulseBelow: values.pulseBelow!, temperatureBelowC: values.temperatureBelowC!, systolicBelow: values.systolicBelow!, diastolicBelow: values.diastolicBelow!, spo2AtLeast: values.spo2AtLeast! },
        rotateNotify: [...this.$notify()],
        rehabLeadEnabled: this.$leadEnabled(),
      })
      .subscribe({
        next: (saved) => {
          this.$busy.set(null);
          this.#applyRehab(saved);
          this.#toast.show(saved.enabled ? 'Guardado. La rehabilitación vale desde la próxima emergencia.' : 'Guardado.', 'success');
        },
        error: (error: unknown) => {
          this.$busy.set(null);
          const { code, status, details } = readApiError(error);
          if (code === 'STALE_REHAB_SETTINGS') {
            this.#toast.show('Alguien cambió estos ajustes recién. Cargamos lo vigente: revisa y vuelve a guardar.', 'warning');
            const current = details['current'] as RehabSettings | undefined;
            return current ? this.#applyRehab(current) : this.#loadRehab();
          }
          this.$rehabError.set(status === 400 ? 'Revisa los valores: alguno está fuera de rango.' : status === 0 ? 'No hay conexión. Intenta de nuevo.' : 'No se pudo guardar.');
        },
      });
  }

  protected saveWellbeing(current: WellbeingSettings) {
    const days = Number(this.$days());
    const [minDays, maxDays] = WELLBEING_LIMITS.offerWindowDays;
    if (!Number.isInteger(days) || days < minDays || days > maxDays) return this.$wbError.set('El plazo va de 1 a 14 días.');
    if (!this.$message().trim()) return this.$wbError.set('Escribe el mensaje del cuerpo.');
    const phone = this.$supportPhone().trim();
    if (phone && !/^\+?[0-9 ]{8,30}$/.test(phone)) return this.$wbError.set('El teléfono lleva solo números y espacios, con + opcional.');
    const byReason = Object.fromEntries(Object.entries(this.$byReason()).filter(([, text]) => !!text?.trim()).map(([reason, text]) => [reason, text!.trim()]));
    this.$wbError.set(null);
    this.$busy.set('wellbeing');
    this.#api
      .saveWellbeingSettings({
        version: current.version,
        enabled: this.$wbEnabled(),
        criteria: [...this.$criteria()],
        recipients: this.$recipients(),
        includeDrills: this.$drills(),
        offerWindowDays: days,
        messageText: this.$message().trim(),
        messagesByReason: byReason,
        sessionText: this.$session().trim() || null,
        supportName: this.$supportName().trim() || null,
        supportPhone: phone || null,
      })
      .subscribe({
        next: (saved) => {
          this.$busy.set(null);
          this.#applyWellbeing(saved);
          this.#toast.show(saved.enabled ? 'Guardado. El apoyo al voluntario vale desde la próxima emergencia.' : 'Guardado.', 'success');
        },
        error: (error: unknown) => {
          this.$busy.set(null);
          const { code, status, details } = readApiError(error);
          if (code === 'STALE_WELLBEING_SETTINGS') {
            this.#toast.show('Alguien cambió estos ajustes recién. Cargamos lo vigente: revisa y vuelve a guardar.', 'warning');
            const current = details['current'] as WellbeingSettings | undefined;
            return current ? this.#applyWellbeing(current) : this.#loadWellbeing();
          }
          this.$wbError.set(status === 400 ? 'Revisa los textos: alguno es muy largo o está vacío.' : status === 0 ? 'No hay conexión. Intenta de nuevo.' : 'No se pudo guardar.');
        },
      });
  }

  #loadRehab() {
    this.#api.rehabSettings().subscribe({ next: (settings) => this.#applyRehab(settings), error: () => this.$loadError.set(true) });
  }

  #loadWellbeing() {
    this.#api.wellbeingSettings().subscribe({ next: (settings) => this.#applyWellbeing(settings), error: () => this.$loadError.set(true) });
  }

  #applyRehab(settings: RehabSettings) {
    this.$rehab.set(settings);
    this.$rehabEnabled.set(settings.enabled);
    const text = (value: number) => String(value).replace('.', ',');
    this.$form.set({
      workLimitMinutes: text(settings.workLimitMinutes),
      warnBeforeMinutes: text(settings.warnBeforeMinutes),
      cylindersBeforeRehab: text(settings.cylindersBeforeRehab),
      minRestMinutes: text(settings.minRestMinutes),
      pulseBelow: text(settings.returnRule.pulseBelow),
      temperatureBelowC: text(settings.returnRule.temperatureBelowC),
      systolicBelow: text(settings.returnRule.systolicBelow),
      diastolicBelow: text(settings.returnRule.diastolicBelow),
      spo2AtLeast: text(settings.returnRule.spo2AtLeast),
    });
    this.$notify.set(settings.rotateNotify);
    this.$leadEnabled.set(settings.rehabLeadEnabled);
  }

  #applyWellbeing(settings: WellbeingSettings) {
    this.$wellbeing.set(settings);
    this.$wbEnabled.set(settings.enabled);
    this.$criteria.set(settings.criteria);
    this.$recipients.set(settings.recipients);
    this.$drills.set(settings.includeDrills);
    this.$days.set(String(settings.offerWindowDays));
    this.$message.set(settings.messageText);
    this.$byReason.set(settings.messagesByReason as Partial<Record<HighImpactReason, string>>);
    this.$session.set(settings.sessionText ?? '');
    this.$supportName.set(settings.supportName ?? '');
    this.$supportPhone.set(settings.supportPhone ?? '');
  }
}
