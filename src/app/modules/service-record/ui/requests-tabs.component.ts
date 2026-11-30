import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, finalize, Observable, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  ACT_KIND,
  AttendanceClaim,
  CLAIM_STATUS,
  CLAIMED_LABEL,
  Leave,
  LEAVE_STATUS,
  NoteSheetComponent,
  NoteSheetRequest,
  rangeText,
  ServiceRecordApi,
  serviceRecordErrorText,
  shortDate,
} from 'src/app/shared/service-record';
import { ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, ListSkeletonComponent, NoticeComponent, SegmentedComponent, SegmentedOption, ToastService } from 'src/ui';
import { AttendanceCompany } from '../data-access';

type Show = 'pending' | 'all';
const SHOW_OPTIONS: SegmentedOption<Show>[] = [
  { value: 'pending', label: 'Por decidir' },
  { value: 'all', label: 'Todas' },
];

/** Las licencias de la compañía (contrato 44): «Aprobar» en un toque y «Rechazar» con motivo opcional. */
@Component({
  selector: 'app-leaves-tab',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, ListSkeletonComponent, NoteSheetComponent, NoticeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <app-segmented class="w-full @2xl:w-72" label="Licencias" [options]="showOptions" [(value)]="$show" />
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($leaves(); as leaves) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (leave of leaves; track leave.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="'Licencia de ' + leave.firefighterName">
            <div class="flex items-start gap-2">
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body-lg">{{ leave.firefighterName }}</b>
                <span class="text-body">{{ range(leave) }}</span>
                <span class="text-caption text-muted-foreground">{{ leave.reason }}{{ leave.note ? ' · ' + leave.note : '' }}{{ leave.decidedBy ? ' · ' + leave.decidedBy : '' }}</span>
              </div>
              <app-chip [variant]="tag(leave).tone"><app-icon [name]="tag(leave).icon" [size]="14" />{{ tag(leave).label }}</app-chip>
            </div>
            @if (leave.status === 'PENDING') {
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" variant="success" [loading]="$busy() === leave.id" (click)="approve(leave)">
                  <app-icon name="check" [size]="20" />
                  Aprobar
                </button>
                <button app-button type="button" variant="outline" (click)="$rejecting.set(leave)">Rechazar</button>
              </div>
            }
          </article>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="calendar-x" [title]="$show() === 'pending' ? 'Sin licencias por decidir' : 'Sin licencias'" description="Cuando un voluntario pida una, te llega un aviso." />
        }
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando las licencias…" />
    }
    <app-note-sheet [request]="$rejectRequest()" [busy]="!!$busy()" (send)="reject($event)" (dismiss)="$rejecting.set(null)" />
  `,
})
export class LeavesTabComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);

  readonly $company = input.required<AttendanceCompany | null>({ alias: 'company' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly showOptions = SHOW_OPTIONS;
  protected readonly $show = signal<Show>('pending');
  protected readonly $leaves = signal<readonly Leave[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $rejecting = signal<Leave | null>(null);
  readonly #reload = signal(0);
  protected readonly $rejectRequest = computed<NoteSheetRequest | null>(() => {
    const leave = this.$rejecting();
    return leave ? { title: 'Rechazar la licencia', description: `${leave.firefighterName} · ${rangeText(leave.from, leave.to)}. Le avisamos.`, label: 'Motivo (opcional)', confirm: 'Rechazar', variant: 'destructive' } : null;
  });

  constructor() {
    combineLatest([toObservable(this.$company), toObservable(this.$show), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([company, show]) =>
          company
            ? this.#api.leaves(company.id, show === 'pending' ? 'PENDING' : undefined).pipe(
                tap((leaves) => {
                  this.$error.set(null);
                  this.$leaves.set([...leaves].sort((a, b) => b.from.localeCompare(a.from)));
                }),
                catchError((error) => {
                  this.$error.set(errorText(error));
                  return EMPTY;
                }),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected approve(leave: Leave) {
    this.#decide(leave.id, this.#api.decideLeave(leave.id, true), `Aprobaste la licencia de ${leave.firefighterName}. Le avisamos.`);
  }

  protected reject(note: string | null) {
    const leave = this.$rejecting();
    if (leave) this.#decide(leave.id, this.#api.decideLeave(leave.id, false, note), `Rechazaste la licencia de ${leave.firefighterName}. Le avisamos.`, () => this.$rejecting.set(null));
  }

  #decide(key: string, request: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        this.#toast.show(errorText(error), 'error');
        this.#reload.update((n) => n + 1);
      },
    });
  }

  protected range = (leave: Leave) => rangeText(leave.from, leave.to);
  protected tag = (leave: Leave) => LEAVE_STATUS[leave.status];
}

/** Los reclamos de asistencia (contrato 44): «Corregir» en un toque y «Mantener» con una respuesta opcional. */
@Component({
  selector: 'app-claims-tab',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, ListSkeletonComponent, NoteSheetComponent, NoticeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <app-segmented class="w-full @2xl:w-72" label="Reclamos" [options]="showOptions" [(value)]="$show" />
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($claims(); as claims) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (claim of claims; track claim.id) {
          <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [attr.aria-label]="'Reclamo de ' + claim.firefighterName">
            <div class="flex items-start gap-2">
              <app-icon [name]="kindIcon(claim)" [size]="22" class="text-muted-foreground mt-0.5" />
              <div class="flex min-w-0 grow flex-col">
                <b class="text-body-lg">{{ claim.firefighterName }}</b>
                <span class="text-body">{{ kindLabel(claim) }} · <span class="font-mono">{{ date(claim.actDate) }}</span></span>
                <span class="text-body">Dice: <b>«{{ claimed(claim) }}»</b> · {{ claim.reason }}</span>
                @if (claim.response) {
                  <span class="text-caption text-muted-foreground">Respuesta: {{ claim.response }}</span>
                }
              </div>
              <app-chip [variant]="tag(claim).tone"><app-icon [name]="tag(claim).icon" [size]="14" />{{ statusLabel(claim) }}</app-chip>
            </div>
            @if (claim.status === 'OPEN') {
              <div class="flex flex-wrap gap-2">
                <button app-button type="button" [loading]="$busy() === claim.id" (click)="accept(claim)">
                  <app-icon name="check" [size]="20" />
                  Corregir
                </button>
                <button app-button type="button" variant="outline" (click)="$keeping.set(claim)">Mantener</button>
              </div>
            }
          </article>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="message-square-text" [title]="$show() === 'pending' ? 'Sin reclamos por decidir' : 'Sin reclamos'" description="Si un voluntario dice que un acto está mal, aparece aquí." />
        }
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando los reclamos…" />
    }
    <app-note-sheet [request]="$keepRequest()" [busy]="!!$busy()" (send)="keep($event)" (dismiss)="$keeping.set(null)" />
  `,
})
export class ClaimsTabComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);

  readonly $company = input.required<AttendanceCompany | null>({ alias: 'company' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly showOptions: SegmentedOption<Show>[] = [
    { value: 'pending', label: 'Por decidir' },
    { value: 'all', label: 'Todos' },
  ];
  protected readonly $show = signal<Show>('pending');
  protected readonly $claims = signal<readonly AttendanceClaim[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $keeping = signal<AttendanceClaim | null>(null);
  readonly #reload = signal(0);
  protected readonly $keepRequest = computed<NoteSheetRequest | null>(() => {
    const claim = this.$keeping();
    return claim
      ? { title: 'Mantener la asistencia', description: `${claim.firefighterName} · ${ACT_KIND[claim.actKind].label} del ${shortDate(claim.actDate)}. Queda como estaba y le avisamos.`, label: 'Respuesta (opcional)', hint: 'Por ejemplo: no figuras en la tripulación del B-2.', confirm: 'Mantener' }
      : null;
  });

  constructor() {
    combineLatest([toObservable(this.$company), toObservable(this.$show), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([company, show]) =>
          company
            ? this.#api.claims(company.id, show === 'pending' ? 'OPEN' : undefined).pipe(
                tap((claims) => {
                  this.$error.set(null);
                  this.$claims.set([...claims].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
                }),
                catchError((error) => {
                  this.$error.set(errorText(error));
                  return EMPTY;
                }),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected accept(claim: AttendanceClaim) {
    this.#decide(claim.id, this.#api.decideClaim(claim.id, true), `Corregiste la asistencia de ${claim.firefighterName}. Le avisamos.`);
  }

  protected keep(response: string | null) {
    const claim = this.$keeping();
    if (claim) this.#decide(claim.id, this.#api.decideClaim(claim.id, false, response), `Mantuviste la asistencia de ${claim.firefighterName}. Le avisamos.`, () => this.$keeping.set(null));
  }

  #decide(key: string, request: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.#reload.update((n) => n + 1);
      },
      error: (error) => {
        this.#toast.show(errorText(error), 'error');
        this.#reload.update((n) => n + 1);
      },
    });
  }

  protected kindIcon = (claim: AttendanceClaim) => ACT_KIND[claim.actKind].icon;
  protected kindLabel = (claim: AttendanceClaim) => ACT_KIND[claim.actKind].label;
  protected claimed = (claim: AttendanceClaim) => CLAIMED_LABEL[claim.claimed];
  protected date = shortDate;
  protected tag = (claim: AttendanceClaim) => CLAIM_STATUS[claim.status];
  protected statusLabel = (claim: AttendanceClaim) => ({ OPEN: 'Por decidir', ACCEPTED: 'Corregido', REJECTED: 'Mantenido' })[claim.status];
}

function errorText(error: unknown): string {
  const { code, status, details } = readApiError(error);
  return serviceRecordErrorText(code, status, details);
}
