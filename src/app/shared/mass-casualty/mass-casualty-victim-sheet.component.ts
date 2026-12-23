import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Subscription } from 'rxjs';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  ChoiceChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SignedImageComponent,
  ToastService,
  TriageChipComponent,
  TriageColorOption,
  TriageColorPickerComponent,
} from 'src/ui';
import {
  MassCasualty,
  MassCasualtyEventInput,
  START_STEPS,
  StartQuestionKey,
  TRIAGE_COLOR_FEMININE,
  TRIAGE_COLOR_LABELS,
  TRIAGE_COLORS,
  TRIAGE_TONES,
  TriageColor,
  TriageVictim,
  TriageVictimDetail,
  victimStatusText,
} from './mass-casualty';
import { MassCasualtyApi } from './mass-casualty.api';
import { MassCasualtyStore } from './mass-casualty.store';

type Action = 'transport' | 'correct' | 'color' | 'note';
/** El hospital elegido: uno de la lista (su id) o escrito a mano. */
const OTHER = 'OTHER';
const START_ORDER = Object.keys(START_STEPS) as StartQuestionKey[];

/**
 * Una víctima para el mando, la tablet de mando y la central (contrato 68, lámina VictimasMando): trasladarla
 * (ambulancia, hospital de la lista o escrito y la hora de salida), corregir el traslado, cambiar el color o la nota,
 * todo por la cola sin señal. Con la lista completa (`full`), el detalle: las respuestas del START, el color propuesto,
 * la historia de colores y traslados y las fotos. Esa lectura queda auditada: se pide solo al abrir.
 * Mínimo de toques: al abrir para trasladar, la ambulancia queda lista para escribir y Enter registra.
 */
