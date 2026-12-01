import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, EMPTY, finalize, switchMap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Agreement, AgreementSheetComponent, AgreementStatus, AgreementTarget, agreementTag, dayText, MinutesApi, minutesErrorText, ownerText } from 'src/app/shared/minutes';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  IconComponent,
  ListSkeletonComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  TrComponent,
} from 'src/ui';
import { AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import { bookFromKey } from './minutes-tab.component';

type Show = 'pending' | 'overdue' | 'done' | 'all';

/**
 * «Acuerdos» (contrato 46): todos los acuerdos del libro, con filtros, el acta de origen, el responsable (persona o cargo),
 * la fecha y su estado con texto e ícono. «Marcar cumplido» y «Descartar» con una nota, y «Cambiar fecha o responsable».
 */
@Component({
  selector: 'app-agreements-tab',
  imports: [
    AgreementSheetComponent,
    ButtonComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    IconComponent,
    ListSkeletonComponent,
    NoteSheetComponent,
    RouterLink,
    SegmentedComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-end gap-3">
      <app-field label="Libro" for="agreements-book">
        <select app-select id="agreements-book" [value]="$bookKey()" (change)="$bookKey.set($any($event.target).value)">
          <option value="">Todos mis libros</option>
          @for (book of $books(); track book.key) {
            <option [value]="book.key">{{ book.label }}</option>
          }
        </select>
      </app-field>
      <app-segmented class="w-full @2xl:w-lg" label="Mostrar" [options]="show" [(value)]="$show" />
    </div>

    @if ($list(); as list) {
      @if (list.length) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th>Acuerdo</th>
                <th app-th class="hidden @3xl:table-cell">Responsable</th>
                <th app-th>Plazo</th>
                <th app-th>Estado</th>
                <th app-th><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (agreement of list; track agreement.id) {
                <tr app-tr>
                  <td app-td>
                    <span class="flex flex-col">
                      <span>{{ agreement.text }}</span>
                      <a class="text-caption text-muted-foreground font-mono underline" [routerLink]="['/meetings/manage/minutes', agreement.minutesId]">Acuerdo {{ agreement.code }} · {{ agreement.book.label }}</a>
                      <span class="text-caption text-muted-foreground @3xl:hidden">{{ owner(agreement) }}</span>
                    </span>
                  </td>
                  <td app-td class="hidden @3xl:table-cell">{{ owner(agreement) }}</td>
                  <td app-td class="whitespace-nowrap">{{ day(agreement.dueOn) }}</td>
                  <td app-td><app-chip [variant]="tag(agreement).tone"><app-icon [name]="tag(agreement).icon" [size]="14" />{{ tag(agreement).label }}</app-chip></td>
                  <td app-td>
                    <span class="flex flex-wrap justify-end gap-1">
                      @if (agreement.status === 'PENDING') {
                        <button app-button type="button" variant="text" (click)="ask(agreement, 'DONE')">Cumplido</button>
                        <button app-button type="button" variant="text" (click)="followUp(agreement)">Cambiar</button>
                        <button app-button type="button" variant="text" (click)="ask(agreement, 'DISCARDED')">Descartar</button>
                      } @else if (agreement.minutesStatus !== 'VOIDED') {
                        <button app-button type="button" variant="text" [loading]="$busy() === agreement.id" (click)="setStatus(agreement, 'PENDING', null)">Reabrir</button>
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty-state icon="list-checks" title="Sin acuerdos en este filtro" description="Los acuerdos se agregan en cada punto del acta." />
      }
    } @else {
      <app-list-skeleton rows="5" label="Cargando los acuerdos…" />
    }

    <app-note-sheet [request]="$noteRequest()" [busy]="!!$busy()" (send)="sendNote($event)" (dismiss)="$asking.set(null)" />
    <app-agreement-sheet [target]="$target()" (saved)="changed()" (dismiss)="$target.set(null)" />
  `,
})
export class AgreementsTabComponent {
  readonly #api = inject(MinutesApi);
  readonly #toast = inject(ToastService);

  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly show: SegmentedOption<Show>[] = [
    { value: 'pending', label: 'Pendientes' },
    { value: 'overdue', label: 'Vencidos' },
    { value: 'done', label: 'Cumplidos' },
    { value: 'all', label: 'Todos' },
  ];
  protected readonly $books = computed(() => {
    const scope = this.$scope();
    return [
      ...(scope?.tenantWide ? [{ key: 'DIRECTORY', label: 'Directorio' }] : []),
      ...(scope?.companies ?? []).map((c) => ({ key: `COMPANY:${c.id}`, label: `${c.number}ª Compañía` })),
    ];
  });
  protected readonly $bookKey = signal('');
  protected readonly $show = signal<Show>('pending');
  protected readonly $list = signal<readonly Agreement[] | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $asking = signal<{ agreement: Agreement; status: AgreementStatus } | null>(null);
  protected readonly $target = signal<AgreementTarget | null>(null);
  readonly #reload = signal(0);
  protected readonly $noteRequest = computed<NoteSheetRequest | null>(() => {
    const asking = this.$asking();
    if (!asking) return null;
    return asking.status === 'DONE'
      ? { title: 'Marcar cumplido', description: `Acuerdo ${asking.agreement.code}: ${asking.agreement.text}`, label: 'Nota (opcional)', hint: 'Por ejemplo: se compraron el 12 de diciembre.', confirm: 'Marcar cumplido' }
      : { title: 'Descartar el acuerdo', description: `Acuerdo ${asking.agreement.code}: ${asking.agreement.text}`, label: 'Motivo (opcional)', confirm: 'Descartar', variant: 'destructive' };
  });

  constructor() {
    combineLatest([toObservable(this.$bookKey), toObservable(this.$show), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([key, show]) => {
          this.$list.set(null);
          const status = show === 'done' ? 'DONE' : show === 'pending' || show === 'overdue' ? 'PENDING' : undefined;
          return this.#api.agreements({ book: bookFromKey(key), ...(status ? { status } : {}), ...(show === 'overdue' ? { overdue: true } : {}) }).pipe(
            catchError((error) => {
              const { code, status: http, details } = readApiError(error);
              this.#toast.show(minutesErrorText(code, http, details), 'error');
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((list) => this.$list.set([...list].sort((a, b) => a.dueOn.localeCompare(b.dueOn))));
  }

  protected ask(agreement: Agreement, status: AgreementStatus) {
    this.$asking.set({ agreement, status });
  }

  protected sendNote(note: string | null) {
    const asking = this.$asking();
    if (asking) this.setStatus(asking.agreement, asking.status, note);
  }

  protected setStatus(agreement: Agreement, status: AgreementStatus, note: string | null) {
    if (this.$busy()) return;
    this.$busy.set(agreement.id);
    this.#api
      .setStatus(agreement.id, status, note, agreement.version)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(status === 'DONE' ? `Marcaste cumplido el acuerdo ${agreement.code}.` : status === 'DISCARDED' ? `Descartaste el acuerdo ${agreement.code}.` : `Reabriste el acuerdo ${agreement.code}.`, 'success');
          this.$asking.set(null);
          this.changed();
        },
        error: (error) => {
          const { code, status: http, details } = readApiError(error);
          this.#toast.show(minutesErrorText(code, http, details), 'error');
        },
      });
  }

  protected followUp(agreement: Agreement) {
    this.$target.set({ minutesId: agreement.minutesId, itemId: agreement.itemId, book: { kind: agreement.book.kind, companyId: agreement.book.companyId }, agreement, followUpOnly: true });
  }

  protected changed() {
    this.$target.set(null);
    this.#reload.update((n) => n + 1);
  }

  protected owner = (agreement: Agreement) => ownerText(agreement.owner);
  protected tag = agreementTag;
  protected day = dayText;
}
