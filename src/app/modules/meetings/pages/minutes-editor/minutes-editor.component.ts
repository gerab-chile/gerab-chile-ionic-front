import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, firstValueFrom, Observable, skip, Subject, switchMap, tap } from 'rxjs';
import { registerPullToRefresh } from 'src/app/core/services/pull-to-refresh';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { Invitee, Meeting, MeetingsApi } from 'src/app/shared/meetings';
import {
  Agreement,
  AgreementSheetComponent,
  AgreementTarget,
  agreementTag,
  BookRef,
  clock,
  dayText,
  Minutes,
  MinutesApi,
  MinutesDocumentComponent,
  minutesErrorText,
  MinutesPrintComponent,
  MinutesItem,
  MINUTES_STATUS,
  minutesTitle,
  ownerText,
} from 'src/app/shared/minutes';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconButtonComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';

const SAVE_DEBOUNCE_MS = 900;
type NoteAction = 'errata' | 'void';

/**
 * Redactar un acta (T-074 · contrato 46): el encabezado, la asistencia de la lista con el quórum, los puntos de la
 * tabla con lo tratado y sus acuerdos, «Varios» y la bitácora. Se guarda sola mientras se escribe, por punto y con
 * `version`. Después: «Cerrar redacción», «Aprobar» en una sesión posterior, fe de erratas, acta firmada, anular e
 * imprimir con las líneas de firma.
 */