@Component({
  selector: 'app-mass-casualty-victim-sheet',
  imports: [
    ButtonComponent,
    ChoiceChipComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    NgTemplateOutlet,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SignedImageComponent,
    TriageChipComponent,
    TriageColorPickerComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="!!$victim()" [title]="$title()" [description]="$description()" [autofocus]="false" (dismiss)="$dismiss.emit()">
      @if ($victim(); as victim) {
        <div class="flex items-center gap-3">
          <app-triage-chip [tone]="tones[victim.color]" size="lg">{{ colorLabels[victim.color] }}</app-triage-chip>
          <span class="flex min-w-0 flex-col">
            <span class="text-body-lg font-mono font-bold">{{ victim.label }}</span>
            <span class="text-caption text-muted-foreground">{{ statusText(victim) }}</span>
          </span>
          @if ($pending()) {
            <span class="text-caption text-warning ml-auto flex items-center gap-1 font-bold"><app-icon name="cloud-off" [size]="16" />Por enviar</span>
          }
        </div>

        @if ($editable()) {
          <app-segmented label="Qué quieres hacer" [options]="$actions()" [value]="$action()" (valueChange)="choose($event)" />

          @switch ($action()) {
            @case ('transport') {
              @if (victim.color === 'BLACK') {
                <app-notice variant="info">Una víctima en negro no se traslada: queda en el lugar.</app-notice>
              } @else {
                <ng-container *ngTemplateOutlet="transportFields" />
              }
            }
            @case ('correct') {
              <ng-container *ngTemplateOutlet="transportFields" />
              <app-field label="Motivo de la corrección" for="mc-correct-reason" hint="Por ejemplo: era la M-07, no la M-12.">
                <input app-input id="mc-correct-reason" maxlength="200" autocomplete="off" enterkeyhint="done" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
              </app-field>
            }
            @case ('color') {
              <app-triage-color-picker label="Color nuevo" [options]="colorOptions" [value]="$color()" (valueChange)="$color.set($event)" />
              @if (victim.status === 'TRANSPORTED' && $color() === 'BLACK' && victim.color !== 'BLACK') {
                <p class="text-caption text-muted-foreground">El traslado ya registrado no cambia.</p>
              }
              <app-field label="Motivo" for="mc-color-reason" hint="Por ejemplo: dejó de respirar al reevaluar.">
                <input app-input id="mc-color-reason" maxlength="200" autocomplete="off" enterkeyhint="done" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
              </app-field>
            }
            @case ('note') {
              <app-field label="Nota" for="mc-note" hint="Sin nombres ni RUT. Déjala vacía para borrarla.">
                <input app-input id="mc-note" maxlength="200" autocomplete="off" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
              </app-field>
            }
          }
        } @else if (victim.color === 'BLACK' && victim.status === 'ON_SCENE') {
          <app-notice variant="info">Una víctima en negro no se traslada: queda en el lugar.</app-notice>
        }

        <ng-template #transportFields>
          <app-field label="Ambulancia" for="mc-ambulance" hint="Por ejemplo: SAMU M-12.">
            <input
              app-input
              mono
              id="mc-ambulance"
              maxlength="40"
              autocomplete="off"
              autocapitalize="characters"
              enterkeyhint="done"
              [value]="$ambulance()"
              (input)="$ambulance.set($any($event.target).value)" />
          </app-field>
          <fieldset class="flex flex-col gap-2">
            <legend class="text-body mb-2 font-bold">Hospital</legend>
            <div class="flex flex-wrap gap-2">
              @for (hospital of store.$hospitals(); track hospital.id) {
                <button app-choice-chip [selected]="$hospitalId() === hospital.id" (click)="$hospitalId.set(hospital.id)">{{ hospital.name }}</button>
              }
              <button app-choice-chip [selected]="$hospitalId() === other" (click)="$hospitalId.set(other)">
                <app-icon name="keyboard" [size]="16" />
                {{ store.$hospitals().length ? 'Otro' : 'Escribirlo' }}
              </button>
            </div>
          </fieldset>
          @if ($hospitalId() === other) {
            <app-field label="Nombre del hospital" for="mc-hospital-name" hint="Queda solo en este traslado. La lista la mantiene la administración.">
              <input app-input id="mc-hospital-name" maxlength="120" autocomplete="off" enterkeyhint="done" [value]="$hospitalName()" (input)="$hospitalName.set($any($event.target).value)" />
            </app-field>
          }
          <app-field label="Hora de salida" for="mc-departed">
            <input app-input mono id="mc-departed" type="time" enterkeyhint="done" [value]="$departed()" (input)="$departed.set($any($event.target).value)" />
          </app-field>
        </ng-template>

        <section class="flex flex-col gap-2" aria-labelledby="mc-detail-title">
          <app-section-label id="mc-detail-title">Detalle</app-section-label>
          <dl class="text-body grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt class="text-muted-foreground">Triage</dt>
            <dd>{{ clock(victim.triagedAt) }}{{ victim.triagedBy.name ? ' · ' + victim.triagedBy.name : '' }}</dd>
            @if ($area(); as area) {
              <dt class="text-muted-foreground">Área</dt>
              <dd>{{ area }}</dd>
            }
            @if (victim.note) {
              <dt class="text-muted-foreground">Nota</dt>
              <dd>{{ victim.note }}</dd>
            }
          </dl>
          @if ($loading()) {
            <p class="text-caption text-muted-foreground" role="status">Cargando las respuestas y la historia…</p>
          } @else if ($detailError()) {
            <app-notice variant="warning">No se pudo leer el detalle. Revisa la conexión y vuelve a abrir la víctima.</app-notice>
          }
          @if ($detail(); as detail) {
            @if ($answers().length) {
              <app-section-label>Respuestas del START</app-section-label>
              <ul class="text-body flex flex-col gap-1">
                @for (answer of $answers(); track answer.question) {
                  <li class="flex justify-between gap-3">
                    <span>{{ answer.question }}</span><b class="shrink-0">{{ answer.value }}</b>
                  </li>
                }
              </ul>
            }
            <p class="text-body">
              @if (detail.proposedColor) {
                El START propone <b>{{ colorLabels[detail.proposedColor] }}</b>.
                @if (detail.overridden) {
                  Se eligió <b>{{ colorLabels[detail.color] }}</b> a mano.
                }
              } @else {
                Sin color propuesto: faltan respuestas del START.
              }
            </p>
            @if (detail.colorHistory.length) {
              <app-section-label>Historia de colores</app-section-label>
              <ul class="text-body flex flex-col gap-1.5">
                @for (change of detail.colorHistory; track $index) {
                  <li class="flex items-start gap-2">
                    <span class="font-mono">{{ clock(change.at) }}</span>
                    <app-triage-chip [tone]="tones[change.color]">{{ colorLabels[change.color] }}</app-triage-chip>
                    <span class="text-muted-foreground">{{ change.by ?? 'Sin nombre' }}{{ change.reason ? ' · ' + change.reason : '' }}</span>
                  </li>
                }
              </ul>
            }
            @if (detail.photos.length) {
              <app-section-label>Fotos</app-section-label>
              <div class="flex flex-wrap gap-2">
                @for (photo of detail.photos; track photo.id) {
                  <app-signed-image class="rounded-tile size-24" [src]="photo.url" [expiresAt]="photo.urlExpiresAt" [fileId]="photo.fileId" [alt]="'Foto de ' + victim.label + ' a las ' + clock(photo.takenAt)" />
                }
              </div>
            }
            @if (detail.transportHistory.length) {
              <app-section-label>Traslados</app-section-label>
              <ul class="text-body flex flex-col gap-1">
                @for (transport of detail.transportHistory; track $index) {
                  <li>
                    <span class="font-mono">{{ clock(transport.departedAt) }}</span> · {{ transport.hospitalName }} · <span class="font-mono">{{ transport.ambulance }}</span>
                    <span class="text-muted-foreground">{{ transport.by ? ' · ' + transport.by : '' }}{{ transport.reason ? ' · ' + transport.reason : '' }}</span>
                  </li>
                }
              </ul>
            }
          }
        </section>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">{{ $canSubmit() ? 'Cancelar' : 'Cerrar' }}</button>
        @if ($canSubmit()) {
          <button app-button type="button" [disabled]="!$valid()" (click)="submit()">
            <app-icon [name]="$action() === 'transport' ? 'ambulance' : 'check'" [size]="20" />
            {{ submitText[$action()] }}
          </button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class MassCasualtyVictimSheetComponent {
  protected readonly store = inject(MassCasualtyStore);
  readonly #api = inject(MassCasualtyApi);
  readonly #toast = inject(ToastService);

  /** La víctima que se abre (por su id: sigue los cambios de la lista mientras está abierta). */
  readonly $victimId = input<string | null>(null, { alias: 'victimId' });
  readonly $data = input<MassCasualty | null>(null, { alias: 'data' });
  /** Quien puede trasladar y cambiar (la central, el mando, la tablet de mando) mientras la emergencia siga abierta. */
  readonly $editable = input(false, { alias: 'editable' });
  /** El nombre de cada área por su marca («Área roja · norte»). */
  readonly $areaNames = input<ReadonlyMap<string, string>>(new Map(), { alias: 'areaNames' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly other = OTHER;
  protected readonly tones = TRIAGE_TONES;
  protected readonly colorLabels = TRIAGE_COLOR_LABELS;
  protected readonly clock = clockTime;
  protected readonly colorOptions: readonly TriageColorOption<TriageColor>[] = TRIAGE_COLORS.map((value) => ({ value, tone: TRIAGE_TONES[value], label: TRIAGE_COLOR_LABELS[value] }));
  protected readonly submitText: Readonly<Record<Action, string>> = { transport: 'Registrar traslado', correct: 'Corregir traslado', color: 'Cambiar color', note: 'Guardar nota' };
  protected readonly statusText = (victim: TriageVictim) => victimStatusText(victim, clockTime);

  protected readonly $victim = computed<(TriageVictim & { pending?: boolean }) | null>(() => {
    const id = this.$victimId();
    return id ? (this.$data()?.victims.find((victim) => victim.id === id) ?? null) : null;
  });
  protected readonly $pending = computed(() => !!this.$victim()?.pending);
  protected readonly $title = computed(() => {
    const victim = this.$victim();
    return victim ? `${victim.label} · ${TRIAGE_COLOR_LABELS[victim.color]}` : 'Víctima';
  });
  protected readonly $description = computed(() => {
    const victim = this.$victim();
    if (!victim) return null;
    return victim.status === 'TRANSPORTED' ? 'Ya salió. Si algo quedó mal, corrige el traslado con su motivo.' : victim.color === 'BLACK' ? 'Queda en el lugar.' : 'Por trasladar.';
  });
  protected readonly $area = computed(() => {
    const victim = this.$victim();
    return victim?.areaId ? (this.$areaNames().get(victim.areaId) ?? null) : null;
  });
  protected readonly $actions = computed<SegmentedOption<Action>[]>(() => {
    const victim = this.$victim();
    if (!victim) return [];
    return [
      victim.status === 'TRANSPORTED' ? { value: 'correct', label: 'Corregir traslado' } : { value: 'transport', label: 'Trasladar' },
      { value: 'color', label: 'Cambiar color' },
      { value: 'note', label: 'Nota' },
    ];
  });

  protected readonly $action = signal<Action>('transport');
  protected readonly $ambulance = signal('');
  protected readonly $hospitalId = signal('');
  protected readonly $hospitalName = signal('');
  protected readonly $departed = signal('');
  protected readonly $reason = signal('');
  protected readonly $color = signal<TriageColor | null>(null);
  protected readonly $note = signal('');
  protected readonly $detail = signal<TriageVictimDetail | null>(null);
  protected readonly $loading = signal(false);
  protected readonly $detailError = signal(false);
  #detailRequest: Subscription | null = null;

  protected readonly $answers = computed(() => {
    const answers = this.$detail()?.answers;
    if (!answers) return [];
    return START_ORDER.filter((key) => answers[key] === true || answers[key] === false).map((key) => ({
      question: START_STEPS[key].question,
      value: answers[key] ? START_STEPS[key].yes : START_STEPS[key].no,
    }));
  });
  protected readonly $canSubmit = computed(() => {
    const victim = this.$victim();
    if (!this.$editable() || !victim) return false;
    return !(this.$action() === 'transport' && victim.color === 'BLACK');
  });
  protected readonly $valid = computed(() => {
    const victim = this.$victim();
    if (!victim) return false;
    const hospital = this.$hospitalId() === OTHER ? !!this.$hospitalName().trim() : !!this.$hospitalId();
    const transport = !!this.$ambulance().trim() && hospital && !!this.$departed();
    switch (this.$action()) {
      case 'transport':
        return victim.color !== 'BLACK' && transport;
      case 'correct':
        return transport && !!this.$reason().trim();
      case 'color':
        return !!this.$color() && this.$color() !== victim.color && !!this.$reason().trim();
      case 'note':
        return (this.$note().trim() || null) !== (victim.note ?? null);
    }
  });

  constructor() {
    // Al abrir otra víctima: los valores sugeridos, los hospitales y (con la lista completa) el detalle, una sola vez.
    effect(() => {
      const id = this.$victimId();
      untracked(() => this.#open(id));
    });
    // Si llegan los hospitales con la hoja abierta, el más usado queda elegido.
    effect(() => {
      const first = this.store.$hospitals()[0];
      untracked(() => {
        const unset = !this.$hospitalId() || (this.$hospitalId() === OTHER && !this.$hospitalName().trim());
        if (first && unset && !this.$victim()?.transport) this.$hospitalId.set(first.id);
      });
    });
    inject(DestroyRef).onDestroy(() => this.#detailRequest?.unsubscribe());
  }

  #open(id: string | null) {
    this.#detailRequest?.unsubscribe();
    this.$detail.set(null);
    this.$detailError.set(false);
    this.$loading.set(false);
    const victim = this.$victim();
    if (!id || !victim) return;
    this.store.loadHospitals();
    const transport = victim.transport;
    this.$ambulance.set(transport?.ambulance ?? '');
    const listed = transport?.hospitalId ?? this.store.$hospitals()[0]?.id ?? '';
    this.$hospitalId.set(transport && !transport.hospitalId ? OTHER : listed || OTHER);
    this.$hospitalName.set(transport && !transport.hospitalId ? transport.hospitalName : '');
    this.$departed.set(timeOf(transport?.departedAt ? new Date(transport.departedAt) : new Date()));
    this.$reason.set('');
    this.$color.set(victim.color);
    this.$note.set(victim.note ?? '');
    this.choose(victim.status === 'TRANSPORTED' ? 'correct' : victim.color === 'BLACK' ? 'color' : 'transport');
    const incidentId = this.store.incidentId();
    // El detalle (auditado) solo para el mando y la central, y solo si la víctima ya llegó al backend.
    if (this.$data()?.full && incidentId && !(victim as { pending?: boolean }).pending) {
      this.$loading.set(true);
      this.#detailRequest = this.#api.victim(incidentId, id).subscribe({
        next: (detail) => {
          this.$detail.set(detail);
          this.$loading.set(false);
        },
        error: () => {
          this.$loading.set(false);
          this.$detailError.set(true);
        },
      });
    }
  }

  protected choose(action: Action) {
    this.$action.set(action);
    this.$reason.set('');
    // Mínimo de toques: para trasladar, la ambulancia queda lista para escribir.
    if (action === 'transport' && this.$editable()) setTimeout(() => document.getElementById('mc-ambulance')?.focus(), 60);
  }

  protected async submit() {
    const victim = this.$victim();
    if (!victim || !this.$valid() || !this.$canSubmit()) return;
    const hospital = this.$hospitalId() === OTHER ? { hospitalName: this.$hospitalName().trim() } : { hospitalId: this.$hospitalId() };
    const departedAt = departedIso(this.$departed());
    const reason = this.$reason().trim();
    let input: MassCasualtyEventInput;
    let done: string;
    switch (this.$action()) {
      case 'transport':
        input = { type: 'TRANSPORTED', victimId: victim.id, ambulance: this.$ambulance().trim(), departedAt, ...hospital };
        done = `Traslado de ${victim.label} registrado.`;
        break;
      case 'correct':
        input = { type: 'TRANSPORT_CORRECTED', victimId: victim.id, ambulance: this.$ambulance().trim(), departedAt, reason, ...hospital };
        done = `Traslado de ${victim.label} corregido.`;
        break;
      case 'color':
        input = { type: 'COLOR_CHANGED', victimId: victim.id, color: this.$color()!, reason };
        done = `${victim.label} pasó a ${TRIAGE_COLOR_FEMININE[this.$color()!]}.`;
        break;
      case 'note':
        input = { type: 'NOTE_SET', victimId: victim.id, note: this.$note().trim() || null };
        done = `Nota de ${victim.label} guardada.`;
        break;
    }
    await this.store.send(input);
    this.#toast.show(this.store.outbox.$offline() ? `${done} Sin señal: se enviará al recuperarla.` : done, 'success');
    this.$dismiss.emit();
  }
}

/** «14:31» de una fecha, para el campo de hora. */
function timeOf(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** La hora de salida de hoy; si queda más de 5 minutos en el futuro, era de ayer (pasada la medianoche). */
function departedIso(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  if (date.getTime() > Date.now() + 5 * 60_000) date.setDate(date.getDate() - 1);
  return date.toISOString();
}
