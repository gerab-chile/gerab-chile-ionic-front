import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Geolocation } from '@capacitor/geolocation';
import { QrScannerService } from 'src/app/core/services/qr-scanner';
import { readApiError } from 'src/app/core/utils';
import { CompanyApi } from 'src/app/modules/company/data-access';
import {
  isTriageCardQr,
  MassCasualtyApi,
  massCasualtyRejectionText,
  MassCasualtyStore,
  normalizeCardNumber,
  START_STEPS,
  startWalk,
  StartAnswers,
  TRIAGE_COLOR_LABELS,
  TRIAGE_COLORS,
  TRIAGE_TONES,
  TriageCardRef,
  TriageColor,
  triageCountTiles,
  TriageVictim,
  trimAnswers,
  VictimLocation,
  victimStatusText,
} from 'src/app/shared/mass-casualty';
import {
  ButtonComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  StartQuestionComponent,
  ToastService,
  TopBarComponent,
  TriageColorOption,
  TriageColorPickerComponent,
  TriageCountsComponent,
  TriageResultComponent,
  TriageVictimRowComponent,
} from 'src/ui';

type Tab = 'triage' | 'victims';
type Phase = 'card' | 'questions' | 'result' | 'done';
/** Una víctima nueva, o volver a evaluar una de la lista (COLOR_CHANGED). */
type Mode = Readonly<{ kind: 'new' }> | Readonly<{ kind: 'retriage'; victimId: string; label: string }>;
/** Lo que dijo el backend de la tarjeta al escanearla con señal. */
type CardIssue = Readonly<{ kind: 'IN_USE'; number: string; victimId: string | null; label: string | null }> | Readonly<{ kind: 'NOT_FOUND' }>;
type ListVictim = TriageVictim & { pending?: boolean };

const HOSPITAL_OTHER = '__other__';

/**
 * Triage START del voluntario (T-150 · contrato 68 · lámina VictimasTriage): la tarjeta (QR, número o sin tarjeta), las
 * preguntas de un toque, el color propuesto con su motivo, foto, ubicación y nota opcionales, y la confirmación por la
 * cola sin señal. La segunda vista es la lista reducida de víctimas: volver a evaluar, unir tarjeta y trasladar.
 */
