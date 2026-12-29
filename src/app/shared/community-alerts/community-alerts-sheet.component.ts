import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, merge, of, switchMap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { TacticalMapApi } from 'src/app/shared/tactical-map/tactical-map.api';
import { TacticalMark } from 'src/app/shared/tactical-map/tactical-map';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  QrCodeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
} from 'src/ui';
import {
  alertTimesText,
  alertViewsText,
  COMMUNITY_ALERT_KINDS,
  COMMUNITY_ALERT_LIMITS,
  CommunityAlert,
  communityAlertErrorText,
  CommunityAlertKind,
  CommunityAlertDestination,
  DEFAULT_END_MESSAGE,
  DESTINATION_CHANNEL_LABELS,
  isAlertableZone,
  mailtoUrl,
  meetingCandidates,
  meetingLabelOf,
  senapredRequestText,
  SUGGESTED_TEXTS,
  suggestedKind,
  suggestedZoneLabel,
  whatsappUrl,
  zoneGeoJson,
  zoneOptionLabel,
} from './community-alerts';
import { CommunityAlertsApi, CommunityAlertSettingsApi } from './community-alerts.api';

/** Respaldo sin conexión en vivo: las vistas cambian solas. */
const REFRESH_MS = 60_000;

type Draft = {
  markId: string;
  kind: CommunityAlertKind;
  zoneLabel: string;
  instruction: string;
  detail: string;
  steps: string[];
  meetingMarkId: string;
  meetingLabel: string;
};

/**
 * «Avisar a la comunidad» (T-151 · contrato 72): un aviso público sobre una zona dibujada del mapa táctico, con la
 * instrucción para quedarse adentro o evacuar. Al abrir, el campo que falta queda listo (el nombre público de la zona o
 * la instrucción, con el texto sugerido seleccionado) y Enter publica. Publicado, se copia, se comparte, se muestra como
 * QR, se envía a los destinos del cuerpo con un toque y se prepara el pedido a SENAPRED (GERAB no dispara la alerta
 * oficial). Abajo, los avisos de la emergencia con sus vistas, «Cambiar» y «Terminar aviso».
 * La usan la central, el oficial con el mando y la tablet de mando (con el `OperationsApi` de su ruta).
 */
