import { ContingencySettingsSectionComponent } from './contingency-settings-section.component';
import { BreathingSettingsSectionComponent } from './breathing-settings-section.component';
import { CommandSettingsSectionComponent } from './command-settings-section.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { readApiError } from 'src/app/core/utils';
import { AlarmTone, AlarmToneService, TONE_NAMES, TONES } from 'src/app/core/services/alarm-tone';
import { NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { CrewPreferenceMode, TemplateImportMode, VehicleLogSignerPolicy } from 'src/app/core/api/operations/models';
import {
  ButtonComponent,
  ChipComponent,
  ChipVariant,
  ChoiceChipComponent,
  CodeComponent,
  DATA_TABLE,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  OptionCardComponent,
  RadioComponent,
  SectionLabelComponent,
  ToggleComponent,
  SelectComponent,
  SkeletonComponent,
  ConfirmService,
  ToastService,
  TplSetupWizardComponent,
} from 'src/ui';
import {
  IncidentCodesService,
  IncidentPriority,
  IncidentTypeDto,
  nextSetupStep,
  NO_MINIMUM_POLICY_LABELS,
  NoMinimumResourcesPolicy,
  previousSetupStep,
  PRIORITY_LABELS,
  RADIO_ACTION_LABELS,
  RadioCodeDto,
  SetupAccess,
  SetupProgressService,
  setupErrorMessage,
  setupStepLink,
  SpecialtiesService,
  VEHICLE_TYPE_LABELS,
  VehicleType,
  CodeTemplate,
  OnboardingService,
} from '../../data-access';
import { StepHeaderComponent, StepAssigneeComponent } from '../../ui';

const COUNT = [Validators.min(0), Validators.max(9)];
const PRIORITY_CHIP: Record<IncidentPriority, ChipVariant> = { LIFE_THREAT: 'critical', HIGH: 'warning', MEDIUM: 'info', LOW: 'neutral' };

/** Paso 6 · Claves y tipos de emergencia (contrato 02, etapa C). El cuerpo parte con la plantilla RM; aquí se ajusta. */
@Component({
  selector: 'app-codes-step',
  templateUrl: './codes-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StepAssigneeComponent,ContingencySettingsSectionComponent, 
    BreathingSettingsSectionComponent,
    CommandSettingsSectionComponent,
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink,
    TplSetupWizardComponent,
    StepHeaderComponent,
    ButtonComponent,
    IconComponent,
    ChipComponent,
    ChoiceChipComponent,
    CodeComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    NoticeComponent,
    OptionCardComponent,
    RadioComponent,
    SectionLabelComponent,
    ToggleComponent,
    SkeletonComponent,
    FormSheetComponent,
    ...DATA_TABLE,
  ],
})
export class CodesStepComponent {
  readonly #codes = inject(IncidentCodesService);
  readonly #specialties = inject(SpecialtiesService);
  readonly #progress = inject(SetupProgressService);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #fb = inject(FormBuilder).nonNullable;

