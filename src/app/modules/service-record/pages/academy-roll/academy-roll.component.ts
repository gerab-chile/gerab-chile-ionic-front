import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, firstValueFrom, map, Observable, skip, Subject, switchMap, tap } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { RealtimeService } from 'src/app/core/services/realtime';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import { RollEntryRequestDto } from 'src/app/core/api/operations/models';
import { RealtimeEventType } from 'src/app/core/api/operations/models';
import { KIND_LABEL, MEETING_STATUS, MeetingRoll, MeetingsApi, meetingWhen } from 'src/app/shared/meetings';
import { ACADEMY_STATUS, academyWhen, AcademyRoll, ROLL_STATUS, RollEntry, RollEntryStatus, ServiceRecordApi, serviceRecordErrorText } from 'src/app/shared/service-record';
import { ChipVariant } from 'src/ui';
import { ButtonComponent, ChipComponent, ChoiceChipComponent, ConfirmService, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent, ToastService } from 'src/ui';

const SAVE_DEBOUNCE_MS = 800;

/** La lista de una academia (contrato 44) o de una citación (contrato 45), con la misma forma para la pantalla. */
interface RollView {
  title: string;
  line: string;
  state: 'draft' | 'open' | 'closed' | 'cancelled';
  status: Readonly<{ label: string; icon: string; tone: ChipVariant }>;
  entries: readonly RollEntry[];
  log: readonly { at: string; by: string | null; text: string }[];
}
interface RollSource {
  load(id: string): Observable<RollView>;
  save(id: string, entries: RollEntryRequestDto[], close: boolean): Observable<RollView>;
  reopen(id: string): Observable<RollView>;
  back: Readonly<{ link: string; query: Record<string, string> | null; label: string }>;
  noun: string;
  types: RealtimeEventType[];
  permission: string;
}

function academyView(roll: AcademyRoll): RollView {
  const a = roll.academy;
  const state = a.status === 'SCHEDULED' ? 'open' : a.status === 'CLOSED' ? 'closed' : 'cancelled';
  const line = [academyWhen(a), a.companyNumber ? `${a.companyNumber}ª Compañía` : 'Todo el cuerpo', a.place, a.stationName ? `marcador ${a.stationName}` : null].filter(Boolean).join(' · ');
  return { title: a.kindLabel, line, state, status: ACADEMY_STATUS[a.status], entries: roll.entries, log: roll.log };
}

function meetingView(roll: MeetingRoll): RollView {
  const m = roll.meeting;
  const state = m.status === 'SENT' ? 'open' : m.status === 'HELD' ? 'closed' : m.status === 'CANCELLED' ? 'cancelled' : 'draft';
  const line = [meetingWhen(m), KIND_LABEL[m.kind], m.place].filter(Boolean).join(' · ');
  return { title: m.title, line, state, status: MEETING_STATUS[m.status], entries: roll.entries, log: roll.log };
}
const ROLL_OPTIONS: readonly RollEntryStatus[] = ['PRESENT', 'ABSENT', 'EXCUSED'];

/**
 * «Pasar lista» de una academia (contrato 44) o de una citación (contrato 45, `data.rollOf: 'meeting'`): los citados, con quienes marcaron entrada en el marcador dentro del
 * horario ya presentes. Un toque por persona (se guarda solo) y «Todos presentes». «Cerrar la lista» completa a los que
 * faltan: presente si marcaron, con licencia si la tienen y ausente si no. Cada cambio queda en la bitácora.
 */
