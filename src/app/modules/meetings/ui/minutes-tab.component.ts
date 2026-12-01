import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Meeting, MeetingsApi } from 'src/app/shared/meetings';
import { BookRef, dayText, MINUTES_STATUS, MinutesApi, minutesErrorText, MinutesSummary } from 'src/app/shared/minutes';
import { isoDay } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import { AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';

/** El libro como texto para el `<select>`: «DIRECTORY» o «COMPANY:<id>». */
export function bookKey(book: BookRef): string {
  return book.kind === 'DIRECTORY' ? 'DIRECTORY' : `COMPANY:${book.companyId}`;
}
export function bookFromKey(key: string): BookRef | null {
  if (!key) return null;
  if (key === 'DIRECTORY') return { kind: 'DIRECTORY', companyId: null };
  return { kind: 'COMPANY', companyId: key.slice('COMPANY:'.length) };
}

/**
 * «Actas» (contrato 46): el libro (directorio o compañía) y el año, con «Acta N° 12 · Sesión ordinaria · 3 dic», su estado
 * y «3 acuerdos pendientes». «Redactar acta» parte de una sesión sin acta; «Subir acta histórica» guarda un PDF antiguo.
 */
@Component({
  selector: 'app-minutes-tab',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, FieldComponent, FormSheetComponent, IconButtonComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <app-field label="Libro" for="minutes-book">
        <select app-select id="minutes-book" [value]="$bookKey()" (change)="$bookKey.set($any($event.target).value)">
          <option value="">Todos mis libros</option>
          @for (book of $books(); track book.key) {
            <option [value]="book.key">{{ book.label }}</option>
          }
        </select>
      </app-field>
      <nav class="flex items-center gap-2" aria-label="Año">
        <button app-icon-button type="button" icon="chevron-left" label="Año anterior" aria-label="Año anterior" (click)="$year.set($year() - 1)"></button>
        <span class="text-body-lg w-16 text-center font-bold" aria-live="polite">{{ $year() }}</span>
        <button app-icon-button type="button" icon="chevron-right" label="Año siguiente" aria-label="Año siguiente" (click)="$year.set($year() + 1)"></button>
      </nav>
      <span class="grow"></span>
      <button app-button type="button" (click)="openDraft()">
        <app-icon name="plus" [size]="20" />
        Redactar acta
      </button>
      <button app-button type="button" variant="tonal" (click)="openHistoric()">
        <app-icon name="upload" [size]="20" />
        Subir acta histórica
      </button>
    </div>

    @if ($list(); as list) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (minutes of list; track minutes.id) {
          <button type="button" class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4 text-left" (click)="open(minutes)">
            <div class="flex items-center gap-2">
              <b class="text-body grow">Acta N° {{ minutes.number }} · {{ minutes.year }}</b>
              <app-chip [variant]="tag(minutes).tone"><app-icon [name]="tag(minutes).icon" [size]="14" />{{ tag(minutes).label }}</app-chip>
            </div>
            <span class="text-body">{{ minutes.title }}</span>
            <span class="text-caption text-muted-foreground">{{ minutes.book.label }}{{ minutes.heldAt ? ' · ' + day(minutes.heldAt) : '' }}{{ minutes.historic ? ' · histórica' : '' }}</span>
            @if (minutes.pendingAgreements) {
              <span class="text-caption" [class.text-warning]="minutes.overdueAgreements">
                {{ minutes.pendingAgreements }} {{ minutes.pendingAgreements === 1 ? 'acuerdo pendiente' : 'acuerdos pendientes' }}{{ minutes.overdueAgreements ? ' · ' + minutes.overdueAgreements + (minutes.overdueAgreements === 1 ? ' vencido' : ' vencidos') : '' }}
              </span>
            }
          </button>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="file-text" title="Sin actas este año" description="Redacta la de una sesión con «Redactar acta»." />
        }
      </div>
    } @else {
      <app-list-skeleton rows="3" label="Cargando las actas…" />
    }

    <app-form-sheet [open]="$drafting()" title="Redactar acta" description="Parte con la tabla y la asistencia de la sesión." (dismiss)="$drafting.set(false)">
      <form id="minutes-draft-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); draft()">
        <app-field label="Sesión" for="minutes-session">
          <select app-select id="minutes-session" [value]="$sessionId()" (change)="$sessionId.set($any($event.target).value)">
            <option value="">Elegir sesión…</option>
            @for (meeting of $sessions(); track meeting.id) {
              <option [value]="meeting.id">{{ meeting.title }} · {{ day(meeting.startsAt) }}</option>
            }
          </select>
        </app-field>
        @if ($sessionsLoaded() && !$sessions().length) {
          <app-notice variant="info">No hay sesiones sin acta. Cita una sesión en «Citaciones».</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$drafting.set(false)">Volver</button>
        <button app-button type="submit" form="minutes-draft-form" [disabled]="!$sessionId()" [loading]="$busy()">Redactar</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="$historicOpen()" title="Subir acta histórica" description="Un acta antigua en PDF o imagen, para tener el libro completo. Sin asistencia ni acuerdos." (dismiss)="$historicOpen.set(false)">
      <form id="minutes-historic-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveHistoric()">
        <app-field label="Libro" for="historic-book">
          <select app-select id="historic-book" [value]="$hBook()" (change)="$hBook.set($any($event.target).value)">
            @for (book of $books(); track book.key) {
              <option [value]="book.key">{{ book.label }}</option>
            }
          </select>
        </app-field>
        <div class="grid grid-cols-3 gap-3">
          <app-field label="N°" for="historic-number">
            <input app-input mono id="historic-number" type="number" inputmode="numeric" min="1" [value]="$hNumber()" (input)="$hNumber.set($any($event.target).value)" />
          </app-field>
          <app-field class="col-span-2" label="Fecha de la sesión" for="historic-date">
            <input app-input id="historic-date" type="date" [max]="today" [value]="$hDate()" (input)="$hDate.set($any($event.target).value)" />
          </app-field>
        </div>
        <app-field label="Título" for="historic-title">
          <input app-input id="historic-title" autocomplete="off" maxlength="160" [value]="$hTitle()" (input)="$hTitle.set($any($event.target).value)" />
        </app-field>
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="historicFile.click()">
            <app-icon name="paperclip" [size]="20" />
            {{ $hFile() ? 'Cambiar archivo' : 'Elegir PDF o imagen' }}
          </button>
          <input #historicFile type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pickHistoric($any($event.target))" />
          @if ($hFile(); as file) {
            <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
        @if ($hError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$historicOpen.set(false)">Volver</button>
        <button app-button type="submit" form="minutes-historic-form" [loading]="$busy()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MinutesTabComponent {
  readonly #api = inject(MinutesApi);
  readonly #meetings = inject(MeetingsApi);
  readonly #router = inject(Router);
  readonly #toast = inject(ToastService);

  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly today = isoDay();
  protected readonly $books = computed(() => {
    const scope = this.$scope();
    return [
      ...(scope?.tenantWide ? [{ key: 'DIRECTORY', label: 'Directorio' }] : []),
      ...(scope?.companies ?? []).map((c) => ({ key: `COMPANY:${c.id}`, label: `${c.number}ª Compañía` })),
    ];
  });
  protected readonly $bookKey = signal('');
  protected readonly $year = signal(new Date().getFullYear());
  protected readonly $list = signal<readonly MinutesSummary[] | null>(null);
  protected readonly $busy = signal(false);

  protected readonly $drafting = signal(false);
  protected readonly $sessionId = signal('');
  protected readonly $sessions = signal<readonly Meeting[]>([]);
  protected readonly $sessionsLoaded = signal(false);

  protected readonly $historicOpen = signal(false);
  protected readonly $hBook = signal('');
  protected readonly $hNumber = signal('');
  protected readonly $hDate = signal('');
  protected readonly $hTitle = signal('');
  protected readonly $hFile = signal<File | null>(null);
  protected readonly $hError = signal<string | null>(null);

  constructor() {
    combineLatest([toObservable(this.$bookKey), toObservable(this.$year), toObservable(this.$refresh)])
      .pipe(
        switchMap(([key, year]) => {
          this.$list.set(null);
          return this.#api.list({ book: bookFromKey(key), year }).pipe(
            catchError((error) => {
              const { code, status, details } = readApiError(error);
              this.#toast.show(minutesErrorText(code, status, details), 'error');
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.$list.set([...list].sort((a, b) => b.number - a.number)));
  }

  protected open(minutes: MinutesSummary) {
    void this.#router.navigate(['/meetings/manage/minutes', minutes.id]);
  }

  protected openDraft() {
    this.$sessionId.set('');
    this.$sessionsLoaded.set(false);
    this.$drafting.set(true);
    this.#meetings.list().subscribe({
      next: (list) => {
        this.$sessions.set(
          list
            .filter((m) => (m.kind === 'DIRECTORY_SESSION' || m.kind === 'COMPANY_SESSION') && (m.status === 'SENT' || m.status === 'HELD') && !m.minutesId)
            .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
        );
        this.$sessionsLoaded.set(true);
      },
      error: () => this.$sessionsLoaded.set(true),
    });
  }

  protected draft() {
    const meetingId = this.$sessionId();
    if (!meetingId || this.$busy()) return;
    this.$busy.set(true);
    this.#api
      .create(meetingId)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (minutes) => {
          this.$drafting.set(false);
          void this.#router.navigate(['/meetings/manage/minutes', minutes.id]);
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          if (code === 'MINUTES_EXISTS' && details['minutesId']) {
            this.$drafting.set(false);
            void this.#router.navigate(['/meetings/manage/minutes', details['minutesId']]);
            return;
          }
          this.#toast.show(minutesErrorText(code, status, details), 'error');
        },
      });
  }

  protected openHistoric() {
    this.$hBook.set(this.$bookKey() || this.$books()[0]?.key || '');
    this.$hNumber.set('');
    this.$hDate.set('');
    this.$hTitle.set('');
    this.$hFile.set(null);
    this.$hError.set(null);
    this.$historicOpen.set(true);
  }

  protected pickHistoric(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return this.$hError.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > 10 * 1024 * 1024) return this.$hError.set('El archivo pesa más de 10 MB.');
    this.$hError.set(null);
    this.$hFile.set(file);
  }

  protected async saveHistoric() {
    const book = bookFromKey(this.$hBook());
    const number = Number(this.$hNumber());
    const file = this.$hFile();
    if (!book || !number || !this.$hDate() || !this.$hTitle().trim() || !file) return this.$hError.set('Completa el libro, el número, la fecha, el título y el archivo.');
    if (this.$busy()) return;
    this.$busy.set(true);
    this.$hError.set(null);
    try {
      const fileId = await this.#api.upload(file);
      this.#api
        .historic({ id: crypto.randomUUID(), book: { kind: book.kind, ...(book.companyId ? { companyId: book.companyId } : {}) }, number, year: Number(this.$hDate().slice(0, 4)), heldOn: this.$hDate(), title: this.$hTitle().trim(), fileId })
        .pipe(finalize(() => this.$busy.set(false)))
        .subscribe({
          next: () => {
            this.$historicOpen.set(false);
            this.#toast.show('Guardaste el acta histórica.', 'success');
            this.$year.set(Number(this.$hDate().slice(0, 4)));
          },
          error: (error) => {
            const { code, status, details } = readApiError(error);
            this.$hError.set(minutesErrorText(code, status, details));
          },
        });
    } catch (error) {
      this.$busy.set(false);
      const { code, status, details } = readApiError(error);
      this.$hError.set(minutesErrorText(code, status, details));
    }
  }

  protected tag = (minutes: MinutesSummary) => MINUTES_STATUS[minutes.status];
  protected day = dayText;
}
