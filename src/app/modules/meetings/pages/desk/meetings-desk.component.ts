import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, skip, switchMap } from 'rxjs';
import { PERMISSIONS } from 'src/app/core/permissions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { SpecialtiesService } from 'src/app/modules/tenant-setup/data-access';
import { AttendanceScope, AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import { followUpText, Meeting, MEETING_STATUS, meetingErrorText, MeetingsApi, meetingWhen, MessageTemplate } from 'src/app/shared/meetings';
import { ButtonComponent, ChipComponent, EmptyStateComponent, HeadingComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption } from 'src/ui';
import { MeetingEditorComponent } from '../../ui/meeting-editor.component';
import { MeetingTrackingComponent } from '../../ui/meeting-tracking.component';
import { NoticesTabComponent } from '../../ui/notices-tab.component';
import { TemplatesTabComponent } from '../../ui/templates-tab.component';
import { MinutesTabComponent } from '../../ui/minutes-tab.component';
import { AgreementsTabComponent } from '../../ui/agreements-tab.component';
import { SpecialtyOption } from '../../ui/audience-panel.component';

type Tab = 'meetings' | 'notices' | 'minutes' | 'agreements' | 'templates';
type Show = 'upcoming' | 'past' | 'drafts';
const TABS: SegmentedOption<Tab>[] = [
  { value: 'meetings', label: 'Citaciones' },
  { value: 'notices', label: 'Comunicados' },
  { value: 'minutes', label: 'Actas' },
  { value: 'agreements', label: 'Acuerdos' },
  { value: 'templates', label: 'Plantillas' },
];
const SHOW: SegmentedOption<Show>[] = [
  { value: 'upcoming', label: 'Próximas' },
  { value: 'past', label: 'Pasadas' },
  { value: 'drafts', label: 'Borradores' },
];

/**
 * «Citaciones» de quien cita (T-072 · contrato 45, mockup `09-Citaciones.jpg`, `meetings:manage`): a la izquierda
 * «+ Nueva citación» y la lista con su estado y «6 de 10 confirmaron»; a la derecha, la redacción o el seguimiento.
 * También los comunicados y las plantillas. Se actualiza con `meeting.updated` y `notice.updated`.
 */
@Component({
  selector: 'app-meetings-desk',
  imports: [
    AgreementsTabComponent,
    MinutesTabComponent,
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    HeadingComponent,
    IconComponent,
    ListSkeletonComponent,
    MeetingEditorComponent,
    MeetingTrackingComponent,
    NoticeComponent,
    NoticesTabComponent,
    SectionLabelComponent,
    SegmentedComponent,
    TemplatesTabComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <h1 app-heading>Citaciones</h1>
     <app-segmented class="w-full @4xl:w-3xl" label="Sección" [options]="tabs" [value]="$tab()" (valueChange)="$tab.set($event)" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @switch ($tab()) {
      @case ('meetings') {
        <div class="grid items-start gap-5 @5xl:grid-cols-[18rem_1fr]">
          <div class="flex flex-col gap-3" [class]="$mode() !== 'none' ? '@max-5xl:hidden' : ''">
            <button app-button type="button" size="lg" (click)="create()">
              <app-icon name="plus" [size]="20" />
              Nueva citación
            </button>
            <app-segmented label="Mostrar" [options]="show" [(value)]="$show" />
            <app-section-label>Citaciones</app-section-label>
            @if ($shown(); as shown) {
              @for (meeting of shown; track meeting.id) {
                <button
                  type="button"
                  class="bg-card border-border rounded-card flex flex-col gap-1 border p-4 text-left"
                  [class.outline-2]="$selectedId() === meeting.id"
                  [class.outline-accent]="$selectedId() === meeting.id"
                  [attr.aria-pressed]="$selectedId() === meeting.id"
                  (click)="select(meeting)">
                  <app-chip class="self-start" [variant]="status(meeting).tone"><app-icon [name]="status(meeting).icon" [size]="14" />{{ status(meeting).label }}</app-chip>
                  <b class="text-body">{{ meeting.title }}</b>
                  <span class="text-caption text-muted-foreground font-mono">{{ when(meeting) }}</span>
                  <span class="text-caption">{{ follow(meeting) }}</span>
                </button>
              } @empty {
                <app-empty-state icon="calendar-days" title="Nada aquí" [description]="$show() === 'drafts' ? 'Sin borradores.' : 'Cita a la compañía con «Nueva citación».'" />
              }
            } @else {
              <app-list-skeleton rows="3" label="Cargando las citaciones…" />
            }
          </div>

          <div class="flex flex-col gap-3" [class]="$mode() === 'none' ? '@max-5xl:hidden' : ''">
            @if ($mode() !== 'none') {
              <button app-button type="button" variant="text" class="self-start @5xl:hidden" (click)="back()">
                <app-icon name="arrow-left" [size]="20" />
                Citaciones
              </button>
            }
            @switch ($mode()) {
              @case ('edit') {
                <app-meeting-editor [meeting]="$selected()" [scope]="$scope()" [specialties]="$specialties()" [templates]="$meetingTemplates()" (saved)="saved($event)" (cancelled)="$editingSent.set(false)" />
              }
              @case ('track') {
                <app-meeting-tracking [meeting]="$selected()!" [refresh]="$refresh()" (edit)="$editingSent.set(true)" (changed)="reload()" />
              }
              @default {
                <app-empty-state class="hidden @5xl:flex" icon="calendar-days" title="Elige una citación" description="O crea una con «Nueva citación»." />
              }
            }
          </div>
        </div>
      }
      @case ('notices') {
        <app-notices-tab [scope]="$scope()" [specialties]="$specialties()" [templates]="$noticeTemplates()" [refresh]="$refresh()" [initial]="$initialNotice" />
      }
      @case ('minutes') {
        <app-minutes-tab [scope]="$scope()" [refresh]="$refresh()" />
      }
      @case ('agreements') {
        <app-agreements-tab [scope]="$scope()" [refresh]="$refresh()" />
      }
      @case ('templates') {
        <app-templates-tab [scope]="$scope()" [refresh]="$refresh()" (use)="useTemplate($event)" (changed)="loadTemplates()" />
      }
    }
  `,
})
export class MeetingsDeskComponent {
  readonly #api = inject(MeetingsApi);
  readonly #router = inject(Router);
  readonly #realtime = inject(RealtimeService);

  protected readonly tabs = TABS;
  protected readonly show = SHOW;
  readonly #query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly $tab = signal<Tab>(TABS.some((t) => t.value === this.#query.get('tab')) ? (this.#query.get('tab') as Tab) : 'meetings');
  protected readonly $initialNotice = this.#query.get('notice');
  protected readonly $show = signal<Show>('upcoming');
  protected readonly $meetings = signal<readonly Meeting[] | null>(null);
  protected readonly $selectedId = signal<string | null>(this.#query.get('id'));
  /** «Nueva citación» abierta (sin id todavía). */
  protected readonly $creating = signal(false);
  protected readonly $editingSent = signal(false);
  protected readonly $selected = computed(() => this.$meetings()?.find((m) => m.id === this.$selectedId()) ?? null);
  protected readonly $mode = computed<'none' | 'edit' | 'track'>(() => {
    if (this.$creating()) return 'edit';
    const meeting = this.$selected();
    if (!meeting) return 'none';
    return meeting.status === 'DRAFT' || this.$editingSent() ? 'edit' : 'track';
  });
  protected readonly $shown = computed(() => {
    const meetings = this.$meetings();
    if (!meetings) return null;
    const now = Date.now();
    const show = this.$show();
    if (show === 'drafts') return meetings.filter((m) => m.status === 'DRAFT');
    const past = (m: Meeting) => m.status === 'HELD' || new Date(m.endsAt ?? m.startsAt).getTime() + 3 * 3600_000 < now;
    return meetings
      .filter((m) => m.status !== 'DRAFT' && (show === 'past' ? past(m) : !past(m)))
      .sort((a, b) => (show === 'past' ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)));
  });
  protected readonly $scope = signal<AttendanceScopeInfo | null>(null);
  protected readonly $specialties = signal<readonly SpecialtyOption[]>([]);
  readonly #templates = signal<readonly MessageTemplate[]>([]);
  protected readonly $meetingTemplates = computed(() => this.#templates().filter((t) => t.purpose === 'MEETING'));
  protected readonly $noticeTemplates = computed(() => this.#templates().filter((t) => t.purpose === 'NOTICE'));
  protected readonly $error = signal<string | null>(null);
  protected readonly $refresh = signal(0);
  readonly #reload = signal(0);
  private readonly editor = viewChild(MeetingEditorComponent);

  constructor() {
    inject(AttendanceScope)
      .load(PERMISSIONS.MEETINGS.MANAGE)
      .subscribe({ next: (scope) => this.$scope.set(scope), error: () => this.$scope.set({ companies: [], stations: [], tenantWide: false }) });
    inject(SpecialtiesService)
      .list()
      .subscribe({ next: (list) => this.$specialties.set(list.map((s) => ({ id: s.id, name: s.name }))), error: () => undefined });
    this.loadTemplates();

    combineLatest([toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(() =>
          this.#api.list().pipe(
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.$error.set(meetingErrorText(code, status, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((meetings) => {
        this.$error.set(null);
        this.$meetings.set(meetings);
      });

    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['meeting.updated', 'notice.updated', 'minutes.updated', 'agreement.updated'], pollMs: 60_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        // Mientras se edita no se recarga: el editor tiene su propia copia con `version`.
        if (this.$mode() !== 'edit') this.$refresh.update((n) => n + 1);
      });
    registerPullToRefresh(async () => this.$refresh.update((n) => n + 1));

    effect(() => {
      const tab = this.$tab();
      const id = this.$selectedId();
      void this.#router.navigate([], { queryParams: { tab: tab === 'meetings' ? null : tab, id }, queryParamsHandling: 'merge', replaceUrl: true });
    });
  }

  loadTemplates() {
    this.#api.templates().subscribe({ next: (list) => this.#templates.set(list), error: () => undefined });
  }

  protected create() {
    this.$selectedId.set(null);
    this.$editingSent.set(false);
    this.$creating.set(true);
  }

  protected select(meeting: Meeting) {
    this.$creating.set(false);
    this.$editingSent.set(false);
    this.$selectedId.set(meeting.id);
  }

  protected back() {
    this.$creating.set(false);
    this.$editingSent.set(false);
    this.$selectedId.set(null);
  }

  protected saved(meeting: Meeting) {
    this.$creating.set(false);
    this.$editingSent.set(false);
    this.$meetings.update((list) => [meeting, ...(list ?? []).filter((m) => m.id !== meeting.id)]);
    this.$selectedId.set(meeting.id);
    if (meeting.status === 'DRAFT') this.$show.set('drafts');
    else this.$show.set('upcoming');
    this.reload();
  }

  reload() {
    this.#reload.update((n) => n + 1);
  }

  protected useTemplate(template: MessageTemplate) {
    this.$tab.set('meetings');
    this.create();
    setTimeout(() => this.editor()?.useTemplate(template.id));
  }

  protected status = (meeting: Meeting) => MEETING_STATUS[meeting.status];
  protected when = meetingWhen;
  protected follow = followUpText;
}
