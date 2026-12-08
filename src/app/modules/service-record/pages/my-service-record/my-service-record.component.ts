import { MyExposureComponent } from 'src/app/shared/after-fire';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, firstValueFrom, forkJoin, Observable, switchMap, tap } from 'rxjs';
import { PersonPositions, PersonPositionsComponent, PositionsApi } from 'src/app/shared/positions';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { readApiError } from 'src/app/core/utils';
import {
  AttendanceClaimSheetComponent,
  Leave,
  LeaveDraft,
  LeaveRequestSheetComponent,
  ServiceAct,
  ServiceClaimTarget,
  ServiceRecord,
  ServiceRecordApi,
  serviceRecordErrorText,
  ServiceRecordViewComponent,
} from 'src/app/shared/service-record';
import { ConfirmService, HeadingComponent, ListSkeletonComponent, NoticeComponent, ToastService } from 'src/ui';

/**
 * «Mi hoja de servicios» del celular (T-075 · contrato 44): se completa sola con las emergencias, academias, guardias y
 * simulacros. Sin sala en vivo: se pide al abrir, al deslizar hacia abajo y después de cada acción.
 */
@Component({
  selector: 'app-my-service-record',
  imports: [MyExposureComponent, PersonPositionsComponent, AttendanceClaimSheetComponent, HeadingComponent, LeaveRequestSheetComponent, ListSkeletonComponent, NoticeComponent, ServiceRecordViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @2xl:grid-cols-2' },
  template: `
    <h1 app-heading class="col-span-full">Mi hoja de servicios</h1>

    @if ($error(); as error) {
      <app-notice class="col-span-full" variant="warning">{{ error }}</app-notice>
    }

    @if ($record(); as record) {
      <app-service-record-view
        self
        [record]="record"
        [acts]="$acts()"
        [hasMore]="!!$cursor()"
        [loadingMore]="$loadingMore()"
        [busy]="$busy()"
        (yearChange)="$year.set($event)"
        (loadMore)="more()"
        (claim)="$claimFor.set($event)"
        (requestLeave)="$leaveOpen.set(true)"
        (withdrawLeave)="withdraw($event)" />
      <!-- T-138 · contrato 56: horas de exposición al humo del año. -->
      <app-my-exposure [year]="$year()" />
      @if ($positions(); as positions) {
        <app-person-positions class="@2xl:col-span-2" self [positions]="positions" />
      }
    } @else if (!$error()) {
      <app-list-skeleton class="col-span-full" rows="5" label="Cargando tu hoja de servicios…" />
    }

    <app-leave-request-sheet [open]="$leaveOpen()" [busy]="$busy() === 'leave'" (send)="requestLeave($event)" (dismiss)="$leaveOpen.set(false)" />
    <app-attendance-claim-sheet [target]="$claimFor()" [busy]="$busy() === 'claim'" (send)="sendClaim($event)" (dismiss)="$claimFor.set(null)" />
  `,
})
export class MyServiceRecordComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  protected readonly $year = signal(new Date().getFullYear());
  protected readonly $record = signal<ServiceRecord | null>(null);
  protected readonly $acts = signal<readonly ServiceAct[] | null>(null);
  protected readonly $cursor = signal<string | null>(null);
  protected readonly $loadingMore = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $leaveOpen = signal(false);
  protected readonly $claimFor = signal<ServiceClaimTarget | null>(null);

  /** Los cargos de la persona (contrato 47). */
  protected readonly $positions = signal<PersonPositions | null>(null);
  readonly #positions = inject(PositionsApi);

  constructor() {
    toObservable(this.$year)
      .pipe(
        tap(() => this.$acts.set(null)),
        switchMap((year) => this.#load(year)),
        takeUntilDestroyed(),
      )
      .subscribe();
    this.#positions.mine().subscribe({ next: (positions) => this.$positions.set(positions), error: () => this.$positions.set(null) });
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$year()), { defaultValue: null }));
  }

  protected more() {
    const cursor = this.$cursor();
    if (!cursor || this.$loadingMore()) return;
    this.$loadingMore.set(true);
    this.#api
      .myActs(this.$year(), cursor)
      .pipe(finalize(() => this.$loadingMore.set(false)))
      .subscribe({
        next: (page) => {
          this.$acts.update((acts) => [...(acts ?? []), ...page.items]);
          this.$cursor.set(page.nextCursor);
        },
        error: (error) => this.#fail(error),
      });
  }

  protected requestLeave(draft: LeaveDraft) {
    this.#do('leave', this.#api.requestLeave(draft.from, draft.to, draft.reason), 'Pediste la licencia. Te avisamos cuando la decidan.', () => this.$leaveOpen.set(false));
  }

  protected async withdraw(leave: Leave) {
    const ok = await this.#confirm.ask({ title: 'Retirar la licencia', message: 'La solicitud se borra de las pendientes de tu capitán.', confirmText: 'Retirar', destructive: true });
    if (ok) this.#do(leave.id, this.#api.withdrawLeave(leave.id), 'Retiraste la licencia.');
  }

  protected sendClaim(reason: string) {
    const target = this.$claimFor();
    if (!target) return;
    this.#do('claim', this.#api.claim(target.act.kind, target.act.id, target.claimed, reason), 'Enviaste el reclamo. Te avisamos cuando lo revisen.', () => this.$claimFor.set(null));
  }

  #do(key: string, action: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    action.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.#load(this.$year()).subscribe();
      },
      error: (error) => this.#fail(error, true),
    });
  }

  #fail(error: unknown, toast = false) {
    const { code, status, details } = readApiError(error);
    const text = serviceRecordErrorText(code, status, details);
    if (toast) this.#toast.show(text, 'error');
    else this.$error.set(text);
  }

  #load(year: number) {
    return forkJoin([this.#api.mine(year), this.#api.myActs(year)]).pipe(
      tap(([record, acts]) => {
        this.$error.set(null);
        this.$record.set(record);
        this.$acts.set(acts.items);
        this.$cursor.set(acts.nextCursor);
      }),
      catchError((error) => {
        this.#fail(error);
        return EMPTY;
      }),
    );
  }
}
