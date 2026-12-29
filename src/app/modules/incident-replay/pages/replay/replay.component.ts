import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ReviewCategory, ReviewItemKind } from 'src/app/core/api/operations/models';
import {
  clock,
  clockSeconds,
  IncidentReplay,
  IncidentReplayApi,
  IncidentReplayTracks,
  MILESTONE_SHORT,
  milestoneAlarm,
  MS_PER_SECOND_AT_X1,
  replayCenter,
  replayEntries,
  replayErrorText,
  ReplayExport,
  ReplayPersonTrack,
  replayTitle,
  responderShapesAt,
  SPEEDS,
  tacticalMapAt,
  toMs,
  TrackPoint,
  trackOf,
  vehicleMarkersAt,
} from 'src/app/shared/incident-replay';
import { ITEM_KIND_LABELS, REVIEW_CATEGORIES } from 'src/app/shared/reviews';
import { printSheet } from 'src/app/shared/service-record/print-sheet';
import { TacticalMapComponent } from 'src/app/shared/tactical-map';
import {
  ButtonComponent,
  DrillBannerComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  MapMarker,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TimelineMark,
  TimelineScrubberComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import { ReplayPrintComponent } from '../../ui/replay-print.component';

/** Cada cuánto avanza el reloj al reproducir: 4 cuadros por segundo bastan para ver moverse los carros. */
const FRAME_MS = 250;

/**
 * La repetición de una emergencia cerrada (T-155 · contrato 71), según la lámina `innovacion/Repeticion.dc.html`: el
 * mapa táctico en el momento elegido (marcas, viento, carros y voluntarios), la bitácora hasta ese momento, la barra con
 * los hitos y sus saltos, los comentarios para la revisión y el registro imprimible para la fiscalía.
 */
@Component({
  selector: 'app-incident-replay',
  imports: [
    ButtonComponent,
    DrillBannerComponent,
    FieldComponent,
    FormSheetComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    ReplayPrintComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    TacticalMapComponent,
    TimelineScrubberComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground', '(keydown)': 'onKey($event)' },
  template: `
    <header class="border-border bg-card flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
      <button app-icon-button icon="arrow-left" label="Volver" variant="ghost" (click)="back()"></button>
      <div class="flex min-w-0 grow flex-col">
        <span class="text-label text-muted-foreground uppercase">Repetición</span>
        <h1 class="font-display text-card-title truncate font-bold">{{ $title() }}</h1>
        <span class="text-caption text-muted-foreground">Revisión post-emergencia · {{ $names() ? 'con nombres (cada lectura queda registrada)' : 'datos personales ocultos' }}</span>
      </div>
      @if ($replay(); as replay) {
        @if (replay.canShowNames) {
          <label class="text-body flex items-center gap-2">
            Mostrar nombres
            <app-toggle [checked]="$names()" ariaLabel="Mostrar nombres" (changed)="$names.set($event)" />
          </label>
        }
        <button app-button type="button" variant="outline" [loading]="$exporting()" (click)="exportRecord()"><app-icon name="printer" [size]="20" />Exportar registro</button>
      }
    </header>

    @if ($replay(); as replay) {
      @if (replay.isDrill) {
        <app-drill-banner compact text="Simulacro: no es una emergencia real." />
      }
      <div class="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
        <div class="flex min-h-96 min-w-0 flex-1 flex-col gap-3">
          @if ($center(); as center) {
            <app-tactical-map
              class="rounded-card border-border min-h-0 flex-1 border"
              [label]="'Mapa de la repetición a las ' + $clock()"
              [center]="center"
              [map]="$map()"
              [markers]="$markers()"
              [responders]="$responders()" />
          } @else {
            <app-notice variant="info">Esta emergencia no tiene ubicación ni recorridos: la repetición sigue en la bitácora.</app-notice>
          }
          @if ($tracksLoading()) {
            <p class="text-caption text-muted-foreground">Cargando los recorridos…</p>
          } @else if (!replay.hasTracks) {
            <p class="text-caption text-muted-foreground">No hubo GPS en esta emergencia: los carros no se mueven en el mapa.</p>
          }
        </div>

        <aside class="bg-card border-border rounded-card flex min-h-0 shrink-0 flex-col gap-3 border p-4 lg:w-96" aria-label="Bitácora de la repetición">
          <p class="font-mono text-screen-title font-bold" aria-live="off">{{ $clock() }}</p>
          <h2><app-section-label>Bitácora hasta este momento</app-section-label></h2>
          @if ($freeTextNotice()) {
            <p class="text-caption text-muted-foreground">Hay notas escritas a mano: pueden contener datos personales.</p>
          }
          <ol class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto" aria-label="Bitácora">
            @for (entry of $visible(); track entry.id) {
              <li class="rounded-tile text-body flex gap-3 border px-3 py-2" [class]="entryClass(entry)">
                <span class="text-muted-foreground shrink-0 font-mono">{{ time(entry.t) }}</span>
                <span class="min-w-0">
                  @if (entry.kind === 'comment') {
                    <span class="font-bold">Comentario{{ entry.author ? ' de ' + entry.author : '' }}: </span>
                  } @else if (entry.alarm) {
                    <app-icon class="text-accent mr-1 inline align-text-bottom" name="siren" [size]="16" />
                  }
                  <span [class.italic]="entry.hidden" [class.font-bold]="entry.important || !!entry.milestone">{{ entry.text }}</span>
                  @if (entry.freeText && !replay.names && !entry.hidden) {
                    <span class="text-caption text-muted-foreground"> · escrito a mano</span>
                  }
                </span>
              </li>
            } @empty {
              <li class="text-body text-muted-foreground">Todavía no hay registros a esta hora.</li>
            }
          </ol>
          @if (replay.canComment) {
            <button app-button type="button" variant="tonal" (click)="openComment()"><app-icon name="message-square-plus" [size]="20" />Comentar en {{ $clock() }}</button>
          } @else {
            <p class="text-caption text-muted-foreground">Comentan quien firma el parte y quien estuvo a cargo, con la revisión abierta.</p>
          }
        </aside>
      </div>

      <footer class="border-border bg-card flex flex-col gap-3 border-t px-4 py-3">
        <div class="flex flex-wrap items-center gap-3">
          <button app-button type="button" variant="primary" [attr.aria-label]="$playing() ? 'Pausar' : 'Reproducir'" (click)="togglePlay()">
            <app-icon [name]="$playing() ? 'pause' : 'play'" [size]="20" />{{ $playing() ? 'Pausar' : 'Reproducir' }}
          </button>
          <app-segmented class="w-48" label="Velocidad" [options]="speeds" [value]="$speed()" (valueChange)="$speed.set($event)" />
          <span class="text-caption text-muted-foreground font-mono">{{ time($from()) }}</span>
          <app-timeline-scrubber
            class="min-w-60 flex-1"
            label="Momento de la emergencia"
            [min]="$from()"
            [max]="$to()"
            [value]="$t()"
            [valueText]="$clock()"
            [marks]="$marks()"
            (valueChange)="seek($event)" />
          <span class="text-caption text-muted-foreground font-mono">{{ time($to()) }}</span>
        </div>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Saltar a un hito">
          @for (milestone of replay.milestones; track milestone.eventId + milestone.type) {
            @let at = ms(milestone.at);
            <button app-button type="button" [variant]="isCurrent(at) ? 'primary' : 'tonal'" [attr.aria-label]="'Ir a ' + milestone.label" (click)="jump(at)">
              @if (alarm(milestone.type)) {
                <app-icon name="siren" [size]="16" />
              }
              {{ short[milestone.type] }} · {{ time(at) }}
            </button>
          }
        </div>
      </footer>

      <!-- Comentario en el momento actual: un ítem de la revisión (contrato 39) con «at». -->
      <app-form-sheet [open]="$commentOpen()" [title]="'Comentario en ' + $commentAt()" description="Queda en la revisión post-emergencia, en este momento." (dismiss)="$commentOpen.set(false)">
        <div class="flex flex-col gap-3">
          <app-field label="Comentario" for="replay-comment-text">
            <input
              app-input
              id="replay-comment-text"
              maxlength="500"
              autocomplete="off"
              enterkeyhint="send"
              placeholder="Por ejemplo: ¿por qué la entrada con ERA tardó 6 min tras el 6-3?"
              [value]="$commentText()"
              (input)="$commentText.set($any($event.target).value)" />
          </app-field>
          <app-segmented label="Tipo de comentario" [options]="kinds" [value]="$commentKind()" (valueChange)="$commentKind.set($event)" />
          <app-field label="Tema" for="replay-comment-category">
            <select app-select id="replay-comment-category" [value]="$commentCategory()" (change)="$commentCategory.set($any($event.target).value)">
              @for (category of categories; track category.value) {
                <option [value]="category.value">{{ category.label }}</option>
              }
            </select>
          </app-field>
        </div>
        <ng-container sheetActions>
          <button app-button type="button" variant="outline" (click)="$commentOpen.set(false)">Cancelar</button>
          <button app-button type="button" [disabled]="!$commentText().trim()" [loading]="$saving()" (click)="saveComment()">Guardar comentario</button>
        </ng-container>
      </app-form-sheet>

      <div #sheet class="hidden">
        <app-replay-print [replay]="replay" [entries]="$entries()" [export]="$record()" />
      </div>
    } @else if ($error(); as error) {
      <div class="p-4"><app-notice variant="warning">{{ error }}</app-notice></div>
    } @else {
      <p class="text-body text-muted-foreground p-4">Cargando la repetición…</p>
    }
  `,
})
export class IncidentReplayComponent {
  readonly #api = inject(IncidentReplayApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  /** De la ruta `/replay/:incidentId`. */
  readonly incidentId = input.required<string>();
  /** `?at=` (ISO): «Ver en la repetición» desde la revisión abre en ese momento. */
  readonly at = input<string | undefined>(undefined);

  protected readonly short = MILESTONE_SHORT;
  protected readonly speeds: SegmentedOption<string>[] = SPEEDS.map((s) => ({ value: String(s.value), label: s.label }));
  protected readonly kinds: SegmentedOption<ReviewItemKind>[] = [
    { value: 'IMPROVE', label: ITEM_KIND_LABELS.IMPROVE },
    { value: 'WORKED', label: ITEM_KIND_LABELS.WORKED },
  ];
  protected readonly categories = REVIEW_CATEGORIES;

  protected readonly $names = signal(false);
  protected readonly $t = signal(0);
  protected readonly $playing = signal(false);
  protected readonly $speed = signal('1');

  readonly #replay = rxResource({ params: () => ({ id: this.incidentId(), names: this.$names() }), stream: ({ params }) => this.#api.replay(params.id, params.names) });
  readonly #tracks = rxResource({ params: () => ({ id: this.incidentId(), names: this.$names() }), stream: ({ params }) => this.#api.tracks(params.id, params.names) });

  // Al cambiar «Mostrar nombres» se vuelve a pedir: mientras llega, se sigue mostrando lo anterior.
  readonly #lastReplay = signal<IncidentReplay | null>(null);
  readonly #lastTracks = signal<IncidentReplayTracks | null>(null);
  protected readonly $replay = this.#lastReplay.asReadonly();
  protected readonly $error = computed(() => {
    const error = this.#replay.error() as HttpErrorResponse | undefined;
    return error ? replayErrorText(error.error?.code, error.status) : null;
  });
  protected readonly $tracksLoading = computed(() => this.#tracks.isLoading());
  protected readonly $title = computed(() => {
    const replay = this.$replay();
    return replay ? replayTitle(replay) : 'Emergencia';
  });
  protected readonly $from = computed(() => {
    const replay = this.$replay();
    return replay ? toMs(replay.range.from) : 0;
  });
  protected readonly $to = computed(() => {
    const replay = this.$replay();
    return replay ? toMs(replay.range.to) : 0;
  });
  protected readonly $clock = computed(() => clockSeconds(this.$t()));

  readonly #vehicleTracks = computed(() => {
    const tracks = this.#lastTracks();
    return new Map<string, readonly TrackPoint[]>((tracks?.vehicles ?? []).map((v) => [v.dispatchId, trackOf(v.points)]));
  });
  readonly #peopleTracks = computed<ReplayPersonTrack[]>(() => {
    const tracks = this.#lastTracks();
    if (!tracks) return [];
    return [
      ...tracks.people.map((p) => ({ key: p.key, label: p.name ?? p.label, track: trackOf(p.points) })),
      ...tracks.searchTeams.map((team) => ({ key: `team:${team.teamId}`, label: team.name, track: trackOf(team.points) })),
    ].filter((p) => p.track.length > 0);
  });

  protected readonly $center = computed(() => {
    const replay = this.$replay();
    return replay ? replayCenter(replay, this.#vehicleTracks()) : null;
  });
  protected readonly $map = computed(() => {
    const replay = this.$replay();
    return replay ? tacticalMapAt(replay, this.$t()) : null;
  });
  protected readonly $markers = computed<MapMarker[]>(() => {
    const replay = this.$replay();
    const center = this.$center();
    if (!replay) return [];
    const incident: MapMarker[] = center ? [{ id: 'replay-incident', kind: 'incident', point: center, label: replay.addressLabel ?? 'Emergencia', title: replay.addressLabel ?? 'Emergencia', tone: 'alarm' }] : [];
    return [...incident, ...vehicleMarkersAt(replay.vehicles, this.#vehicleTracks(), this.$t())];
  });
  protected readonly $responders = computed(() => responderShapesAt(this.#peopleTracks(), this.$t()));

  protected readonly $entries = computed(() => {
    const replay = this.$replay();
    return replay ? replayEntries(replay) : [];
  });
  /** Lo más nuevo arriba, hasta el momento elegido. */
  protected readonly $visible = computed(() => {
    const t = this.$t();
    return this.$entries()
      .filter((entry) => entry.t <= t)
      .reverse();
  });
  protected readonly $freeTextNotice = computed(() => {
    const replay = this.$replay();
    return !!replay && !replay.names && replay.freeTextMode === 'SHOW' && replay.log.some((line) => line.freeText);
  });
  protected readonly $marks = computed<TimelineMark[]>(() =>
    (this.$replay()?.milestones ?? []).map((m) => ({ at: toMs(m.at), label: `${MILESTONE_SHORT[m.type]} · ${clock(toMs(m.at))}`, alarm: milestoneAlarm(m.type) })),
  );

  protected readonly $commentOpen = signal(false);
  protected readonly $commentAt = signal('');
  protected readonly $commentKind = signal<ReviewItemKind>('IMPROVE');
  protected readonly $commentCategory = signal<ReviewCategory>('RESPONSE');
  protected readonly $commentText = signal('');
  protected readonly $saving = signal(false);
  #commentMs = 0;

  protected readonly $exporting = signal(false);
  protected readonly $record = signal<ReplayExport | null>(null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  #started = false;

  constructor() {
    effect(() => {
      if (this.#replay.hasValue()) this.#lastReplay.set(this.#replay.value());
    });
    effect(() => {
      if (this.#tracks.hasValue()) this.#lastTracks.set(this.#tracks.value());
    });
    // Al cargar, se ubica en `?at=` o en el despacho (no en el llamado: los primeros minutos suelen estar vacíos).
    effect(() => {
      const replay = this.$replay();
      if (!replay || this.#started) return;
      this.#started = true;
      const requested = this.at() ? toMs(this.at()!) : NaN;
      const dispatch = replay.milestones.find((m) => m.type === 'DISPATCH');
      const start = Number.isFinite(requested) ? requested : dispatch ? toMs(dispatch.at) : toMs(replay.range.from);
      untracked(() => this.$t.set(this.#clamp(start)));
    });

    const timer = setInterval(() => {
      if (!this.$playing()) return;
      const next = this.$t() + FRAME_MS * MS_PER_SECOND_AT_X1 / 1000 * Number(this.$speed());
      if (next >= this.$to()) {
        this.$t.set(this.$to());
        this.$playing.set(false);
      } else this.$t.set(next);
    }, FRAME_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  #clamp(at: number): number {
    return Math.min(this.$to(), Math.max(this.$from(), at));
  }

  protected ms(iso: string): number {
    return toMs(iso);
  }

  protected time(ms: number): string {
    return clock(ms);
  }

  protected alarm = milestoneAlarm;

  protected isCurrent(at: number): boolean {
    return Math.abs(this.$t() - at) < 30_000;
  }

  protected entryClass(entry: { kind: string; alarm: boolean }): string {
    if (entry.kind === 'comment') return 'border-primary bg-primary-muted text-primary-muted-foreground';
    if (entry.alarm) return 'border-accent bg-background';
    return 'border-border bg-background';
  }

  protected togglePlay() {
    if (!this.$playing() && this.$t() >= this.$to()) this.$t.set(this.$from());
    this.$playing.update((p) => !p);
  }

  protected seek(at: number) {
    this.$t.set(this.#clamp(at));
  }

  protected jump(at: number) {
    this.$playing.set(false);
    this.seek(at);
  }

  /** Barra espaciadora: reproducir o pausar. Flechas: un minuto (o 10 s con Mayúscula). No si se está escribiendo. */
  protected onKey(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable]') || this.$commentOpen()) return;
    if (event.key === ' ') {
      event.preventDefault();
      this.togglePlay();
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const step = (event.shiftKey ? 10_000 : 60_000) * (event.key === 'ArrowRight' ? 1 : -1);
      this.seek(this.$t() + step);
    }
  }

  protected openComment() {
    this.$playing.set(false);
    this.#commentMs = Math.floor(this.$t() / 1000) * 1000;
    this.$commentAt.set(clockSeconds(this.#commentMs));
    this.$commentText.set('');
    this.$commentOpen.set(true);
  }

  protected saveComment() {
    const text = this.$commentText().trim();
    if (!text || this.$saving()) return;
    this.$saving.set(true);
    this.#api
      .comment(this.incidentId(), crypto.randomUUID(), { kind: this.$commentKind(), category: this.$commentCategory(), text, at: new Date(this.#commentMs).toISOString() })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.$commentOpen.set(false);
          this.#toast.show('Comentario guardado en la revisión.', 'success');
          this.#replay.reload();
        },
        error: (error: HttpErrorResponse) => this.#toast.show(replayErrorText(error.error?.code, error.status), 'error'),
      });
  }

  /** Registra la exportación (número y huella) y abre la impresión del registro. */
  protected exportRecord() {
    const replay = this.$replay();
    if (!replay || this.$exporting()) return;
    const names = replay.names && replay.canExportWithNames;
    this.$exporting.set(true);
    this.#api
      .export(this.incidentId(), crypto.randomUUID(), names)
      .pipe(finalize(() => this.$exporting.set(false)))
      .subscribe({
        next: (record) => {
          this.$record.set(record);
          // Se espera un cuadro para que el documento oculto tenga el número y la huella antes de copiarlo.
          requestAnimationFrame(() =>
            printSheet(this.sheet()?.nativeElement.firstElementChild, `Registro ${record.number}`, { footer: true, note: `Registro ${record.number} · huella SHA-256 ${record.hash}` }),
          );
          if (replay.names && !names) this.#toast.show('El registro se exportó sin nombres: el cuerpo no permite exportarlo con nombres.', 'warning');
        },
        error: (error: HttpErrorResponse) => this.#toast.show(replayErrorText(error.error?.code, error.status), 'error'),
      });
  }

  back() {
    if (window.history.length > 1) window.history.back();
    else void this.#router.navigateByUrl('/home');
  }
}