@Component({
  selector: 'app-minutes-editor',
  imports: [
    AgreementSheetComponent,
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconButtonComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    MinutesDocumentComponent,
    MinutesPrintComponent,
    NoteSheetComponent,
    NoticeComponent,
    RouterLink,
    SectionLabelComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <a app-button variant="text" class="self-start" routerLink="/meetings/manage" [queryParams]="{ tab: 'minutes' }">
      <app-icon name="arrow-left" [size]="20" />
      Actas
    </a>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }

    @if ($minutes(); as minutes) {
      <div class="flex flex-wrap items-start gap-2">
        <div class="flex min-w-0 grow flex-col gap-0.5">
          <h1 app-heading>{{ title(minutes) }}</h1>
          <p class="text-body text-muted-foreground">{{ minutes.book.label }} · {{ minutes.meeting.title }}{{ minutes.meeting.startsAt ? ' · ' + day(minutes.meeting.startsAt) : '' }}</p>
        </div>
        <app-chip [variant]="status(minutes).tone"><app-icon [name]="status(minutes).icon" [size]="14" />{{ status(minutes).label }}</app-chip>
        <span class="text-caption text-muted-foreground w-full text-right" aria-live="polite">{{ $saveState() }}</span>
      </div>

      <div class="flex flex-wrap gap-2">
        @switch (minutes.status) {
          @case ('DRAFT') {
            <button app-button type="button" [loading]="$busy() === 'close'" (click)="closeDrafting()">
              <app-icon name="lock" [size]="20" />
              Cerrar redacción
            </button>
          }
          @case ('PENDING_APPROVAL') {
            <button app-button type="button" (click)="openApproval()">
              <app-icon name="circle-check" [size]="20" />
              Aprobar acta
            </button>
            <button app-button type="button" variant="tonal" [loading]="$busy() === 'reopen'" (click)="reopen()">Volver a borrador</button>
          }
          @case ('APPROVED') {
            @if (!minutes.historic) {
              <button app-button type="button" variant="tonal" (click)="$note.set('errata')">
                <app-icon name="pencil" [size]="20" />
                Fe de erratas
              </button>
            }
            <button app-button type="button" variant="tonal" [loading]="$busy() === 'file'" (click)="fileInput.click()">
              <app-icon name="upload" [size]="20" />
              {{ minutes.signedFile ? 'Reemplazar acta firmada' : 'Subir acta firmada' }}
            </button>
            @if (minutes.signedFile) {
              <button app-button type="button" variant="tonal" (click)="openFile(minutes)">
                <app-icon name="paperclip" [size]="20" />
                Ver acta firmada
              </button>
            }
          }
        }
        @if (!minutes.historic) {
          <button app-button type="button" variant="tonal" (click)="print()">
            <app-icon name="printer" [size]="20" />
            Imprimir acta
          </button>
        }
        @if (minutes.status !== 'VOIDED') {
          <button app-button type="button" variant="text" (click)="$note.set('void')">Anular</button>
        }
        <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="uploadSigned($any($event.target))" />
      </div>

      @if (minutes.rollChangedAfterClose && minutes.status === 'PENDING_APPROVAL') {
        <app-notice variant="warning" title="Se reabrió la lista de la sesión">La asistencia del acta quedó como estaba al cerrar la redacción. Vuelve a borrador para tomar la nueva.</app-notice>
      }

      @if ($editable()) {
        <!-- Encabezado -->
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs grid gap-3 border p-4 @2xl:grid-cols-4" aria-label="Encabezado">
          <app-field label="N° de acta" for="minutes-number">
            <input app-input mono id="minutes-number" type="number" inputmode="numeric" min="1" [value]="minutes.number" (change)="patch({ number: +$any($event.target).value })" />
          </app-field>
          <app-field label="Apertura" for="minutes-opened">
            <input app-input mono id="minutes-opened" type="time" [value]="time(minutes.openedAt)" (change)="patchTime('openedAt', $any($event.target).value)" />
          </app-field>
          <app-field label="Cierre" for="minutes-closed">
            <input app-input mono id="minutes-closed" type="time" [value]="time(minutes.closedAt)" (change)="patchTime('closedAt', $any($event.target).value)" />
          </app-field>
          <span></span>
          <app-field class="@2xl:col-span-2" label="Preside" for="minutes-presides">
            <select app-select id="minutes-presides" [value]="minutes.presidedBy?.firefighterId ?? ''" (change)="patch({ presidedBy: $any($event.target).value || null })">
              <option value="">Sin indicar</option>
              @for (person of $invitees(); track person.firefighterId) {
                <option [value]="person.firefighterId">{{ person.name }} · {{ person.position }}</option>
              }
            </select>
          </app-field>
          <app-field class="@2xl:col-span-2" label="Secretario" for="minutes-secretary">
            <select app-select id="minutes-secretary" [value]="minutes.secretary?.firefighterId ?? ''" (change)="patch({ secretaryId: $any($event.target).value || null })">
              <option value="">Sin indicar</option>
              @for (person of $invitees(); track person.firefighterId) {
                <option [value]="person.firefighterId">{{ person.name }} · {{ person.position }}</option>
              }
            </select>
          </app-field>
        </section>

        <!-- Asistencia -->
        @if (minutes.attendance; as attendance) {
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="minutes-attendance">
            <app-section-label id="minutes-attendance">Asistencia</app-section-label>
            <span class="text-body">{{ attendance.present }} {{ attendance.present === 1 ? 'presente' : 'presentes' }} de {{ attendance.invited }} · {{ attendance.excused }} con excusa · {{ attendance.absent }} {{ attendance.absent === 1 ? 'ausente' : 'ausentes' }}</span>
            @if (attendance.quorum; as quorum) {
              <span class="text-body inline-flex items-center gap-2" [class]="quorum.reached ? 'text-success' : 'text-warning'">
                <app-icon [name]="quorum.reached ? 'circle-check' : 'flag'" [size]="18" />
                Quórum {{ quorum.required }} · {{ quorum.reached ? 'se alcanzó' : 'no se alcanzó' }}
              </span>
            }
            @if (!attendance.rollClosed && minutes.meetingId) {
              <app-notice variant="info">La lista de la sesión no está cerrada: la asistencia se actualiza sola hasta cerrarla.</app-notice>
              <a app-button variant="tonal" class="self-start" [routerLink]="['/meetings/manage', minutes.meetingId, 'roll']">
                <app-icon name="list-checks" [size]="20" />
                Pasar lista
              </a>
            }
          </section>
        }

        <!-- Puntos -->
        @for (item of $items(); track item.id; let i = $index) {
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" [attr.aria-label]="'Punto ' + (i + 1)">
            <div class="flex items-center gap-2">
              <span class="text-body-lg font-mono">{{ i + 1 }}.</span>
              @if (item.kind === 'ADDED') {
                <input app-input class="grow" [attr.aria-label]="'Título del punto ' + (i + 1)" [value]="item.title" (change)="saveTitle(item, $any($event.target).value)" />
              } @else {
                <b class="text-body-lg grow">{{ item.title }}</b>
              }
              @if (item.kind !== 'MISCELLANEOUS') {
                <button app-icon-button type="button" variant="ghost" icon="trash" [label]="'Quitar el punto ' + (i + 1)" [attr.aria-label]="'Quitar el punto ' + (i + 1)" (click)="removeItem(item)"></button>
              }
            </div>
            <app-field label="Lo tratado" [for]="'item-notes-' + item.id">
              <textarea app-input [id]="'item-notes-' + item.id" rows="3" [value]="notes(item)" (input)="typeNotes(item, $any($event.target).value)"></textarea>
            </app-field>
            @for (agreement of item.agreements; track agreement.id) {
              <div class="bg-background flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2">
                <span class="text-caption font-mono font-bold">{{ agreement.code }}</span>
                <span class="text-body min-w-0 grow basis-48">{{ agreement.text }}</span>
                <span class="text-caption text-muted-foreground">{{ owner(agreement) }} · {{ day(agreement.dueOn) }}</span>
                <button app-button type="button" variant="text" (click)="editAgreement(item, agreement)">Editar</button>
              </div>
            }
            <button app-button type="button" variant="tonal" class="self-start" (click)="addAgreement(item)">
              <app-icon name="plus" [size]="20" />
              Agregar acuerdo
            </button>
          </section>
        }
        <div class="flex gap-2">
          <input app-input class="grow" id="minutes-new-item" autocomplete="off" maxlength="200" placeholder="Agregar punto" aria-label="Agregar punto" enterkeyhint="enter" [value]="$newItem()" (input)="$newItem.set($any($event.target).value)" (keydown.enter)="$event.preventDefault(); addItem()" />
          <button app-button type="button" variant="tonal" (click)="addItem()">Agregar</button>
        </div>
      } @else {
        <app-minutes-document [minutes]="minutes" />
        @if (minutes.status === 'APPROVED' && $openAgreements().length) {
          <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="minutes-follow">
            <app-section-label id="minutes-follow">Seguimiento de acuerdos</app-section-label>
            @for (row of $openAgreements(); track row.agreement.id) {
              <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 last:border-b-0">
                <span class="text-caption font-mono font-bold">{{ row.agreement.code }}</span>
                <span class="text-body min-w-0 grow basis-48">{{ row.agreement.text }}</span>
                <app-chip [variant]="tag(row.agreement).tone"><app-icon [name]="tag(row.agreement).icon" [size]="14" />{{ tag(row.agreement).label }}</app-chip>
                <button app-button type="button" variant="text" (click)="followUp(row.item, row.agreement)">Cambiar fecha o responsable</button>
              </div>
            }
          </section>
        }
      }

      @if (minutes.log.length) {
        <section class="flex flex-col gap-1" aria-labelledby="minutes-log">
          <app-section-label id="minutes-log">Bitácora</app-section-label>
          @for (line of minutes.log; track $index) {
            <span class="text-caption text-muted-foreground"><span class="font-mono">{{ stamp(line.at) }}</span> · {{ line.text }}{{ line.by ? ' · ' + line.by : '' }}</span>
          }
        </section>
      }

      <!-- Hoja para imprimir -->
      <div #sheet class="hidden">
        <app-minutes-print [minutes]="minutes" />
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="5" label="Cargando el acta…" />
    }

    <app-agreement-sheet [target]="$agreementTarget()" (saved)="agreementSaved()" (dismiss)="$agreementTarget.set(null)" />
    <app-note-sheet [request]="$noteRequest()" [busy]="!!$busy()" (send)="sendNote($event)" (dismiss)="$note.set(null)" />

    <app-form-sheet [open]="$approving()" title="Aprobar acta" description="Se aprueba en una sesión posterior del mismo libro." (dismiss)="$approving.set(false)">
      <form id="approval-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); approve()">
        <app-field label="Sesión" for="approval-session">
          <select app-select id="approval-session" [value]="$approvalMeetingId()" (change)="$approvalMeetingId.set($any($event.target).value)">
            <option value="">Elegir sesión…</option>
            @for (meeting of $laterSessions(); track meeting.id) {
              <option [value]="meeting.id">{{ meeting.title }} · {{ day(meeting.startsAt) }}</option>
            }
          </select>
        </app-field>
        <app-field label="Observaciones (opcional)" for="approval-notes">
          <input app-input id="approval-notes" autocomplete="off" maxlength="300" enterkeyhint="send" [value]="$approvalNotes()" (input)="$approvalNotes.set($any($event.target).value)" />
        </app-field>
        @if (!$laterSessions().length) {
          <app-notice variant="info">No hay una sesión posterior de este libro. Cítala en «Citaciones».</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$approving.set(false)">Volver</button>
        <button app-button type="submit" form="approval-form" [disabled]="!$approvalMeetingId()" [loading]="$busy() === 'approve'">Aprobar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MinutesEditorComponent {
  readonly #api = inject(MinutesApi);
  readonly #meetings = inject(MeetingsApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #realtime = inject(RealtimeService);

  readonly $id = input.required<string>({ alias: 'id' });
  protected readonly $minutes = signal<Minutes | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $editable = computed(() => this.$minutes()?.status === 'DRAFT');
  protected readonly $items = computed(() => (this.$minutes()?.items ?? []).filter((i) => !i.removed).sort((a, b) => a.order - b.order));
  protected readonly $openAgreements = computed(() => this.$items().flatMap((item) => item.agreements.filter((a) => a.status === 'PENDING').map((agreement) => ({ item, agreement }))));
  protected readonly $invitees = signal<readonly Invitee[]>([]);
  protected readonly $newItem = signal('');

  // Lo tratado: lo escrito gana sobre el servidor hasta guardarse.
  readonly #notes = signal<ReadonlyMap<string, string>>(new Map());
  readonly #dirty = new Set<string>();
  readonly #flush$ = new Subject<void>();
  protected readonly $saving = signal(false);
  readonly #saved = signal(false);
  protected readonly $saveState = computed(() => (this.$saving() || this.#notes().size ? 'Guardando…' : this.#saved() ? 'Guardado' : ''));

  protected readonly $agreementTarget = signal<AgreementTarget | null>(null);
  protected readonly $note = signal<NoteAction | null>(null);
  protected readonly $noteRequest = computed<NoteSheetRequest | null>(() => {
    const note = this.$note();
    if (note === 'errata') return { title: 'Fe de erratas', description: 'Queda unida al acta aprobada, con la fecha y tu nombre.', label: 'Corrección', required: true, confirm: 'Agregar' };
    if (note === 'void') return { title: 'Anular el acta', description: 'Los acuerdos pendientes quedan descartados. El número queda ocupado.', label: 'Motivo', required: true, confirm: 'Anular', variant: 'destructive' };
    return null;
  });
  protected readonly $approving = signal(false);
  protected readonly $approvalMeetingId = signal('');
  protected readonly $approvalNotes = signal('');
  readonly #sessions = signal<readonly Meeting[]>([]);
  protected readonly $laterSessions = computed(() => {
    const minutes = this.$minutes();
    if (!minutes) return [];
    const kind = minutes.book.kind === 'DIRECTORY' ? 'DIRECTORY_SESSION' : 'COMPANY_SESSION';
    const after = minutes.meeting.startsAt ?? '';
    return this.#sessions().filter(
      (m) =>
        m.kind === kind &&
        (m.status === 'SENT' || m.status === 'HELD') &&
        m.startsAt > after &&
        m.id !== minutes.meetingId &&
        (minutes.book.kind === 'DIRECTORY' || (m.audience.companyIds ?? []).includes(minutes.book.companyId ?? '')),
    );
  });
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  constructor() {
    toObservable(this.$id)
      .pipe(
        switchMap((id) => this.#load(id)),
        takeUntilDestroyed(),
      )
      .subscribe();
    this.#realtime
      .watch({ rooms: () => [this.#realtime.tenantRoom()], types: ['minutes.updated', 'agreement.updated'], pollMs: 60_000 })
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.#notes().size && !this.$saving()) this.#load(this.$id()).subscribe();
      });
    this.#flush$.pipe(debounceTime(SAVE_DEBOUNCE_MS), takeUntilDestroyed()).subscribe(() => this.#saveNotes());
    registerPullToRefresh(() => firstValueFrom(this.#load(this.$id()), { defaultValue: null }));
  }

  protected notes(item: MinutesItem): string {
    return this.#notes().get(item.id) ?? item.notes;
  }

  protected typeNotes(item: MinutesItem, value: string) {
    this.#notes.update((map) => new Map(map).set(item.id, value));
    this.#dirty.add(item.id);
    this.#flush$.next();
  }

  #saveNotes() {
    const minutes = this.$minutes();
    if (!minutes || this.$saving() || !this.#dirty.size) return;
    const [itemId] = this.#dirty;
    this.#dirty.delete(itemId);
    const item = minutes.items.find((i) => i.id === itemId);
    const text = this.#notes().get(itemId);
    if (!item || text === undefined) return;
    this.$saving.set(true);
    this.#api
      .saveItem(minutes.id, itemId, { notes: text, version: item.version })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.$minutes.set(saved);
          // Solo se suelta lo que se guardó: si siguió escribiendo, queda pendiente.
          this.#notes.update((map) => {
            const next = new Map(map);
            if (next.get(itemId) === text) next.delete(itemId);
            return next;
          });
          this.#saved.set(true);
          if (this.#dirty.size || this.#notes().has(itemId)) {
            if (this.#notes().has(itemId)) this.#dirty.add(itemId);
            this.#flush$.next();
          }
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          const current = details['current'] as (MinutesItem & Partial<Minutes>) | undefined;
          if (code === 'STALE_UPDATE' && current) {
            // Otra persona editó el punto: se toma su versión y se vuelve a guardar lo escrito aquí, sin perderlo.
            if (current.items) this.$minutes.set(current as Minutes);
            else this.#replaceItem(current);
            this.#dirty.add(itemId);
            this.#toast.show('Otra persona también editó este punto. Revisa que el texto quede bien.', 'warning');
            this.#flush$.next();
            return;
          }
          this.#dirty.add(itemId);
          this.#toast.show(minutesErrorText(code, status, details), 'error');
        },
      });
  }

  protected saveTitle(item: MinutesItem, title: string) {
    const minutes = this.$minutes();
    if (!minutes || !title.trim() || title === item.title) return;
    this.#api.saveItem(minutes.id, item.id, { title: title.trim(), version: item.version }).subscribe({ next: (saved) => this.$minutes.set(saved), error: (error) => this.#toastError(error) });
  }

  protected async removeItem(item: MinutesItem) {
    const minutes = this.$minutes();
    if (!minutes) return;
    const ok = await this.#confirm.ask({ title: 'Quitar el punto', message: `«${item.title}» sale del acta. Queda en la bitácora.`, confirmText: 'Quitar', destructive: true });
    if (ok) this.#api.saveItem(minutes.id, item.id, { removed: true, version: item.version }).subscribe({ next: (saved) => this.$minutes.set(saved), error: (error) => this.#toastError(error) });
  }

  protected addItem() {
    const minutes = this.$minutes();
    const title = this.$newItem().trim();
    if (!minutes || !title) return;
    this.#api.saveItem(minutes.id, crypto.randomUUID(), { title }).subscribe({
      next: (saved) => {
        this.$newItem.set('');
        this.$minutes.set(saved);
      },
      error: (error) => this.#toastError(error),
    });
  }

  protected patch(body: Readonly<{ number?: number; presidedBy?: string | null; secretaryId?: string | null; openedAt?: string | null; closedAt?: string | null }>) {
    const minutes = this.$minutes();
    if (!minutes) return;
    this.$saving.set(true);
    this.#api
      .update(minutes.id, { ...body, version: minutes.version })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.$minutes.set(saved);
          this.#saved.set(true);
        },
        error: (error) => {
          this.#toastError(error);
          this.#load(minutes.id).subscribe();
        },
      });
  }

  protected patchTime(field: 'openedAt' | 'closedAt', time: string) {
    const base = this.$minutes()?.meeting.startsAt;
    if (!time) return this.patch({ [field]: null });
    const date = base ? new Date(base) : new Date();
    const [h, m] = time.split(':').map(Number);
    date.setHours(h, m, 0, 0);
    this.patch({ [field]: date.toISOString() });
  }

  protected addAgreement(item: MinutesItem) {
    const minutes = this.$minutes();
    if (minutes) this.$agreementTarget.set({ minutesId: minutes.id, itemId: item.id, book: this.#book(minutes), agreement: null });
  }

  protected editAgreement(item: MinutesItem, agreement: Agreement) {
    const minutes = this.$minutes();
    if (minutes) this.$agreementTarget.set({ minutesId: minutes.id, itemId: item.id, book: this.#book(minutes), agreement });
  }

  protected followUp(item: MinutesItem, agreement: Agreement) {
    const minutes = this.$minutes();
    if (minutes) this.$agreementTarget.set({ minutesId: minutes.id, itemId: item.id, book: this.#book(minutes), agreement, followUpOnly: true });
  }

  protected agreementSaved() {
    this.$agreementTarget.set(null);
    this.#load(this.$id()).subscribe();
  }

  protected async closeDrafting() {
    const minutes = this.$minutes();
    if (!minutes) return;
    const ok = await this.#confirm.ask({ title: 'Cerrar la redacción', message: 'El acta queda por aprobar en la próxima sesión, con la asistencia de la lista de hoy.', confirmText: 'Cerrar redacción' });
    if (ok) this.#run('close', this.#api.close(minutes.id), 'Cerraste la redacción. Queda por aprobar.');
  }

  protected reopen() {
    const minutes = this.$minutes();
    if (minutes) this.#run('reopen', this.#api.reopen(minutes.id), 'El acta volvió a borrador.');
  }

  protected openApproval() {
    this.$approvalMeetingId.set('');
    this.$approvalNotes.set('');
    this.$approving.set(true);
    this.#meetings.list().subscribe({ next: (list) => this.#sessions.set(list), error: () => undefined });
  }

  protected approve() {
    const minutes = this.$minutes();
    if (minutes && this.$approvalMeetingId())
      this.#run('approve', this.#api.approve(minutes.id, this.$approvalMeetingId(), this.$approvalNotes().trim() || null), `Aprobaste el ${minutesTitle(minutes).toLowerCase()}.`, () => this.$approving.set(false));
  }

  protected sendNote(text: string | null) {
    const minutes = this.$minutes();
    const note = this.$note();
    if (!minutes || !text || !note) return;
    if (note === 'errata') this.#run('errata', this.#api.errata(minutes.id, text), 'Agregaste la fe de erratas.', () => this.$note.set(null));
    else this.#run('void', this.#api.void(minutes.id, text), 'Anulaste el acta. Sus acuerdos pendientes quedaron descartados.', () => this.$note.set(null));
  }

  protected async uploadSigned(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const minutes = this.$minutes();
    if (!file || !minutes) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return this.#toast.show('Solo PDF, JPEG, PNG o WEBP.', 'error');
    if (file.size > 10 * 1024 * 1024) return this.#toast.show('El archivo pesa más de 10 MB.', 'error');
    this.$busy.set('file');
    try {
      const fileId = await this.#api.upload(file);
      const saved = await firstValueFrom(this.#api.signedFile(minutes.id, fileId));
      this.$minutes.set(saved);
      this.#toast.show('Subiste el acta firmada.', 'success');
    } catch (error) {
      this.#toastError(error);
    } finally {
      this.$busy.set(null);
    }
  }

  protected async openFile(minutes: Minutes) {
    const url = await this.#api.fileUrl(minutes).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el acta firmada.', 'error');
  }

  protected print() {
    const minutes = this.$minutes();
    printSheet(this.sheet()?.nativeElement.firstElementChild, minutes ? minutesTitle(minutes) : 'Acta', { footer: true });
  }

  #run(key: string, request: Observable<Minutes>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: (saved) => {
        this.$minutes.set(saved);
        this.#toast.show(success, 'success');
        done?.();
      },
      error: (error) => this.#toastError(error),
    });
  }

  #replaceItem(item: MinutesItem) {
    this.$minutes.update((minutes) => minutes && { ...minutes, items: minutes.items.map((i) => (i.id === item.id ? { ...i, ...item } : i)) });
  }

  #book(minutes: Minutes): BookRef {
    return { kind: minutes.book.kind, companyId: minutes.book.companyId };
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(minutesErrorText(code, status, details), 'error');
  }

  #load(id: string) {
    return this.#api.find(id).pipe(
      tap((minutes) => {
        this.$error.set(null);
        this.$minutes.set(minutes);
        if (minutes.meetingId && !this.$invitees().length) this.#meetings.invitees(minutes.meetingId).subscribe({ next: (list) => this.$invitees.set(list), error: () => undefined });
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(minutesErrorText(code, status, details));
        return EMPTY;
      }),
    );
  }

  protected title = minutesTitle;
  protected status = (minutes: Minutes) => MINUTES_STATUS[minutes.status];
  protected day = dayText;
  protected time = clock;
  protected owner = (agreement: Agreement) => ownerText(agreement.owner);
  protected tag = agreementTag;
  protected stamp = (iso: string) => new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}
