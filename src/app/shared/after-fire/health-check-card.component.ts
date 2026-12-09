import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { EquipmentInventoryApi, PersonEquipment } from 'src/app/shared/equipment';
import { ButtonComponent, CheckboxComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, ToastService } from 'src/ui';
import { afterFireErrorText, clock, HealthCheck, INJURY_KIND_LABELS, INJURY_KINDS, InjuryKind, minutesText, Symptom, SYMPTOM_LABELS, SYMPTOMS } from './after-fire';
import { AfterFireApi } from './after-fire.api';

interface Answer {
  check: HealthCheck;
  symptoms: Symptom[];
  symptomText: string;
  injured: boolean;
  injuryId: string;
  kind: InjuryKind | null;
  bodyPart: string;
  needsCare: boolean;
  carePlace: string;
  contaminated: string[];
}

/**
 * «¿Cómo quedaste después del incendio N° 245?» en el inicio del voluntario (contrato 56): «Estoy bien» en un toque, o
 * síntomas, una lesión y el equipo que quedó contaminado (crea el reporte del contrato 50). Se puede cambiar hasta
 * `editableUntil` (7 días). Lo ven solo el voluntario y quien tiene acceso a datos sensibles. Sin preguntas abiertas no se
 * muestra.
 */
@Component({
  selector: 'app-health-check-card',
  imports: [ButtonComponent, CheckboxComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @for (check of $open(); track check.id) {
      <section class="bg-card border-info rounded-card flex flex-col gap-3 border-2 p-4 @2xl:col-span-2" [attr.aria-labelledby]="'hc-' + check.id">
        <div class="flex items-start gap-3">
          <span class="bg-info text-background rounded-tile flex size-10 shrink-0 items-center justify-center"><app-icon name="heart-pulse" [size]="22" /></span>
          <div class="flex grow flex-col gap-1">
            <h2 class="text-body-lg font-bold" [id]="'hc-' + check.id">{{ check.title }}</h2>
            <p class="text-body text-muted-foreground">{{ exposureText(check) }}</p>
          </div>
        </div>
        @if (check.status !== 'PENDING') {
          <p class="text-body flex flex-wrap items-center gap-2">
            <app-chip [variant]="check.status === 'OK' ? 'success' : 'warning'">
              <app-icon [name]="check.status === 'OK' ? 'circle-check' : 'triangle-alert'" [size]="14" />{{ answerText(check) }}
            </app-chip>
            <span class="text-caption text-muted-foreground">Puedes cambiarla hasta {{ when(check.editableUntil) }}.</span>
          </p>
        }
        <div class="grid grid-cols-2 gap-2">
          <button app-button type="button" size="lg" [variant]="check.status === 'OK' ? 'primary' : 'tonal'" [attr.aria-pressed]="check.status === 'OK'" [loading]="$busy() === check.id" [disabled]="!!$busy()" (click)="ok(check)">
            <app-icon name="circle-check" [size]="20" />Estoy bien
          </button>
          <button app-button type="button" size="lg" [variant]="check.status === 'SYMPTOMS' ? 'primary' : 'tonal'" [disabled]="!!$busy()" (click)="openDetail(check)">
            <app-icon name="stethoscope" [size]="20" />{{ check.status === 'SYMPTOMS' ? 'Cambiar' : 'No me siento bien' }}
          </button>
        </div>
      </section>
    }

    <app-form-sheet [open]="!!$answer()" title="¿Cómo quedaste?" description="Lo ven tú y quien cuida la salud del cuerpo. A tu capitán solo le llega el conteo y, si hay lesión, un aviso." [autofocus]="false" (dismiss)="$answer.set(null)">
      @if ($answer(); as a) {
        <fieldset class="flex flex-col gap-1">
          <legend class="text-body mb-1 font-bold">Síntomas</legend>
          @for (symptom of symptoms; track symptom.value) {
            <app-checkbox [checked]="a.symptoms.includes(symptom.value)" (checkedChange)="toggleSymptom(symptom.value, $event)">{{ symptom.label }}</app-checkbox>
          }
        </fieldset>
        @if (a.symptoms.includes('OTHER')) {
          <app-field label="Cuál (obligatorio)" for="hc-other">
            <input app-input id="hc-other" maxlength="200" autocomplete="off" [value]="a.symptomText" (input)="patch({ symptomText: $any($event.target).value })" />
          </app-field>
        }
        @if (a.symptoms.includes('BREATHING')) {
          <app-notice variant="critical" icon="heart-pulse">Si te cuesta respirar, busca atención ahora. Se avisará a tu capitán.</app-notice>
        }
        <app-checkbox [checked]="a.injured" (checkedChange)="patch({ injured: $event })">Tuve una lesión</app-checkbox>
        @if (a.injured) {
          <div class="flex flex-wrap gap-2">
            @for (kind of injuryKinds; track kind.value) {
              <button app-button type="button" [variant]="a.kind === kind.value ? 'primary' : 'tonal'" [attr.aria-pressed]="a.kind === kind.value" (click)="patch({ kind: kind.value })">{{ kind.label }}</button>
            }
          </div>
          <app-field label="Parte del cuerpo" for="hc-part" hint="Por ejemplo: mano derecha.">
            <input app-input id="hc-part" maxlength="80" autocomplete="off" [value]="a.bodyPart" (input)="patch({ bodyPart: $any($event.target).value })" />
          </app-field>
          <span class="text-body font-bold">¿Necesitaste atención?</span>
          <app-segmented label="¿Necesitaste atención?" [options]="careOptions" [value]="a.needsCare ? 'yes' : 'no'" (valueChange)="patch({ needsCare: $event === 'yes' })" />
          @if (a.needsCare) {
            <app-field label="Dónde (opcional)" for="hc-place">
              <input app-input id="hc-place" maxlength="120" autocomplete="off" [value]="a.carePlace" (input)="patch({ carePlace: $any($event.target).value })" />
            </app-field>
          }
        }
        @if ($pieces().length) {
          <fieldset class="flex flex-col gap-1">
            <legend class="text-body mb-1 font-bold">Mi equipo quedó contaminado</legend>
            @for (piece of $pieces(); track piece.key) {
              <app-checkbox [checked]="a.contaminated.includes(piece.key)" (checkedChange)="togglePiece(piece.key, $event)">{{ piece.label }}</app-checkbox>
            }
            <p class="text-caption text-muted-foreground">Se avisa a quien maneja el equipo para descontaminarlo.</p>
          </fieldset>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$answer.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="!!$busy()" (click)="send()">Enviar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class HealthCheckCardComponent {
  readonly #api = inject(AfterFireApi);
  readonly #equipment = inject(EquipmentInventoryApi);
  readonly #toast = inject(ToastService);

  protected readonly symptoms = SYMPTOMS;
  protected readonly injuryKinds = INJURY_KINDS;
  protected readonly careOptions = [
    { value: 'no' as const, label: 'No' },
    { value: 'yes' as const, label: 'Sí' },
  ];
  protected readonly when = clock;
  readonly #checks = signal<readonly HealthCheck[]>([]);
  protected readonly $open = computed(() => this.#checks().filter((check) => check.open));
  protected readonly $answer = signal<Answer | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  readonly #equipmentMine = signal<PersonEquipment | null>(null);
  /** Las piezas a mi cargo: las con serie por `unitId`, las por cantidad por `itemId`. */
  protected readonly $pieces = computed(() => {
    const mine = this.#equipmentMine();
    if (!mine) return [];
    return [
      ...mine.items.map((unit) => ({ key: `unit:${unit.unitId}`, label: `${unit.item.name} · ${unit.serial}` })),
      ...mine.quantities.map((q) => ({ key: `item:${q.itemId}`, label: q.name })),
    ];
  });

  constructor() {
    this.reload();
  }

  /** Al abrir y al deslizar hacia abajo. */
  reload() {
    this.#api.myHealthChecks().subscribe({ next: (checks) => this.#checks.set(checks), error: () => undefined });
  }

  protected exposureText(check: HealthCheck): string {
    return [check.fieldMinutes !== null ? `${minutesText(check.fieldMinutes)} en terreno` : null, check.usedEra ? 'usaste ERA' : null, check.isDrill ? 'simulacro' : null].filter(Boolean).join(' · ') || 'Estuviste en terreno.';
  }

  protected answerText(check: HealthCheck): string {
    if (check.status === 'OK') return 'Estás bien';
    const parts = check.symptoms.map((s) => (s === 'OTHER' && check.symptomText ? check.symptomText : SYMPTOM_LABELS[s]));
    if (check.injury) parts.push(`lesión: ${INJURY_KIND_LABELS[check.injury.kind].toLowerCase()}`);
    return parts.join(', ') || 'Con síntomas';
  }

  protected ok(check: HealthCheck) {
    this.#send(check, { status: 'OK', symptoms: [], injury: null });
  }

  protected openDetail(check: HealthCheck) {
    this.$error.set(null);
    if (!this.#equipmentMine()) this.#equipment.mine().subscribe({ next: (mine) => this.#equipmentMine.set(mine), error: () => undefined });
    this.$answer.set({
      check,
      symptoms: [...check.symptoms],
      symptomText: check.symptomText ?? '',
      injured: !!check.injury,
      injuryId: check.injury?.id ?? crypto.randomUUID(),
      kind: check.injury?.kind ?? null,
      bodyPart: check.injury?.bodyPart ?? '',
      needsCare: check.injury?.needsCare ?? false,
      carePlace: check.injury?.carePlace ?? '',
      contaminated: [],
    });
  }

  protected patch(change: Partial<Answer>) {
    this.$answer.update((a) => a && { ...a, ...change });
    this.$error.set(null);
  }

  protected toggleSymptom(symptom: Symptom, on: boolean) {
    this.$answer.update((a) => a && { ...a, symptoms: on ? [...a.symptoms, symptom] : a.symptoms.filter((s) => s !== symptom) });
  }

  protected togglePiece(key: string, on: boolean) {
    this.$answer.update((a) => a && { ...a, contaminated: on ? [...a.contaminated, key] : a.contaminated.filter((k) => k !== key) });
  }

  protected send() {
    const a = this.$answer();
    if (!a) return;
    if (!a.symptoms.length && !a.injured && !a.contaminated.length) return this.$error.set('Marca un síntoma, la lesión o el equipo contaminado. Si estás bien, usa «Estoy bien».');
    if (a.symptoms.includes('OTHER') && !a.symptomText.trim()) return this.$error.set('Escribe cuál es el otro síntoma.');
    if (a.injured && (!a.kind || !a.bodyPart.trim())) return this.$error.set('Elige qué lesión y dónde.');
    this.#send(
      a.check,
      {
        status: 'SYMPTOMS',
        symptoms: a.symptoms,
        symptomText: a.symptoms.includes('OTHER') ? a.symptomText.trim() : null,
        injury: a.injured && a.kind ? { id: a.injuryId, kind: a.kind, bodyPart: a.bodyPart.trim(), needsCare: a.needsCare, carePlace: a.needsCare ? a.carePlace.trim() || null : null } : null,
        contaminated: a.contaminated.map((key) => (key.startsWith('unit:') ? { unitId: key.slice(5) } : { itemId: key.slice(5) })),
      },
      () => this.$answer.set(null),
    );
  }

  #send(check: HealthCheck, body: Parameters<AfterFireApi['answerHealthCheck']>[1], done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(check.id);
    this.#api
      .answerHealthCheck(check.id, body)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.#checks.update((list) => list.map((c) => (c.id === saved.id ? saved : c)));
          done?.();
          this.#toast.show(saved.status === 'OK' ? 'Gracias. Quedó registrado que estás bien.' : 'Gracias. Quedó registrado; cuídate.', 'success');
        },
        error: (error: unknown) => {
          const text = afterFireErrorText(error);
          if (this.$answer()) this.$error.set(text);
          else this.#toast.show(text, 'error');
          this.reload();
        },
      });
  }
}