  readonly priorityLabels = PRIORITY_LABELS;
  // ---------- Tonos de alarma (T-041 · contrato 13) ----------
  readonly tonesService = inject(AlarmToneService);
  readonly toneOptions = TONES;
  readonly toneNames = TONE_NAMES;
  readonly priorities = Object.keys(PRIORITY_LABELS) as IncidentPriority[];
  readonly canManage = inject(SetupAccess).canManageSettings();
  readonly backLink = setupStepLink(previousSetupStep('codes')!);
  readonly $steps = computed(() => this.#progress.steps('codes'));
  readonly $substeps = computed(() => this.#progress.substeps('codes'));
  readonly $subtitle = this.#progress.$subtitle;

  readonly data = rxResource({
    stream: () =>
      forkJoin({
        types: this.#codes.incidentTypes(),
        radioCodes: this.#codes.radioCodes(),
        // Contrato 16: sin el catálogo, las claves se editan igual (sin tocar las especialidades).
        specialties: this.#specialties.list().pipe(catchError(() => of([]))),
      }),
  });
  readonly $specialtyCatalog = computed(() => this.data.value()?.specialties ?? []);
  readonly $types = computed(() => this.data.value()?.types ?? []);
  readonly $radioCodes = computed(() => this.data.value()?.radioCodes ?? []);
  readonly $expanded = signal(new Set<string>());
  readonly $summary = computed(() => {
    const count = (types: IncidentTypeDto[]): number => types.reduce((n, t) => n + 1 + count(t.children), 0);
    return `${count(this.$types())} claves y ${this.$radioCodes().length} claves operativas · puedes volver a este paso cuando quieras`;
  });

  // ---------- Clave sin material mínimo (contrato 06, seguimiento) ----------
  readonly policies = Object.keys(NO_MINIMUM_POLICY_LABELS) as NoMinimumResourcesPolicy[];
  readonly policyLabels = NO_MINIMUM_POLICY_LABELS;
  readonly settings = rxResource({ stream: () => this.#codes.settings() });
  readonly $savingPolicy = signal(false);

  setPolicy(policy: NoMinimumResourcesPolicy) {
    if (!this.canManage || !this.settings.hasValue() || policy === this.settings.value().noMinimumResourcesPolicy) return;
    this.$savingPolicy.set(true);
    this.#codes.updateNoMinimumResourcesPolicy(policy).subscribe({
      next: (saved) => {
        this.$savingPolicy.set(false);
        this.settings.set(saved);
        this.#toast.show('Guardado. Se aplica en la siguiente emergencia.');
      },
      error: (error) => {
        this.$savingPolicy.set(false);
        this.settings.reload();
        this.#toast.show(setupErrorMessage(error, 'No pudimos guardar la opción. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  // ---------- Alarma a los voluntarios (contrato 08) ----------
  readonly preAlertPriorities = [
    { value: 'LIFE_THREAT' as const, label: 'Solo riesgo de vida' },
    { value: 'HIGH' as const, label: 'Alta y riesgo de vida' },
  ];

  /** Cambio de guardia, «Voy directo al lugar» y preaviso automático: se guardan al cambiar. */
  /** Sugerencias de carros: preferir los que tienen maquinista en el cuartel (contrato 09). */
  readonly crewModes: { value: CrewPreferenceMode; heading: string; description: string }[] = [
    { value: 'ALWAYS', heading: 'Siempre primero', description: 'Se sugieren primero los carros con maquinista en el cuartel, aunque estén más lejos.' },
    { value: 'WITHIN_DISTANCE', heading: 'Si no están mucho más lejos', description: 'Primero los que tienen maquinista, solo si están cerca del más cercano.' },
    { value: 'NEVER', heading: 'Solo por distancia', description: 'Se sugiere el carro más cercano, tenga o no maquinista en el cuartel.' },
  ];

  /** Contrato 10, decisión 3: quién firma el cierre en la tablet del carro (la central cierra sin firma). */
  readonly signerPolicies: { value: VehicleLogSignerPolicy; heading: string; description: string }[] = [
    { value: 'CREW_PIN', heading: 'Un tripulante, con su PIN', description: 'Firma cualquiera que haya ido en el carro. Recomendado.' },
    { value: 'DRIVER_PIN', heading: 'Un maquinista, con su PIN', description: 'Solo un maquinista habilitado para ese carro.' },
    { value: 'CREW_NO_PIN', heading: 'Un tripulante, sin PIN', description: 'Mientras se capacita a quienes les cuesta más. Queda quién firmó, sin verificar.' },
  ];

  saveCrewPreference(input: { mode?: CrewPreferenceMode; maxExtraKm?: number }) {
    if (input.maxExtraKm !== undefined && !(Number.isInteger(input.maxExtraKm) && input.maxExtraKm >= 1 && input.maxExtraKm <= 50)) {
      this.#toast.show('Escribe los km como un número entre 1 y 50.', 'warning');
      return;
    }
    this.saveAlertSetting({ crewPreference: input }, 'Guardado. Se aplica en la siguiente emergencia.');
  }

  /** Escuchar un ciclo del tono. */
  listen(tone: AlarmTone) {
    void this.tonesService.play(tone, { repeat: false });
  }

  /** El tono de una prioridad en los ajustes del cuerpo. */
  saveAlarmTone(priority: IncidentPriority, tone: AlarmTone) {
    this.saveAlertSetting({ alarmTones: { [priority]: tone } }, `Tono de ${PRIORITY_LABELS[priority].toLowerCase()}: ${TONE_NAMES[tone]}.`);
  }

  /** En la tabla: «Tono: Sirena» o «Tono: Sirena (heredado)», cuando no sale de la prioridad. */
  toneOf(type: IncidentTypeDto): string {
    return `Tono: ${TONE_NAMES[type.effectiveAlarmTone]}${type.alarmToneSource === 'PARENT' ? ' (heredado)' : ''}`;
  }

  /** «Sirena, de la clave padre» o «Tres pitidos, según la prioridad»: lo que suena si la clave no tiene tono propio. */
  inheritedTone(type: IncidentTypeDto): string {
    if (type.alarmToneSource === 'TYPE') return 'de la clave padre o, si no tiene, de la prioridad';
    return `${TONE_NAMES[type.effectiveAlarmTone]}, ${type.alarmToneSource === 'PARENT' ? 'de la clave padre' : 'según la prioridad'}`;
  }

  /** Teléfono de «Llamar a la central» (contrato 14): vacío lo borra. El backend lo deja en E.164 o responde 400. */
  saveDispatchPhone(value: string) {
    const phone = value.trim();
    if (phone === (this.settings.value()?.dispatchCenterPhone ?? '')) return;
    this.saveAlertSetting(
      { dispatchCenterPhone: phone || null },
      phone ? 'Teléfono guardado. Aparece en «Llamar a la central».' : 'Teléfono borrado. «Llamar a la central» ya no aparece.',
      'Ese teléfono no es válido. Escríbelo como +56 2 2345 6789.',
    );
  }

  /** Plazo de borrado de las fichas de búsqueda (contrato 23): de 1 a 365 días desde el cierre. */
  saveRetention(value: string) {
    const days = Number(value);
    if (days === this.settings.value()?.searchSensitiveRetentionDays) return;
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      this.#toast.show('Usa un número de días entre 1 y 365.', 'warning');
      this.settings.reload();
      return;
    }
    this.saveAlertSetting(
      { searchSensitiveRetentionDays: days },
      `Guardado. Los datos de las personas buscadas se borran ${days} ${days === 1 ? 'día' : 'días'} después de cerrar la búsqueda.`,
    );
  }

  /** Relevo en búsquedas (contrato 38): cada cuántas horas en terreno, de 1 a 12. Se congela en cada búsqueda. */
  saveShift(value: string) {
    const hours = Number(value);
    const minutes = Math.round(hours * 60);
    if (minutes === this.settings.value()?.searchShiftMinutes) return;
    if (!Number.isFinite(hours) || minutes < 60 || minutes > 720) {
      this.#toast.show('Usa entre 1 y 12 horas.', 'warning');
      this.settings.reload();
      return;
    }
    this.saveAlertSetting({ searchShiftMinutes: minutes }, `Guardado. En las búsquedas nuevas, le toca relevo a quien lleve ${hours.toLocaleString('es-CL')} ${hours === 1 ? 'hora' : 'horas'} en terreno.`);
  }

  /** Avisos 1-x sugeridos a la central con un hallazgo (contrato 26), con vida y sin vida. */
  saveFindingNotifications(kind: 'alive' | 'deceased', value: string) {
    const current = this.settings.value()?.searchFindingNotifications;
    if (!current) return;
    const codes = value.split(',').map((code) => code.trim()).filter(Boolean);
    if (codes.join(',') === current[kind].join(',')) return;
    this.saveAlertSetting(
      { searchFindingNotifications: { ...current, [kind]: codes } },
      `Guardado. Con un hallazgo ${kind === 'alive' ? 'con vida' : 'sin vida'} se sugiere: ${codes.join(', ') || 'ningún aviso'}.`,
      'Alguna clave no existe en tu cuerpo. Usa claves 1-x, como 1-2.',
    );
  }

  saveAlertSetting(input: Parameters<IncidentCodesService['updateSettings']>[0], message = 'Guardado. Se aplica en la siguiente alarma.', invalidMessage?: string) {
    if (!this.canManage || !this.settings.hasValue()) return;
    if (input.shiftChangeTime !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.shiftChangeTime)) {
      this.#toast.show('Escribe la hora como 08:00.', 'warning');
      return;
    }
    this.$savingPolicy.set(true);
    this.#codes.updateSettings(input).subscribe({
      next: (saved) => {
        this.$savingPolicy.set(false);
        this.settings.set(saved);
        this.#toast.show(message);
      },
      error: (error) => {
        this.$savingPolicy.set(false);
        this.settings.reload();
        const invalid = invalidMessage && readApiError(error).status === 400;
        this.#toast.show(invalid ? invalidMessage : setupErrorMessage(error, 'No pudimos guardar el cambio. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  /** «2× Bomba · 1× Portaescala». */
  minimumOf(type: IncidentTypeDto): string {
    return type.minimumResources.map((r) => `${r.count}× ${VEHICLE_TYPE_LABELS[r.vehicleType]}`).join(' · ') || 'Sin definir';
  }

  /** Qué hace el sistema con la clave; sin acción, solo se registra en la bitácora. */
  actionOf(radio: RadioCodeDto): string {
    return radio.action ? (RADIO_ACTION_LABELS[radio.action] ?? radio.action) : 'Solo queda en la bitácora';
  }

  // ---------- Plantillas por región (T-157, contrato 67) ----------
  readonly #onboarding = inject(OnboardingService);
  readonly templates = rxResource({ stream: () => this.#onboarding.templates() });
  readonly $currentTemplate = computed(() => this.templates.value()?.find((t) => t.current) ?? null);
  readonly $applying = signal<string | null>(null);
  /** Al cancelar, se vuelven a dibujar las opciones para que quede marcada la plantilla en uso. */
  readonly $templatesDrawn = signal(0);

  templateDetail(template: CodeTemplate): string {
    return `${template.radioCodesCount} claves radiales · ${template.typesCount} tipos de emergencia`;
  }

  /** Cambiar de plantilla reemplaza las claves sin usar; con emergencias reales, solo se agregan las que faltan. */
  async chooseTemplate(template: CodeTemplate) {
    if (template.current || this.$applying()) return;
    const confirmed = await this.#confirm.ask({
      title: `Usar la plantilla «${template.name}»`,
      message: 'Las claves que no se han usado se cambian por las de esta plantilla. Puedes ajustarlas después.',
      confirmText: 'Usar esta plantilla',
    });
    if (!confirmed) return this.$templatesDrawn.update((n) => n + 1);
    this.#applyTemplate(template, 'REPLACE');
  }

  #applyTemplate(template: CodeTemplate, mode: TemplateImportMode) {
    this.$applying.set(template.code);
    this.#onboarding.applyTemplate(template.code, mode).subscribe({
      next: ({ created, archived }) => {
        this.$applying.set(null);
        const parts = [created ? `${created} ${created === 1 ? 'clave nueva' : 'claves nuevas'}` : '', archived ? `${archived} ${archived === 1 ? 'archivada' : 'archivadas'}` : ''].filter(Boolean);
        this.#toast.show(`Plantilla «${template.name}» lista${parts.length ? `: ${parts.join(' y ')}` : ''}.`);
        this.templates.reload();
        this.data.reload();
      },
      error: async (error) => {
        this.$applying.set(null);
        const { code, details } = readApiError(error);
        if (code === 'TEMPLATE_REPLACE_NOT_ALLOWED') {
          const real = Number(details['realIncidents'] ?? 0);
          const add = await this.#confirm.ask({
            title: 'No se pueden cambiar las claves',
            message: `El cuerpo ya tiene ${real === 1 ? '1 emergencia real' : `${real} emergencias reales`} con sus claves. Puedes agregar las claves de «${template.name}» que falten, sin quitar ninguna.`,
            confirmText: 'Agregar las que faltan',
          });
          if (add) this.#applyTemplate(template, 'ADD_MISSING');
          else this.$templatesDrawn.update((n) => n + 1);
          return;
        }
        this.$templatesDrawn.update((n) => n + 1);
        this.#toast.show(code === 'TEMPLATE_NOT_FOUND' ? 'Esa plantilla ya no existe. Actualizamos la lista.' : setupErrorMessage(error, 'No pudimos aplicar la plantilla. Inténtalo de nuevo.'), 'error');
        this.templates.reload();
      },
    });
  }

  readonly $restoring = signal(false);

  async restoreTemplate() {
    const name = this.$currentTemplate()?.name ?? 'Región Metropolitana';
    const confirmed = await this.#confirm.ask({
      title: `Restaurar la plantilla «${name}»`,
      message: 'Se agregan las claves de la plantilla que falten, también las que archivaste. Lo que editaste no cambia.',
      confirmText: 'Restaurar',
    });
    if (!confirmed) return;
    this.$restoring.set(true);
    const current = this.$currentTemplate();
    (current ? this.#onboarding.applyTemplate(current.code, 'ADD_MISSING') : this.#codes.restoreTemplate()).subscribe({
      next: ({ created }) => {
        this.$restoring.set(false);
        this.#toast.show(created ? `Se agregaron ${created} ${created === 1 ? 'clave' : 'claves'} de la plantilla.` : 'No faltaba ninguna clave de la plantilla.');
        this.data.reload();
      },
      error: (error) => {
        this.$restoring.set(false);
        this.#toast.show(setupErrorMessage(error, 'No pudimos restaurar la plantilla. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  priorityChipOf(type: IncidentTypeDto): ChipVariant {
    return PRIORITY_CHIP[type.priority];
  }

  priorityLabelOf(type: IncidentTypeDto): string {
    return PRIORITY_LABELS[type.priority];
  }

  toggle(typeId: string) {
    this.$expanded.update((set) => {
      const next = new Set(set);
      if (next.has(typeId)) next.delete(typeId);
      else next.add(typeId);
      return next;
    });
  }

  // ---------- Tipo de emergencia ----------
  readonly $typeSheet = signal<IncidentTypeDto | null>(null);
  readonly $error = signal<string | null>(null);
  readonly $saving = signal(false);
  readonly typeForm = this.#fb.group({
    code: ['', [Validators.required, Validators.maxLength(20)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    priority: ['MEDIUM' as IncidentPriority],
    /** '' = hereda de la clave padre o de la prioridad. */
    alarmTone: ['' as AlarmTone | ''],
    autoNotifications: [''],
    callerInstructions: [''],
    /** Primeras medidas propias (contrato 18), una por línea; se usa con `$firstActionsMode` en OWN. */
    firstActions: [''],
    /** Búsqueda de personas (contrato 23): la central pide la ficha de la persona al crear la emergencia. */
    isSearch: [false],
    // Material mínimo: cantidad por tipo de carro (0 = no se pide).
    minimum: this.#fb.group({
      PUMP: [0, COUNT],
      LADDER: [0, COUNT],
      RESCUE: [0, COUNT],
      TANKER: [0, COUNT],
      COMMAND: [0, COUNT],
      SPECIALTY: [0, COUNT],
    } satisfies Record<VehicleType, unknown>),
  });
  readonly vehicleTypes = Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[];
  readonly vehicleTypeLabels = VEHICLE_TYPE_LABELS;

  // ---------- Especialidades necesarias (contrato 16): heredar del padre, ninguna o las suyas ----------
  readonly $requiredMode = signal<'INHERIT' | 'NONE' | 'OWN'>('INHERIT');
  readonly $requiredIds = signal<string[]>([]);

  /** «Necesita: Rescate, HazMat» (o «Necesita: Rescate · de la clave padre»). */
  requiredOf(type: IncidentTypeDto): string | null {
    if (!type.requiredSpecialties.length) return null;
    const names = type.requiredSpecialties.map((s) => s.name).join(', ');
    return `Necesita: ${names}${type.requiredSpecialties.some((s) => s.inherited) ? ' · de la clave padre' : ''}`;
  }

  /** Lo que heredaría: lo resuelto del padre. */
  inheritedRequired(type: IncidentTypeDto): string {
    const parent = type.parentId ? this.#findType(type.parentId) : null;
    const names = parent?.requiredSpecialties.map((s) => s.name).join(', ');
    return names || 'ninguna';
  }

  toggleRequired(id: string) {
    this.$requiredIds.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  #findType(id: string, nodes: readonly IncidentTypeDto[] = this.data.value()?.types ?? []): IncidentTypeDto | null {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = this.#findType(id, node.children);
      if (found) return found;
    }
    return null;
  }

  /** `null` hereda, `[]` ninguna, una lista las suyas; `undefined` si no cambió. */
  #requiredInput(type: IncidentTypeDto): string[] | null | undefined {
    const mode = this.$requiredMode();
    const value = mode === 'INHERIT' ? null : mode === 'NONE' ? [] : this.$requiredIds();
    const before = type.requiredSpecialtyIds;
    const same = value === null ? before === null : before !== null && value.length === before.length && value.every((id) => before.includes(id));
    return same ? undefined : value;
  }

  // ---------- Primeras medidas (contrato 18): heredar, ninguna o las suyas, como las especialidades ----------
  readonly $firstActionsMode = signal<'INHERIT' | 'NONE' | 'OWN'>('INHERIT');

  /** «7 primeras medidas» o «7 primeras medidas · de la clave padre». */
  firstActionsOf(type: IncidentTypeDto): string | null {
    const count = type.effectiveFirstActions.length;
    if (!count) return null;
    return `${count} ${count === 1 ? 'primera medida' : 'primeras medidas'}${type.firstActionsSource === 'PARENT' ? ' · de la clave padre' : ''}`;
  }

  /** Lo que heredaría: las del padre, ya resueltas. */
  inheritedFirstActions(type: IncidentTypeDto): readonly string[] {
    const parent = type.parentId ? this.#findType(type.parentId) : null;
    return parent?.effectiveFirstActions ?? [];
  }

  /** `null` hereda, `[]` ninguna, una lista las suyas; `undefined` si no cambió. */
  #firstActionsInput(type: IncidentTypeDto, text: string): string[] | null | undefined {
    const mode = this.$firstActionsMode();
    const value = mode === 'INHERIT' ? null : mode === 'NONE' ? [] : text.split('\n').map((s) => s.trim()).filter(Boolean);
    const before = type.firstActions;
    const same = value === null ? before === null : before !== null && value.length === before.length && value.every((action, i) => action === before[i]);
    return same ? undefined : value;
  }

  // ---------- Instrucciones para quien llama (contrato 19): heredar, ninguna o las suyas ----------
  readonly $callerMode = signal<'INHERIT' | 'NONE' | 'OWN'>('INHERIT');

  /** Las del padre, ya resueltas: las que se usan al heredar. */
  inheritedCallerInstructions(type: IncidentTypeDto): readonly string[] {
    const parent = type.parentId ? this.#findType(type.parentId) : null;
    return parent?.effectiveCallerInstructions ?? [];
  }

  /** Solo lo que cambió: heredar, ninguna o la lista propia (una por línea). */
  #callerInput(type: IncidentTypeDto, text: string): { callerInstructionsInherit?: boolean; callerInstructions?: string[] } {
    const mode = this.$callerMode();
    if (mode === 'INHERIT') return type.callerInstructionsInherit ? {} : { callerInstructionsInherit: true };
    const list = mode === 'NONE' ? [] : text.split('\n').map((s) => s.trim()).filter(Boolean);
    const before = type.callerInstructions;
    const same = !type.callerInstructionsInherit && list.length === before.length && list.every((line, i) => line === before[i]);
    return same ? {} : { callerInstructionsInherit: false, callerInstructions: list };
  }

  openType(type: IncidentTypeDto) {
    if (!this.canManage) return;
    this.typeForm.reset({
      code: type.code,
      name: type.name,
      priority: type.priority,
      alarmTone: type.alarmTone ?? '',
      autoNotifications: type.autoNotifications.join(', '),
      callerInstructions: (type.callerInstructionsInherit ? type.effectiveCallerInstructions : type.callerInstructions).join('\n'),
      firstActions: (type.firstActions ?? type.effectiveFirstActions).join('\n'),
      isSearch: type.isSearch,
      minimum: this.#minimumCounts(type),
    });
    this.$requiredMode.set(type.requiredSpecialtyIds === null ? 'INHERIT' : type.requiredSpecialtyIds.length ? 'OWN' : 'NONE');
    this.$requiredIds.set([...(type.requiredSpecialtyIds ?? [])]);
    this.$callerMode.set(type.callerInstructionsInherit ? 'INHERIT' : type.callerInstructions.length ? 'OWN' : 'NONE');
    this.$firstActionsMode.set(type.firstActions === null ? 'INHERIT' : type.firstActions.length ? 'OWN' : 'NONE');
    this.$error.set(null);
    this.$typeSheet.set(type);
  }

  saveType() {
    const type = this.$typeSheet();
    if (!type) return;
    if (this.typeForm.invalid) return this.typeForm.markAllAsTouched();
    const raw = this.typeForm.getRawValue();
    const required = this.#requiredInput(type);
    if (this.$requiredMode() === 'OWN' && !this.$requiredIds().length) return this.$error.set('Elige al menos una especialidad, o marca «Ninguna».');
    if (this.$callerMode() === 'OWN' && !raw.callerInstructions.trim()) return this.$error.set('Escribe al menos una instrucción, o marca «Ninguna».');
    const firstActions = this.#firstActionsInput(type, raw.firstActions);
    if (this.$firstActionsMode() === 'OWN' && !raw.firstActions.trim()) return this.$error.set('Escribe al menos una primera medida, o marca «Ninguna».');
    const input = {
      code: raw.code.trim(),
      name: raw.name.trim(),
      priority: raw.priority,
      ...((raw.alarmTone || null) === type.alarmTone ? {} : { alarmTone: raw.alarmTone || null }),
      autoNotifications: raw.autoNotifications.split(',').map((s) => s.trim()).filter(Boolean),
      ...this.#callerInput(type, raw.callerInstructions),
      // Mandarlo lo marca «Editado por el cuerpo»: solo si cambió, para no perder la plantilla al editar otra cosa.
      ...(this.#sameMinimum(raw.minimum, this.#minimumCounts(type)) ? {} : { minimumResources: this.#minimumList(raw.minimum) }),
      ...(required === undefined ? {} : { requiredSpecialtyIds: required }),
      ...(firstActions === undefined ? {} : { firstActions }),
      // Como el material mínimo: mandarlo lo marca editado y la plantilla ya no lo cambia.
      ...(raw.isSearch === type.isSearch ? {} : { isSearch: raw.isSearch }),
    };
    this.$saving.set(true);
    this.#codes.updateIncidentType(type.id, input).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$typeSheet.set(null);
        this.#toast.show(`${input.code} actualizada. Se aplica en la siguiente emergencia.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(setupErrorMessage(error));
      },
    });
  }

  #minimumCounts(type: IncidentTypeDto): Record<VehicleType, number> {
    const counts = Object.fromEntries(this.vehicleTypes.map((t) => [t, 0])) as Record<VehicleType, number>;
    for (const r of type.minimumResources) counts[r.vehicleType] = r.count;
    return counts;
  }

  #minimumList(counts: Record<VehicleType, number>) {
    return this.vehicleTypes.filter((t) => Number(counts[t]) > 0).map((vehicleType) => ({ vehicleType, count: Number(counts[vehicleType]) }));
  }

  #sameMinimum(a: Record<VehicleType, number>, b: Record<VehicleType, number>): boolean {
    return this.vehicleTypes.every((t) => Number(a[t]) === Number(b[t]));
  }

  // ---------- Clave operativa ----------
  readonly $radioSheet = signal<RadioCodeDto | null>(null);
  readonly radioForm = this.#fb.group({
    code: ['', [Validators.required, Validators.maxLength(10)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
  });

  openRadio(radio: RadioCodeDto) {
    if (!this.canManage) return;
    this.radioForm.reset({ code: radio.code, name: radio.name });
    this.$error.set(null);
    this.$radioSheet.set(radio);
  }

  saveRadio() {
    const radio = this.$radioSheet();
    if (!radio) return;
    if (this.radioForm.invalid) return this.radioForm.markAllAsTouched();
    this.$saving.set(true);
    this.#codes.updateRadioCode(radio.id, this.radioForm.getRawValue()).subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$radioSheet.set(null);
        this.#toast.show(`${saved.code} actualizada.`);
        this.data.reload();
      },
      error: (error) => {
        this.$saving.set(false);
        this.$error.set(setupErrorMessage(error));
      },
    });
  }

  required(form: 'type' | 'radio', name: string): string | null {
    const control = form === 'type' ? this.typeForm.get(name) : this.radioForm.get(name);
    if (!control?.touched) return null;
    if (control.hasError('required')) return 'Este dato es obligatorio.';
    if (control.hasError('maxlength')) return 'Es demasiado largo.';
    return null;
  }

  continue() {
    this.#progress.markDone('codes');
    this.#router.navigateByUrl(setupStepLink(nextSetupStep('codes')!));
  }
}