@Component({
  selector: 'app-triage',
  imports: [
    NgTemplateOutlet,
    FormsModule,
    TopBarComponent,
    SegmentedComponent,
    NoticeComponent,
    ButtonComponent,
    IconComponent,
    StartQuestionComponent,
    TriageResultComponent,
    TriageColorPickerComponent,
    TriageCountsComponent,
    TriageVictimRowComponent,
    FormSheetComponent,
    FieldComponent,
    InputComponent,
    SelectComponent,
    EmptyStateComponent,
  ],
  providers: [MassCasualtyStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  templateUrl: './triage.component.html',
})
export class TriageComponent {
  readonly #router = inject(Router);
  readonly #company = inject(CompanyApi);
  readonly #scanner = inject(QrScannerService);
  readonly #toast = inject(ToastService);
  readonly #api = inject(MassCasualtyApi);
  protected readonly store = inject(MassCasualtyStore);
  protected readonly outbox = this.store.outbox;

  /** De la ruta `/triage/:incidentId`. */
  readonly incidentId = input.required<string>();

  /** La emergencia para la cabecera (GET /me/incidents/{id}); si no responde, la cabecera dice «Emergencia». */
  protected readonly incident = rxResource({ params: () => this.incidentId(), stream: ({ params }) => this.#company.incident(params) });
  protected readonly $incidentLine = computed(() => {
    const incident = this.incident.hasValue() ? this.incident.value() : null;
    if (!incident) return 'Emergencia';
    return [incident.type ? `${incident.type.code} · ${incident.type.name}` : `Emergencia ${incident.number}`, incident.address].filter(Boolean).join(' · ');
  });

  // ---------- Estado del triage ----------
  protected readonly $tab = signal<Tab>('triage');
  protected readonly $phase = signal<Phase>('card');
  protected readonly $mode = signal<Mode>({ kind: 'new' });
  protected readonly $card = signal<TriageCardRef | null>(null);
  /** «T-0054», o «Tarjeta escaneada» mientras no se sepa el número (QR sin señal). */
  protected readonly $cardLabel = signal<string | null>(null);
  protected readonly $cardIssue = signal<CardIssue | null>(null);
  protected readonly $answers = signal<StartAnswers>({});
  protected readonly $walk = computed(() => startWalk(this.$answers()));
  protected readonly $step = computed(() => {
    const walk = this.$walk();
    return 'next' in walk ? START_STEPS[walk.next] : null;
  });
  protected readonly $proposed = computed(() => {
    const walk = this.$walk();
    return 'result' in walk ? walk.result : null;
  });
  /** Elegido a mano (el backend calcula `overridden`). */
  protected readonly $override = signal<TriageColor | null>(null);
  protected readonly $picking = signal(false);
  protected readonly $color = computed<TriageColor | null>(() => this.$override() ?? this.$proposed()?.color ?? null);
  protected readonly $location = signal<VictimLocation | null>(null);
  protected readonly $locatedAt = signal<string | null>(null);
  protected readonly $locating = signal(false);
  protected readonly $note = signal('');
  protected readonly $reason = signal('');
  protected readonly $photo = signal<File | null>(null);
  protected readonly $photoUrl = signal<string | null>(null);
  /** La víctima recién confirmada (su `victimId`). */
  protected readonly $confirmed = signal<string | null>(null);
  protected readonly $confirming = signal(false);

  // ---------- Hojas ----------
  /** Escribir el número: para la víctima nueva o para unirla a una de la lista. */
  protected readonly $numberSheet = signal<'new' | 'link' | null>(null);
  protected readonly $numberDraft = signal('');
  protected readonly $numberError = signal<string | null>(null);
  protected readonly $selectedId = signal<string | null>(null);
  protected readonly $transportId = signal<string | null>(null);
  protected readonly $ambulance = signal('');
  protected readonly $hospital = signal('');
  protected readonly $hospitalName = signal('');
  protected readonly $departTime = signal('');

  protected readonly scannerAvailable = this.#scanner.available;
  protected readonly colorLabels = TRIAGE_COLOR_LABELS;
  protected readonly tones = TRIAGE_TONES;
  protected readonly hospitalOther = HOSPITAL_OTHER;
  protected readonly countTiles = triageCountTiles;
  protected readonly colorOptions: TriageColorOption<TriageColor>[] = TRIAGE_COLORS.map((color) => ({ value: color, tone: TRIAGE_TONES[color], label: TRIAGE_COLOR_LABELS[color] }));

  protected readonly $title = computed(() => {
    const mode = this.$mode();
    if (mode.kind === 'retriage') return `Volver a evaluar · ${mode.label}`;
    if (this.$phase() === 'card') return 'Triage START';
    const confirmed = this.$confirmed();
    return `Triage START · ${(confirmed && this.outbox.$labels()[confirmed]) || this.$cardLabel() || 'Víctima sin tarjeta'}`;
  });

  // ---------- Lista ----------
  protected readonly $view = this.store.$view;
  protected readonly $victims = computed<readonly ListVictim[]>(() => this.$view()?.victims ?? []);
  protected readonly $tabs = computed<SegmentedOption<Tab>[]>(() => [
    { value: 'triage', label: 'Triage' },
    { value: 'victims', label: `Víctimas · ${this.$victims().length}` },
  ]);
  protected readonly $selected = computed(() => this.$victims().find((victim) => victim.id === this.$selectedId()) ?? null);
  protected readonly $transportVictim = computed(() => this.$victims().find((victim) => victim.id === this.$transportId()) ?? null);
  protected readonly $rejections = computed(() => this.outbox.$rejections().filter((item) => item.incidentId === this.incidentId()));
  /** «Sin señal · 3 por enviar» o «Enviando · 3 por enviar». */
  protected readonly $queueText = computed(() => {
    const count = this.outbox.pendingFor(this.incidentId()).length + this.outbox.$pendingPhotos().filter((photo) => photo.incidentId === this.incidentId()).length;
    if (this.outbox.$offline()) return `Sin señal · ${count} por enviar`;
    return count ? `Enviando · ${count} por enviar` : null;
  });
  /** El modo se leyó y no está activo (lo pendiente igual se envía). */
  protected readonly $inactive = computed(() => !!this.store.$data() && !this.store.$active());

  /** El estado de la víctima recién confirmada. */
  protected readonly $confirmedStatus = computed<Readonly<{ tone: 'success' | 'warning' | 'critical' | 'info'; text: string }> | null>(() => {
    const id = this.$confirmed();
    if (!id) return null;
    const rejection = this.outbox.$rejections().find((item) => item.victimId === id);
    if (rejection) return { tone: 'critical', text: `${rejection.label} no se registró: ${massCasualtyRejectionText(rejection.code)}` };
    if (this.outbox.isPending(id)) {
      return this.outbox.$offline() ? { tone: 'warning', text: 'Guardado en el celular · se enviará al recuperar la señal' } : { tone: 'info', text: 'Enviando al mando…' };
    }
    const label = this.outbox.$labels()[id];
    return { tone: 'success', text: `Confirmado · llegó al mando${label ? ' · ' + label : ''}` };
  });

  constructor() {
    effect(() => {
      const id = this.incidentId();
      untracked(() => {
        this.store.connect(id);
        this.store.loadHospitals();
      });
    });
    inject(DestroyRef).onDestroy(() => this.#clearPhoto());
  }

  // ---------- Paso 0: la tarjeta ----------

  async scanCard(purpose: 'new' | 'link' = 'new') {
    if (!this.#scanner.available) return this.openNumber(purpose);
    const scan = await this.#scanner.scan('Apunta al QR de la tarjeta de triage');
    if (scan.value === null) {
      if (scan.reason === 'NO_CAMERA') this.#toast.show('La app no tiene permiso para usar la cámara. Escribe el número de la tarjeta.', 'warning');
      if (scan.reason !== 'CANCELLED') this.openNumber(purpose);
      return;
    }
    let card: TriageCardRef | null = null;
    if (isTriageCardQr(scan.value)) card = { qr: scan.value.trim() };
    else {
      const number = normalizeCardNumber(scan.value);
      if (number) card = { number };
    }
    if (!card) return this.#toast.show('Ese QR no es una tarjeta de triage. Escribe el número de la tarjeta.', 'warning');
    if (purpose === 'link') return this.#linkCard(card);
    this.#useCard(card, 'number' in card ? card.number : 'Tarjeta escaneada');
  }

  openNumber(purpose: 'new' | 'link') {
    this.$numberDraft.set('');
    this.$numberError.set(null);
    this.$numberSheet.set(purpose);
  }

  submitNumber() {
    const number = normalizeCardNumber(this.$numberDraft());
    if (!number) return this.$numberError.set('Escribe el número impreso en la tarjeta, por ejemplo 54.');
    const purpose = this.$numberSheet();
    this.$numberSheet.set(null);
    if (purpose === 'link') this.#linkCard({ number });
    else this.#useCard({ number }, number);
  }

  withoutCard() {
    this.$card.set(null);
    this.$cardLabel.set(null);
    this.$cardIssue.set(null);
    this.#advance();
  }

  #useCard(card: TriageCardRef, label: string) {
    this.$card.set(card);
    this.$cardLabel.set(label);
    this.$cardIssue.set(null);
    this.#advance();
    // Con señal se sabe al tiro si está en uso o no es del cuerpo; sin señal se sigue igual y el lote valida.
    this.#lookup(card);
  }

  #lookup(card: TriageCardRef) {
    this.#api.lookupCard(this.incidentId(), card).subscribe({
      next: (found) => {
        if (this.$card() !== card) return;
        this.$cardLabel.set(found.card.number);
        if (found.status === 'IN_USE') {
          const victim = found.victim && found.victim.incidentId === this.incidentId() ? found.victim : null;
          this.$cardIssue.set({ kind: 'IN_USE', number: found.card.number, victimId: victim?.victimId ?? null, label: victim?.label ?? null });
        }
      },
      error: (error: unknown) => {
        if (this.$card() !== card) return;
        const { status, code } = readApiError(error);
        if (status === 404 && (code === 'CARD_NOT_FOUND' || !code)) this.$cardIssue.set({ kind: 'NOT_FOUND' });
      },
    });
  }

  /** La tarjeta en uso: abrir esa víctima en la lista. */
  openCardVictim() {
    const issue = this.$cardIssue();
    if (issue?.kind !== 'IN_USE' || !issue.victimId) return;
    this.reset();
    this.$tab.set('victims');
    this.$selectedId.set(issue.victimId);
  }

  otherCard() {
    this.$card.set(null);
    this.$cardLabel.set(null);
    this.$cardIssue.set(null);
    this.$phase.set('card');
  }

  #advance() {
    if (this.$proposed()) this.#enterResult();
    else this.$phase.set('questions');
  }

  // ---------- Preguntas ----------

  answer(value: boolean) {
    const walk = this.$walk();
    if (!('next' in walk)) return;
    this.$answers.update((answers) => ({ ...answers, [walk.next]: value }));
    if (this.$proposed()) this.#enterResult();
  }

  /** Una pregunta atrás (o a la tarjeta, si es la primera). */
  back() {
    const asked = this.$walk().asked;
    this.$override.set(null);
    this.$picking.set(false);
    if (!asked.length) {
      if (this.$mode().kind === 'retriage') return this.cancelRetriage();
      return this.$phase.set('card');
    }
    const last = asked[asked.length - 1]!;
    this.$answers.update((answers) => {
      const next = { ...answers };
      delete next[last];
      return next;
    });
    this.$phase.set('questions');
  }

  #enterResult() {
    this.$phase.set('result');
    if (this.$mode().kind === 'new' && !this.$location() && !this.$locating()) void this.locate();
  }

  // ---------- Resultado ----------

  async locate() {
    this.$locating.set(true);
    try {
      const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 5_000, maximumAge: 30_000 });
      this.$location.set({ lat: coords.latitude, lng: coords.longitude, ...(coords.accuracy ? { accuracyM: Math.round(coords.accuracy) } : {}) });
      this.$locatedAt.set(new Date().toISOString());
    } catch {
      this.$location.set(null);
    } finally {
      this.$locating.set(false);
    }
  }

  pickColor(color: TriageColor | null) {
    this.$override.set(color && color !== this.$proposed()?.color ? color : null);
    this.$picking.set(false);
  }

  pickPhoto(target: HTMLInputElement) {
    const file = target.files?.[0] ?? null;
    target.value = '';
    if (!file) return;
    this.#clearPhoto();
    this.$photo.set(file);
    this.$photoUrl.set(URL.createObjectURL(file));
  }

  removePhoto() {
    this.#clearPhoto();
  }

  #clearPhoto() {
    const url = this.$photoUrl();
    if (url) URL.revokeObjectURL(url);
    this.$photoUrl.set(null);
    this.$photo.set(null);
  }

  async confirm() {
    const color = this.$color();
    if (!color || this.$confirming() || this.$cardIssue()) return;
    this.$confirming.set(true);
    const mode = this.$mode();
    const answers = trimAnswers(this.$answers());
    const victimId = mode.kind === 'retriage' ? mode.victimId : crypto.randomUUID();
    try {
      if (mode.kind === 'retriage') {
        await this.store.send({ type: 'COLOR_CHANGED', victimId, color, answers, reason: this.$reason().trim() || null });
      } else {
        const card = this.$card();
        await this.store.send({
          type: 'VICTIM_TRIAGED',
          victimId,
          color,
          answers,
          ...(card ? { card } : {}),
          location: this.$location(),
          note: this.$note().trim() || null,
        });
      }
      const photo = this.$photo();
      if (photo) {
        const problem = await this.outbox.addPhoto(this.incidentId(), victimId, photo);
        if (problem) this.#toast.show(`La foto no se guardó: ${problem}`, 'warning');
      }
      this.$confirmed.set(victimId);
      this.$phase.set('done');
    } finally {
      this.$confirming.set(false);
    }
  }

  /** «Siguiente víctima»: de vuelta a la tarjeta y, con cámara, escaneando de una. */
  next() {
    this.reset();
    if (this.#scanner.available) void this.scanCard();
  }

  reset() {
    this.$mode.set({ kind: 'new' });
    this.$phase.set('card');
    this.$card.set(null);
    this.$cardLabel.set(null);
    this.$cardIssue.set(null);
    this.$answers.set({});
    this.$override.set(null);
    this.$picking.set(false);
    this.$location.set(null);
    this.$locatedAt.set(null);
    this.$note.set('');
    this.$reason.set('');
    this.$confirmed.set(null);
    this.#clearPhoto();
  }

  // ---------- Lista: volver a evaluar, unir tarjeta y trasladar ----------

  label(victim: ListVictim): string {
    const label = this.outbox.$labels()[victim.id] ?? victim.label;
    // Recién registrada sin tarjeta: el número V-n lo pone el backend al llegar.
    return victim.pending && label === 'Víctima sin tarjeta' ? 'Sin tarjeta' : label;
  }

  status(victim: ListVictim): string {
    return victimStatusText(victim, clock);
  }

  openVictim(victim: ListVictim) {
    this.$selectedId.set(victim.id);
  }

  retriage() {
    const victim = this.$selected();
    if (!victim) return;
    this.reset();
    this.$selectedId.set(null);
    this.$mode.set({ kind: 'retriage', victimId: victim.id, label: this.label(victim) });
    this.$phase.set('questions');
    this.$tab.set('triage');
  }

  cancelRetriage() {
    this.reset();
    this.$tab.set('victims');
  }

  linkCard() {
    if (!this.$selected()) return;
    if (this.#scanner.available) void this.scanCard('link');
    else this.openNumber('link');
  }

  async #linkCard(card: TriageCardRef) {
    const victim = this.$selected();
    if (!victim) return;
    await this.store.send({ type: 'CARD_LINKED', victimId: victim.id, card });
    this.$selectedId.set(null);
    this.#toast.show(`Tarjeta ${'number' in card ? card.number : 'escaneada'} unida a ${this.label(victim)}.`, 'success');
  }

  openTransport() {
    const victim = this.$selected();
    if (!victim) return;
    this.store.loadHospitals();
    this.$ambulance.set('');
    this.$hospital.set('');
    this.$hospitalName.set('');
    this.$departTime.set(timeNow());
    this.$selectedId.set(null);
    this.$transportId.set(victim.id);
  }

  /** El elegido, o el más usado del cuerpo (la lista llega ordenada); sin lista, escrito a mano. */
  protected readonly $hospitalChoice = computed(() => this.$hospital() || this.store.$hospitals()[0]?.id || HOSPITAL_OTHER);

  protected readonly $transportValid = computed(() => {
    const ambulance = this.$ambulance().trim();
    const hospitalName = this.$hospitalName().trim();
    const other = this.$hospitalChoice() === HOSPITAL_OTHER;
    return ambulance.length >= 1 && ambulance.length <= 40 && (!other || (hospitalName.length >= 1 && hospitalName.length <= 120)) && /^\d{2}:\d{2}$/.test(this.$departTime());
  });

  async transport() {
    const victim = this.$transportVictim();
    if (!victim || !this.$transportValid()) return;
    const other = this.$hospitalChoice() === HOSPITAL_OTHER;
    await this.store.send({
      type: 'TRANSPORTED',
      victimId: victim.id,
      ambulance: this.$ambulance().trim(),
      ...(other ? { hospitalName: this.$hospitalName().trim() } : { hospitalId: this.$hospitalChoice() }),
      departedAt: departedAt(this.$departTime()),
    });
    this.$transportId.set(null);
    this.#toast.show(`Traslado de ${this.label(victim)} registrado.`, 'success');
  }

  // ---------- Varios ----------

  time(iso: string | null): string {
    return clock(iso);
  }

  rejectionText(code: string): string {
    return massCasualtyRejectionText(code);
  }

  dismissRejections() {
    this.outbox.dismissRejections();
  }

  exit() {
    void this.#router.navigateByUrl('/home');
  }
}

/** «14:27». */
function clock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
}

function timeNow(): string {
  return clock(new Date().toISOString());
}

/** «14:31» de hoy (o de ayer si queda más de 5 min adelante: cruzó la medianoche). */
function departedAt(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hours!, minutes!, 0, 0);
  if (date.getTime() > Date.now() + 5 * 60_000) date.setDate(date.getDate() - 1);
  return date.toISOString();
}