@Component({
  selector: 'app-academy-roll',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, RouterLink, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-col gap-1">
      <a app-button variant="text" class="self-start" [routerLink]="source.back.link" [queryParams]="source.back.query">
        <app-icon name="arrow-left" [size]="20" />
        {{ source.back.label }}
      </a>
      @if ($roll(); as roll) {
        <h1 app-heading>{{ roll.title }}</h1>
        <p class="text-body text-muted-foreground">{{ roll.line }}</p>
      } @else {
        <h1 app-heading>Pasar lista</h1>
      }
    </div>

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($roll(); as roll) {
      <div class="flex flex-wrap items-center gap-2">
        <app-chip [variant]="roll.status.tone"><app-icon [name]="roll.status.icon" [size]="14" />{{ roll.status.label }}</app-chip>
        <span class="text-body" role="status">{{ $counts().present }} presentes · {{ $counts().absent }} ausentes · {{ $counts().excused }} con licencia · {{ $counts().pending }} sin marcar</span>
        <span class="grow"></span>
        <span class="text-caption text-muted-foreground" aria-live="polite">{{ $saveState() }}</span>
      </div>

      @if (roll.state === 'cancelled') {
        <app-notice variant="info">Se anuló: no cuenta para la asistencia.</app-notice>
      } @else if (roll.state === 'draft') {
        <app-notice variant="info">Todavía no se envía: la lista se pasa después de enviarla.</app-notice>
      } @else if ($open()) {
        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="tonal" [disabled]="!$counts().pending" (click)="allPresent()">
            <app-icon name="user-check" [size]="20" />
            Todos presentes
          </button>
          <button app-button type="button" [loading]="$closing()" (click)="close()">
            <app-icon name="lock" [size]="20" />
            Cerrar la lista
          </button>
        </div>
      } @else if ($canReopen()) {
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$closing()" (click)="reopen()">
          <app-icon name="rotate-ccw" [size]="20" />
          Reabrir la lista
        </button>
      }

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border px-4 py-2" aria-label="Citados">
        @for (entry of $entries(); track entry.firefighterId) {
          <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-2.5 last:border-b-0">
            <div class="flex min-w-0 grow basis-52 flex-col">
              <b class="text-body">{{ entry.name }}</b>
              <span class="text-caption text-muted-foreground">
                @if (entry.registryNumber) {
                  <span class="font-mono">{{ entry.registryNumber }}</span> ·
                }
                {{ detail(entry) }}
              </span>
            </div>
            @if ($open()) {
              <div class="flex flex-wrap gap-1.5" role="group" [attr.aria-label]="'Asistencia de ' + entry.name">
                @for (option of options; track option) {
                  <button app-choice-chip [selected]="entry.status === option" (click)="mark(entry, option)">{{ label(option) }}</button>
                }
              </div>
            } @else if (entry.status) {
              <app-chip [variant]="rollTag(entry.status).tone"><app-icon [name]="rollTag(entry.status).icon" [size]="14" />{{ rollTag(entry.status).label }}</app-chip>
            }
          </div>
        } @empty {
          <span class="text-body text-muted-foreground py-2">Nadie citado.</span>
        }
      </section>

      @if (roll.log.length) {
        <section class="flex flex-col gap-1" aria-labelledby="roll-log">
          <app-section-label id="roll-log">Bitácora</app-section-label>
          @for (line of roll.log; track $index) {
            <span class="text-caption text-muted-foreground"><span class="font-mono">{{ clock(line.at) }}</span> · {{ line.text }}{{ line.by ? ' · ' + line.by : '' }}</span>
          }
        </section>
      }
    } @else if (!$error()) {
      <app-list-skeleton rows="6" label="Cargando la lista…" />
    }
  `,
})
export class AcademyRollComponent {
  readonly #academies = inject(ServiceRecordApi);
  readonly #meetings = inject(MeetingsApi);
  protected readonly source: RollSource =
    inject(ActivatedRoute).snapshot.data['rollOf'] === 'meeting'
      ? {
          load: (id) => this.#meetings.roll(id).pipe(map(meetingView)),
          save: (id, entries, close) => this.#meetings.saveRoll(id, entries, close).pipe(map(meetingView)),
          reopen: (id) => this.#meetings.reopenRoll(id).pipe(map(meetingView)),
          back: { link: '/meetings/manage', query: null, label: 'Citaciones' },
          noun: 'citación',
          types: ['meeting.updated'],
          permission: PERMISSIONS.MEETINGS.MANAGE,
        }
      : {
          load: (id) => this.#academies.roll(id).pipe(map(academyView)),
          save: (id, entries, close) => this.#academies.saveRoll(id, entries, close).pipe(map(academyView)),
          reopen: (id) => this.#academies.reopenRoll(id).pipe(map(academyView)),
          back: { link: '/attendance', query: { tab: 'academies' }, label: 'Academias' },
          noun: 'academia',
          types: ['academy.updated'],
          permission: PERMISSIONS.ATTENDANCE.MANAGE,
        };
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #access = inject(AccessService);
  readonly #realtime = inject(RealtimeService);

  readonly $id = input.required<string>({ alias: 'id' });

  protected readonly options = ROLL_OPTIONS;
  protected readonly $roll = signal<RollView | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $closing = signal(false);
  /** Lo marcado y todavía no guardado: gana sobre lo que dice el servidor. */
  readonly #draft = signal<ReadonlyMap<string, RollEntryStatus>>(new Map());
  protected readonly $saving = signal(false);
  protected readonly $saveState = computed(() => (this.$saving() || this.#draft().size ? 'Guardando…' : this.#savedOnce() ? 'Guardado' : ''));
  readonly #savedOnce = signal(false);
  readonly #flush$ = new Subject<void>();

  protected readonly $open = computed(() => this.$roll()?.state === 'open');
  protected readonly $canReopen = computed(() => this.$roll()?.state === 'closed' && this.#access.can(this.source.permission));
  protected readonly $entries = computed<readonly RollEntry[]>(() => {
    const draft = this.#draft();
    return (this.$roll()?.entries ?? []).map((entry) => (draft.has(entry.firefighterId) ? { ...entry, status: draft.get(entry.firefighterId)!, source: 'ROLL_CALL' } : entry));
  });
  protected readonly $counts = computed(() => {
    const entries = this.$entries();
    const count = (status: RollEntryStatus | null) => entries.filter((e) => e.status === status).length;
    return { present: count('PRESENT'), absent: count('ABSENT'), excused: count('EXCUSED'), pending: count(null) };
  });

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: this.source.types, pollMs: 30_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.#draft().size && !this.$saving()) this.#load(this.$id()).subscribe();
      });
    this.#flush$.pipe(debounceTime(SAVE_DEBOUNCE_MS), takeUntilDestroyed()).subscribe(() => this.#save());
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$id()), { defaultValue: null }));
  }

  protected mark(entry: RollEntry, status: RollEntryStatus) {
    this.#draft.update((draft) => new Map(draft).set(entry.firefighterId, status));
    this.#flush$.next();
  }

  /** Los que faltan, presentes; quien tiene licencia queda con licencia. */
  protected allPresent() {
    this.#draft.update((draft) => {
      const next = new Map(draft);
      for (const entry of this.$entries()) if (!entry.status) next.set(entry.firefighterId, entry.onLeave ? 'EXCUSED' : 'PRESENT');
      return next;
    });
    this.#flush$.next();
  }

  protected async close() {
    const pending = this.$counts().pending;
    const ok = await this.#confirm.ask({
      title: 'Cerrar la lista',
      message: pending
        ? `Quedan ${pending} sin marcar: quedan presentes si marcaron en el marcador, con licencia si la tienen y ausentes si no. Después solo se puede reabrir con permiso.`
        : 'La asistencia queda en la hoja de servicios de cada citado. Después solo se puede reabrir con permiso.',
      confirmText: 'Cerrar la lista',
    });
    if (!ok) return;
    this.$closing.set(true);
    this.#save(true, () => this.$closing.set(false));
  }

  protected reopen() {
    this.$closing.set(true);
    this.source
      .reopen(this.$id())
      .pipe(finalize(() => this.$closing.set(false)))
      .subscribe({
        next: (roll) => {
          this.$roll.set(roll);
          this.#toast.show('Reabriste la lista. Queda en la bitácora.', 'success');
        },
        error: (error) => this.#toastError(error),
      });
  }

  #save(close = false, done?: () => void) {
    const draft = this.#draft();
    if (!draft.size && !close) return;
    if (this.$saving()) {
      // Ya hay un guardado en curso: se vuelve a intentar al terminar.
      if (close) setTimeout(() => this.#save(close, done), 300);
      else this.#flush$.next();
      return;
    }
    const entries: RollEntryRequestDto[] = [...draft].map(([firefighterId, status]) => ({ firefighterId, status }));
    this.$saving.set(true);
    this.source
      .save(this.$id(), entries, close)
      .pipe(
        finalize(() => {
          this.$saving.set(false);
          done?.();
        }),
      )
      .subscribe({
        next: (roll) => {
          // Solo se borra lo que se mandó: lo marcado mientras tanto sigue en el borrador.
          this.#draft.update((current) => {
            const next = new Map(current);
            for (const [id, status] of draft) if (next.get(id) === status) next.delete(id);
            return next;
          });
          this.$roll.set(roll);
          this.#savedOnce.set(true);
          if (close) this.#toast.show('Cerraste la lista. La asistencia ya está en la hoja de servicios de cada citado.', 'success');
          if (this.#draft().size) this.#flush$.next();
        },
        error: (error) => {
          this.#draft.set(new Map());
          this.#toastError(error);
          this.#load(this.$id()).subscribe();
        },
      });
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(serviceRecordErrorText(code, status, details), 'error');
  }

  #load(id: string) {
    return this.source.load(id).pipe(
      tap((roll) => {
        this.$error.set(null);
        this.$roll.set(roll);
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(serviceRecordErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected label = (status: RollEntryStatus) => ROLL_STATUS[status].label;
  protected rollTag = (status: RollEntryStatus) => ROLL_STATUS[status];
  protected clock = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  protected detail(entry: RollEntry): string {
    const parts = [entry.membershipType === 'HONORARY' ? 'Honorario' : ''];
    if (entry.kioskCheckInAt) parts.push(`Marcó ${new Date(entry.kioskCheckInAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })} en el marcador`);
    if (entry.onLeave) parts.push('Con licencia ese día');
    if (entry.source === 'ROLL_CALL' && entry.status) parts.push('por lista');
    return parts.filter(Boolean).join(' · ') || 'Sin marca';
  }
}