@Component({
  selector: 'app-community-alerts-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, QrCodeComponent, SectionLabelComponent, SegmentedComponent, SelectComponent],
  providers: [CommunityAlertsApi, CommunityAlertSettingsApi, TacticalMapApi],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$incidentId()" title="Avisar a la comunidad" description="Una página pública con la instrucción para los vecinos de la zona. Se actualiza sola." (dismiss)="close()">
      @if ($shown(); as alert) {
        <!-- Publicado: enviarlo. -->
        <div class="flex flex-col gap-3" role="status">
          <p class="text-body inline-flex flex-wrap items-center gap-2">
            <app-chip [variant]="alert.kind === 'EVACUATE' ? 'critical' : 'warning'"><app-icon [name]="kinds[alert.kind].icon" [size]="14" />{{ kinds[alert.kind].title }}</app-chip>
            <b>{{ alert.zoneLabel }}</b>
          </p>
          @if (alert.url) {
            <p class="text-caption bg-muted rounded-field font-mono break-all select-all px-3 py-2">{{ alert.url }}</p>
            <div class="flex flex-wrap gap-2">
              <button app-button type="button" (click)="copy(alert.url, 'Enlace copiado.')"><app-icon name="copy" [size]="20" />Copiar enlace</button>
              @if (canShare) {
                <button app-button type="button" variant="tonal" (click)="share(alert)"><app-icon name="share-2" [size]="20" />Compartir</button>
              }
              <button app-button type="button" variant="tonal" [attr.aria-pressed]="$qr()" (click)="$qr.set(!$qr())"><app-icon name="qr-code" [size]="20" />{{ $qr() ? 'Ocultar código QR' : 'Mostrar código QR' }}</button>
            </div>
            @if ($qr()) {
              <app-qr-code class="self-center" [value]="alert.url" [label]="'Código QR del aviso para ' + alert.zoneLabel" [size]="240" />
            }
          }
          @if (alert.shareText) {
            <div class="flex flex-col gap-1.5">
              <span class="text-body font-bold">Texto para redes y mensajes</span>
              <p class="text-body bg-muted rounded-field px-3 py-2 whitespace-pre-line select-all">{{ alert.shareText }}</p>
              <button app-button type="button" variant="text" class="self-start" (click)="copy(alert.shareText, 'Texto copiado.')"><app-icon name="copy" [size]="18" />Copiar texto</button>
            </div>
          }
          @if (alert.shareText && $destinations().length) {
            <div class="flex flex-col gap-1.5">
              <span class="text-body font-bold">Enviar a</span>
              <div class="flex flex-wrap gap-2">
                @for (destination of $destinations(); track destination.id) {
                  <a app-button variant="tonal" target="_blank" rel="noopener noreferrer" [href]="destinationUrl(destination, alert)" [attr.aria-label]="'Enviar por ' + channelLabels[destination.channel] + ' a ' + destination.name">
                    <app-icon [name]="destination.channel === 'EMAIL' ? 'mail' : 'message-circle'" [size]="18" />{{ destination.name }}
                  </a>
                }
              </div>
            </div>
          } @else if (alert.shareText) {
            <p class="text-caption text-muted-foreground">Los destinos del cuerpo (juntas de vecinos, municipio, redes) se agregan en Administración › Avisos a la comunidad.</p>
          }
          @if (alert.status === 'ACTIVE') {
            <div class="border-border flex flex-col gap-1.5 border-t pt-3">
              <span class="text-body font-bold">SENAPRED</span>
              <p class="text-caption text-muted-foreground">GERAB no dispara la alerta oficial. Prepara el pedido: se copia el texto y se descarga la zona para enviarlos a la dirección regional.</p>
              <button app-button type="button" variant="outline" class="self-start" [loading]="$busy() === 'senapred'" (click)="senapred(alert)"><app-icon name="send" [size]="18" />Preparar pedido a SENAPRED</button>
              @if (alert.lastSenapredRequestAt) {
                <span class="text-caption text-muted-foreground">Último pedido preparado a las {{ clock(alert.lastSenapredRequestAt) }}.</span>
              }
            </div>
          }
        </div>
      } @else {
        <!-- Sin <form>: Enter en un campo toca «Publicar aviso» (app-form-sheet). -->
        <div class="flex flex-col gap-4">
          @if ($zones().length || $editing()) {
            <app-field label="Zona del mapa" for="community-zone" hint="Solo las áreas dibujadas: zona de evacuación, riesgo o zona.">
              <select app-select id="community-zone" (change)="pickZone($any($event.target).value)">
                @for (zone of $zones(); track zone.id) {
                  <option [value]="zone.id" [selected]="$draft().markId === zone.id">{{ zoneName(zone) }}</option>
                }
                @if ($editing() && !$zoneLive()) {
                  <option [value]="$draft().markId" selected>La zona del aviso (se quitó del mapa)</option>
                }
              </select>
            </app-field>
            <div class="flex flex-col gap-1.5">
              <span class="text-body font-bold">Qué deben hacer</span>
              <app-segmented label="Qué deben hacer los vecinos" [options]="kindOptions" [value]="$draft().kind" (valueChange)="pickKind($event)" />
            </div>
            <app-field label="Nombre de la zona" for="community-zone-label" hint="Es público: el sector o la calle, sin nombres de personas.">
              <input
                app-input
                id="community-zone-label"
                [attr.maxlength]="limits.zoneLabel"
                autocomplete="off"
                enterkeyhint="send"
                placeholder="Por ejemplo: Villa Los Robles"
                [value]="$draft().zoneLabel"
                (input)="patch({ zoneLabel: $any($event.target).value })" />
            </app-field>
            <app-field label="Instrucción" for="community-instruction" hint="Empieza con el motivo: «Fuga de gas en Ruta 5. …»">
              <input
                app-input
                id="community-instruction"
                [attr.maxlength]="limits.instruction"
                autocomplete="off"
                enterkeyhint="send"
                [value]="$draft().instruction"
                (input)="patch({ instruction: $any($event.target).value })" />
            </app-field>
            <app-field label="Detalle (opcional)" for="community-detail">
              <textarea app-input id="community-detail" rows="2" [attr.maxlength]="limits.detail" [value]="$draft().detail" (input)="patch({ detail: $any($event.target).value })"></textarea>
            </app-field>
            <fieldset class="flex flex-col gap-2">
              <legend class="text-body mb-1.5 font-bold">Pasos</legend>
              @for (step of $draft().steps; track $index; let i = $index) {
                <div class="flex items-center gap-2">
                  <span class="text-body w-6 shrink-0 font-mono" aria-hidden="true">{{ i + 1 }}.</span>
                  <input
                    app-input
                    class="min-w-0 grow"
                    [id]="'community-step-' + i"
                    [attr.aria-label]="'Paso ' + (i + 1)"
                    [attr.maxlength]="limits.step"
                    autocomplete="off"
                    enterkeyhint="send"
                    [value]="step"
                    (input)="setStep(i, $any($event.target).value)" />
                  <button app-button type="button" variant="text" [attr.aria-label]="'Quitar el paso ' + (i + 1)" (click)="removeStep(i)"><app-icon name="x" [size]="18" /></button>
                </div>
              }
              @if ($draft().steps.length < limits.steps) {
                <button app-button type="button" variant="text" class="self-start" (click)="addStep()"><app-icon name="plus" [size]="18" />Agregar paso</button>
              }
            </fieldset>
            @if ($draft().kind === 'EVACUATE') {
              <app-field label="Punto de encuentro" for="community-meeting" [hint]="$meetings().length ? null : 'Para agregar uno, marca un punto de encuentro o una zona segura en el mapa táctico.'">
                <select app-select id="community-meeting" (change)="pickMeeting($any($event.target).value)">
                  <option value="" [selected]="!$draft().meetingMarkId">Sin punto de encuentro</option>
                  @for (meeting of $meetings(); track meeting.id) {
                    <option [value]="meeting.id" [selected]="$draft().meetingMarkId === meeting.id">{{ meeting.label }}</option>
                  }
                </select>
              </app-field>
              @if ($draft().meetingMarkId) {
                <app-field label="Nombre del punto de encuentro" for="community-meeting-label" hint="Es público: «Plaza de Armas».">
                  <input
                    app-input
                    id="community-meeting-label"
                    [attr.maxlength]="limits.meetingLabel"
                    autocomplete="off"
                    enterkeyhint="send"
                    [value]="$draft().meetingLabel"
                    (input)="patch({ meetingLabel: $any($event.target).value })" />
                </app-field>
              }
            }
            @if ($drill()) {
              <app-notice variant="info" icon="info">Simulacro: la página y el texto dirán «SIMULACRO · no es una emergencia real».</app-notice>
            }
            <p class="text-caption text-muted-foreground">Este aviso no reemplaza las alertas oficiales de SENAPRED y vence al terminar la emergencia.</p>
          } @else if ($mapLoaded()) {
            <app-notice variant="info" icon="square-dashed" title="Sin zonas en el mapa">Dibuja la zona en el mapa táctico como área (zona de evacuación, riesgo o zona) y vuelve a «Avisar a la comunidad».</app-notice>
          } @else {
            <p class="text-body text-muted-foreground" role="status">Cargando el mapa…</p>
          }
          @if ($problem()) {
            <app-notice variant="critical">{{ $problem() }}</app-notice>
          }
        </div>
      }

      @if ($alerts().length) {
        <section class="border-border mt-5 flex flex-col gap-2 border-t pt-4" aria-labelledby="community-alerts-title">
          <app-section-label id="community-alerts-title">Avisos de esta emergencia</app-section-label>
          <ul class="flex flex-col gap-3">
            @for (alert of $alerts(); track alert.id) {
              <li class="flex flex-col gap-1.5" [class.text-muted-foreground]="alert.status !== 'ACTIVE'">
                <div class="flex flex-wrap items-center gap-2">
                  <app-chip [variant]="alert.status !== 'ACTIVE' ? 'neutral' : alert.kind === 'EVACUATE' ? 'critical' : 'warning'">
                    <app-icon [name]="alert.status === 'ACTIVE' ? kinds[alert.kind].icon : 'circle-check'" [size]="14" />{{ alert.status === 'ACTIVE' ? kinds[alert.kind].title : 'Terminado' }}
                  </app-chip>
                  <b class="text-body min-w-0 grow">{{ alert.zoneLabel }}</b>
                </div>
                <span class="text-caption">{{ times(alert) }} · {{ views(alert) }} · {{ alert.updatedBy.name }}</span>
                @if (alert.status === 'ACTIVE' && alert.zoneRemoved) {
                  <app-notice variant="warning" icon="triangle-alert">La zona de este aviso se quitó del mapa. Sigue con su última forma hasta que lo cambies o lo termines.</app-notice>
                }
                @if (alert.status === 'ACTIVE' && alert.meetingPoint?.removed) {
                  <app-notice variant="warning" icon="triangle-alert">El punto de encuentro se quitó del mapa. La página muestra su último lugar.</app-notice>
                }
                @if (alert.status === 'ENDED' && alert.endMessage) {
                  <span class="text-caption">«{{ alert.endMessage }}»</span>
                }
                @if ($ending() === alert.id) {
                  <form class="flex flex-wrap items-end gap-2" novalidate (submit)="$event.preventDefault(); end(alert)">
                    <app-field class="min-w-0 grow" label="Mensaje de cierre" [for]="'community-end-' + alert.id">
                      <input app-input [id]="'community-end-' + alert.id" [attr.maxlength]="limits.endMessage" autocomplete="off" enterkeyhint="done" [value]="$endMessage()" (input)="$endMessage.set($any($event.target).value)" />
                    </app-field>
                    <button app-button type="submit" variant="destructive" [loading]="$busy() === alert.id">Terminar aviso</button>
                    <button app-button type="button" variant="text" (click)="$ending.set(null)">No</button>
                  </form>
                } @else if (alert.status === 'ACTIVE') {
                  <div class="flex flex-wrap gap-1">
                    <button app-button type="button" variant="text" [attr.aria-label]="'Enviar el aviso de ' + alert.zoneLabel" (click)="show(alert)"><app-icon name="share-2" [size]="18" />Enviar</button>
                    <button app-button type="button" variant="text" [attr.aria-label]="'Cambiar el aviso de ' + alert.zoneLabel" (click)="edit(alert)"><app-icon name="pencil" [size]="18" />Cambiar</button>
                    <button app-button type="button" variant="text" [attr.aria-label]="'Terminar el aviso de ' + alert.zoneLabel" (click)="askEnd(alert)"><app-icon name="circle-check" [size]="18" />Terminar aviso</button>
                  </div>
                }
              </li>
            }
          </ul>
        </section>
      }

      <ng-container sheetActions>
        @if ($shown()) {
          <button app-button type="button" variant="outline" (click)="another()">Otro aviso</button>
          <button app-button type="button" (click)="close()">Listo</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="$editing() ? cancelEdit() : close()">{{ $editing() ? 'Cancelar' : 'Volver' }}</button>
          <button app-button type="button" [disabled]="!$zones().length && !$editing()" [loading]="$saving()" (click)="submit()">
            <app-icon [name]="$editing() ? 'check' : 'megaphone'" [size]="20" />{{ $editing() ? 'Guardar cambios' : 'Publicar aviso' }}
          </button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class CommunityAlertsSheetComponent {
  readonly #api = inject(CommunityAlertsApi);
  readonly #settingsApi = inject(CommunityAlertSettingsApi);
  readonly #mapApi = inject(TacticalMapApi);
  readonly #toast = inject(ToastService);

  /** La emergencia; `null` cierra la hoja. */
  readonly $incidentId = input<string | null>(null, { alias: 'incidentId' });
  /** La zona tocada en el mapa (si se abre desde ella). */
  readonly $markId = input<string | null>(null, { alias: 'markId' });
  /** Un simulacro: se avisa que la página lo dirá. */
  readonly $drill = input(false, { alias: 'drill' });
  /** Quien la usa pone el id en `null`. */
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly kinds = COMMUNITY_ALERT_KINDS;
  protected readonly limits = COMMUNITY_ALERT_LIMITS;
  protected readonly channelLabels = DESTINATION_CHANNEL_LABELS;
  protected readonly clock = (iso: string) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  protected readonly kindOptions: SegmentedOption<CommunityAlertKind>[] = (['SHELTER', 'EVACUATE'] as const).map((value) => ({ value, label: COMMUNITY_ALERT_KINDS[value].title }));
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected readonly $marks = signal<readonly TacticalMark[]>([]);
  protected readonly $mapLoaded = signal(false);
  protected readonly $alerts = signal<CommunityAlert[]>([]);
  protected readonly $destinations = signal<readonly CommunityAlertDestination[]>([]);
  protected readonly $draft = signal<Draft>(emptyDraft());
  /** El aviso que se está cambiando (con su `version`). */
  protected readonly $editing = signal<CommunityAlert | null>(null);
  /** El aviso que se muestra listo para enviar (el recién publicado o «Enviar» de la lista). */
  readonly #shownId = signal<string | null>(null);
  protected readonly $shown = computed(() => this.$alerts().find((a) => a.id === this.#shownId()) ?? null);
  protected readonly $qr = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $ending = signal<string | null>(null);
  protected readonly $endMessage = signal('');
  /** El aviso que se está terminando, o `senapred`. */
  protected readonly $busy = signal<string | null>(null);
  /** Un id por intento: si se reintenta el mismo, el backend responde el aviso ya creado. */
  #attemptId = crypto.randomUUID();
  /** La zona tocada en el mapa: se usa una sola vez por apertura (después, «Otro aviso» elige una libre). */
  #preset: string | null = null;
  #alertsLoaded = false;
  #started = false;
  /** El token solo viene al crear: lo guardamos para el enlace del recién publicado mientras la lista no lo trae. */
  readonly #created = new Map<string, Pick<CommunityAlert, 'url' | 'shareText'>>();

  /** Las zonas vivas sobre las que se puede avisar. */
  protected readonly $zones = computed(() => this.$marks().filter((mark) => isAlertableZone(mark)));
  protected readonly $meetings = computed(() => meetingCandidates(this.$marks()));
  protected readonly $zoneLive = computed(() => this.$zones().some((zone) => zone.id === this.$draft().markId));

  readonly #rooms = computed(() => {
    const id = this.$incidentId();
    return id ? [`incident:${id}`] : [];
  });

  constructor() {
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        if (!id) return;
        this.$alerts.set([]);
        this.$marks.set([]);
        this.$mapLoaded.set(false);
        this.#reset();
        this.#preset = this.$markId();
        this.#alertsLoaded = false;
        this.#started = false;
        this.#settingsApi.get().subscribe({ next: (settings) => this.$destinations.set(settings.destinations), error: () => this.$destinations.set([]) });
      });
    });

    const realtime = inject(RealtimeService);
    // Los avisos: al abrir, con cada cambio (publicar, cambiar, terminar, vistas), con el cierre operativo y de respaldo.
    merge(toObservable(this.$incidentId), realtime.watch({ rooms: () => this.#rooms(), types: ['community-alert.updated', 'incident.updated'], pollMs: REFRESH_MS }))
      .pipe(
        switchMap(() => {
          const id = this.$incidentId();
          return id ? this.#api.list(id).pipe(catchError(() => of(null))) : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((alerts) => {
        if (alerts) this.#setAlerts(alerts);
        this.#alertsLoaded = true;
        this.#maybeStart();
      });
    // Las zonas del mapa táctico, al día con lo que dibuja el mando.
    merge(toObservable(this.$incidentId), realtime.watch({ rooms: () => this.#rooms(), types: ['tactical-map.updated'], pollMs: REFRESH_MS }))
      .pipe(
        switchMap(() => {
          const id = this.$incidentId();
          return id ? this.#mapApi.get(id).pipe(catchError(() => of(null))) : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((map) => {
        if (map && map.incidentId === this.$incidentId()) this.$marks.set(map.marks);
        this.$mapLoaded.set(true);
        this.#maybeStart();
      });
  }

  protected zoneName(zone: TacticalMark): string {
    const taken = this.$alerts().some((a) => a.status === 'ACTIVE' && a.markId === zone.id && a.id !== this.$editing()?.id);
    return `${zoneOptionLabel(zone)}${taken ? ' · ya tiene aviso' : ''}`;
  }

  protected times(alert: CommunityAlert): string {
    return alertTimesText(alert);
  }

  protected views(alert: CommunityAlert): string {
    return alertViewsText(alert);
  }

  protected patch(change: Partial<Draft>) {
    this.$draft.update((draft) => ({ ...draft, ...change }));
    this.$problem.set(null);
  }

  protected pickZone(markId: string) {
    const mark = this.$marks().find((m) => m.id === markId);
    const draft = this.$draft();
    const kind = this.$editing() ? draft.kind : suggestedKind(mark?.kind);
    // Si los textos siguen siendo los sugeridos, siguen al tipo nuevo; el nombre de la zona, a la zona nueva.
    const texts = kind !== draft.kind && this.#untouched(draft) ? this.#texts(kind) : {};
    const zoneLabel = !draft.zoneLabel.trim() || draft.zoneLabel === this.#suggestedLabelFor(draft.markId) ? suggestedZoneLabel(mark ?? { kind: 'AREA' }) : draft.zoneLabel;
    this.patch({ markId, kind, zoneLabel, ...texts });
  }

  protected pickKind(kind: CommunityAlertKind) {
    const draft = this.$draft();
    if (kind === draft.kind) return;
    this.patch({ kind, ...(this.#untouched(draft) ? this.#texts(kind) : {}), ...(kind === 'SHELTER' ? { meetingMarkId: '', meetingLabel: '' } : {}) });
    if (kind === 'EVACUATE' && !draft.meetingMarkId && this.$meetings().length === 1) this.pickMeeting(this.$meetings()[0].id);
  }

  protected pickMeeting(markId: string) {
    const mark = this.$marks().find((m) => m.id === markId);
    this.patch({ meetingMarkId: markId, meetingLabel: markId ? meetingLabelOf(mark) : '' });
  }

  protected setStep(index: number, value: string) {
    this.$draft.update((draft) => ({ ...draft, steps: draft.steps.map((step, i) => (i === index ? value : step)) }));
  }

  protected addStep() {
    const index = this.$draft().steps.length;
    this.$draft.update((draft) => ({ ...draft, steps: [...draft.steps, ''] }));
    setTimeout(() => document.getElementById(`community-step-${index}`)?.focus());
  }

  protected removeStep(index: number) {
    this.$draft.update((draft) => ({ ...draft, steps: draft.steps.filter((_, i) => i !== index) }));
  }

  protected submit() {
    const id = this.$incidentId();
    if (!id || this.$saving()) return;
    const draft = this.$draft();
    const zoneLabel = draft.zoneLabel.trim();
    const instruction = draft.instruction.trim();
    if (!draft.markId) return this.$problem.set('Elige la zona del mapa.');
    if (!zoneLabel) return this.#require('Escribe el nombre público de la zona.', 'community-zone-label');
    if (!instruction) return this.#require('Escribe la instrucción para los vecinos.', 'community-instruction');
    const meetingLabel = draft.meetingLabel.trim();
    if (draft.kind === 'EVACUATE' && draft.meetingMarkId && !meetingLabel) return this.#require('Escribe el nombre del punto de encuentro.', 'community-meeting-label');
    const body = {
      markId: draft.markId,
      kind: draft.kind,
      zoneLabel,
      instruction,
      detail: draft.detail.trim() || null,
      steps: draft.steps.map((step) => step.trim()).filter(Boolean),
      meetingPoint: draft.kind === 'EVACUATE' && draft.meetingMarkId ? { label: meetingLabel, markId: draft.meetingMarkId } : null,
    };
    const editing = this.$editing();
    this.$saving.set(true);
    this.$problem.set(null);
    const request = editing ? this.#api.update(id, editing.id, { ...body, version: editing.version }) : this.#api.create(id, { id: this.#attemptId, ...body });
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (alert) => {
        if (alert.url) this.#created.set(alert.id, { url: alert.url, shareText: alert.shareText });
        this.#setAlerts([alert, ...this.$alerts().filter((a) => a.id !== alert.id)]);
        this.$editing.set(null);
        this.#attemptId = crypto.randomUUID();
        this.#shownId.set(alert.id);
        this.$qr.set(false);
        this.#toast.show(editing ? 'Aviso cambiado. La página lo muestra al instante.' : 'Aviso publicado. Envíalo a los vecinos.', 'success');
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        if (code === 'STALE_COMMUNITY_ALERT' && details['current']) this.edit(details['current'] as CommunityAlert);
        if (code === 'ZONE_ALREADY_ALERTED' && typeof details['alertId'] === 'string') {
          const existing = this.$alerts().find((a) => a.id === details['alertId']);
          if (existing) this.edit(existing);
        }
        this.$problem.set(communityAlertErrorText(code, status, details));
      },
    });
  }

  protected show(alert: CommunityAlert) {
    this.$editing.set(null);
    this.$qr.set(false);
    this.#shownId.set(alert.id);
  }

  protected edit(alert: CommunityAlert) {
    this.#shownId.set(null);
    this.$editing.set(alert);
    this.$problem.set(null);
    this.$draft.set({
      markId: alert.markId,
      kind: alert.kind,
      zoneLabel: alert.zoneLabel,
      instruction: alert.instruction,
      detail: alert.detail ?? '',
      steps: [...alert.steps],
      meetingMarkId: alert.meetingPoint?.markId ?? '',
      meetingLabel: alert.meetingPoint?.label ?? '',
    });
    setTimeout(() => this.#focus('community-instruction'));
  }

  /** Vuelve a la vista para enviar del aviso que se cambiaba (si sigue vigente) o a uno nuevo. */
  protected cancelEdit() {
    const editing = this.$editing();
    this.$editing.set(null);
    this.$problem.set(null);
    const current = editing && this.$alerts().find((a) => a.id === editing.id && a.status === 'ACTIVE');
    if (current) return this.show(current);
    this.#startDraft();
  }

  protected another() {
    this.#reset();
    this.#startDraft();
  }

  protected askEnd(alert: CommunityAlert) {
    this.$ending.set(alert.id);
    this.$endMessage.set(DEFAULT_END_MESSAGE[alert.kind]);
    setTimeout(() => this.#focus(`community-end-${alert.id}`));
  }

  protected end(alert: CommunityAlert) {
    const id = this.$incidentId();
    if (!id || this.$busy()) return;
    const message = this.$endMessage().trim();
    this.$busy.set(alert.id);
    this.#api
      .end(id, alert.id, message && message !== DEFAULT_END_MESSAGE[alert.kind] ? message : undefined)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.$ending.set(null);
          this.#setAlerts(this.$alerts().map((a) => (a.id === saved.id ? saved : a)));
          // Si se estaba cambiando, ya no hay nada que cambiar: un aviso nuevo.
          if (this.$editing()?.id === saved.id) {
            this.$editing.set(null);
            this.#startDraft();
          }
          this.#toast.show(`Aviso de ${saved.zoneLabel} terminado. La página muestra el cierre por 6 horas.`, 'success');
        },
        error: (error) => this.#fail(error),
      });
  }

  /** Registra el pedido en la bitácora, copia el texto y descarga la zona. */
  protected senapred(alert: CommunityAlert) {
    const id = this.$incidentId();
    if (!id || this.$busy()) return;
    this.$busy.set('senapred');
    this.#api
      .senapredRequest(id, alert.id, crypto.randomUUID())
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: async ({ requestedAt }) => {
          this.#setAlerts(this.$alerts().map((a) => (a.id === alert.id ? { ...a, lastSenapredRequestAt: requestedAt } : a)));
          const mark = this.$marks().find((m) => m.id === alert.markId);
          if (mark) download(`zona-${slug(alert.zoneLabel)}.geojson`, zoneGeoJson(alert, mark.geometry), 'application/geo+json');
          const copied = await navigator.clipboard?.writeText(senapredRequestText(alert)).then(
            () => true,
            () => false,
          );
          this.#toast.show(
            copied ? `Pedido preparado: el texto quedó copiado${mark ? ' y la zona se descargó' : ''}. Envíalo a la dirección regional de SENAPRED.` : 'Pedido registrado. No pudimos copiar el texto: cópialo desde el aviso.',
            copied ? 'success' : 'warning',
          );
        },
        error: (error) => this.#fail(error),
      });
  }

  protected destinationUrl(destination: CommunityAlertDestination, alert: CommunityAlert): string {
    const text = alert.shareText ?? '';
    return destination.channel === 'EMAIL' ? mailtoUrl(destination.address, `${alert.isDrill ? 'SIMULACRO · ' : ''}${COMMUNITY_ALERT_KINDS[alert.kind].title} · ${alert.zoneLabel}`, text) : whatsappUrl(destination.address, text);
  }

  protected async copy(text: string | null, done: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.#toast.show(done, 'success');
    } catch {
      this.#toast.show('No pudimos copiar. Mantén presionado el texto para copiarlo.', 'warning');
    }
  }

  protected async share(alert: CommunityAlert) {
    if (!alert.url) return;
    try {
      await navigator.share({ title: `${COMMUNITY_ALERT_KINDS[alert.kind].title} · ${alert.zoneLabel}`, text: alert.shareText ?? undefined, url: alert.url });
    } catch {
      // Cerró el menú de compartir: no es un error.
    }
  }

  protected close() {
    this.$dismiss.emit();
  }

  /** Al abrir, cuando ya están el mapa y los avisos: así la zona tocada que ya tiene aviso muestra ese. */
  #maybeStart() {
    if (this.#started || !this.$mapLoaded() || !this.#alertsLoaded || !this.$incidentId()) return;
    this.#started = true;
    this.#startDraft();
  }

  /** Un borrador nuevo: la zona tocada (o la primera sin aviso), su tipo sugerido y los textos de ese tipo. */
  #startDraft() {
    const zones = this.$zones();
    const free = (zone: TacticalMark) => !this.$alerts().some((a) => a.status === 'ACTIVE' && a.markId === zone.id);
    const preset = this.#preset;
    this.#preset = null;
    const mark = zones.find((z) => z.id === preset) ?? zones.find(free) ?? zones[0];
    if (!mark) return;
    // La zona tocada ya tiene aviso: se muestra ese, listo para enviar, cambiar o terminar.
    const existing = preset === mark.id ? this.$alerts().find((a) => a.status === 'ACTIVE' && a.markId === mark.id) : undefined;
    if (existing) return this.show(existing);
    const kind = suggestedKind(mark.kind);
    this.$draft.set({ ...emptyDraft(), markId: mark.id, kind, zoneLabel: suggestedZoneLabel(mark), ...this.#texts(kind) });
    if (kind === 'EVACUATE' && this.$meetings().length === 1) this.pickMeeting(this.$meetings()[0].id);
    setTimeout(() => this.#focus(this.$draft().zoneLabel ? 'community-instruction' : 'community-zone-label'));
  }

  #texts(kind: CommunityAlertKind): Pick<Draft, 'instruction' | 'detail' | 'steps'> {
    const texts = SUGGESTED_TEXTS[kind];
    return { instruction: texts.instruction, detail: texts.detail, steps: [...texts.steps] };
  }

  /** Los textos siguen siendo los sugeridos de su tipo (nadie los tocó). */
  #untouched(draft: Draft): boolean {
    const texts = SUGGESTED_TEXTS[draft.kind];
    return draft.instruction === texts.instruction && draft.detail === texts.detail && draft.steps.join('\n') === texts.steps.join('\n');
  }

  #suggestedLabelFor(markId: string): string {
    const mark = this.$marks().find((m) => m.id === markId);
    return mark ? suggestedZoneLabel(mark) : '';
  }

  #require(message: string, field: string) {
    this.$problem.set(message);
    this.#focus(field);
  }

  /** Deja el campo listo, con su texto seleccionado (se reemplaza escribiendo). */
  #focus(id: string) {
    const field = document.getElementById(id) as HTMLInputElement | null;
    field?.focus();
    field?.select();
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(communityAlertErrorText(code, status, details), 'warning');
  }

  /** La lista no trae el token: el enlace del recién publicado se conserva con el que vino al crear. */
  #setAlerts(alerts: CommunityAlert[]) {
    this.$alerts.set(alerts.map((alert) => (alert.url ? alert : { ...alert, ...(alert.status === 'ACTIVE' ? this.#created.get(alert.id) : {}) })));
  }

  #reset() {
    this.$draft.set(emptyDraft());
    this.$editing.set(null);
    this.#shownId.set(null);
    this.$qr.set(false);
    this.$problem.set(null);
    this.$ending.set(null);
    this.#attemptId = crypto.randomUUID();
  }
}

function emptyDraft(): Draft {
  return { markId: '', kind: 'SHELTER', zoneLabel: '', instruction: '', detail: '', steps: [], meetingMarkId: '', meetingLabel: '' };
}

function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'aviso'
  );
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
