import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, combineLatest, EMPTY, firstValueFrom, switchMap, tap } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import {
  dayText,
  Fund,
  FUND_SOURCE_LABEL,
  FUND_SOURCES,
  FundSource,
  money,
  parseMoney,
  todayIso,
  Treasury,
  TREASURY_FILE_MAX,
  TREASURY_FILE_TYPES,
  TreasuryAccount,
  TreasuryApi,
  treasuryErrorText,
} from 'src/app/shared/treasury';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  EmptyStateComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  ProgressBarComponent,
  SegmentedComponent,
  SegmentedOption,
  SelectComponent,
  ToastService,
} from 'src/ui';

interface FundForm {
  name: string;
  source: FundSource;
  sourceName: string;
  granted: string;
  grantedOn: string;
  reportDueOn: string;
  purpose: string;
  withIncome: boolean;
  accountId: string;
  documentNumber: string;
}

/**
 * Fondos que se rinden (contrato 51): cada uno con su origen, lo recibido, lo rendido, lo que falta rendir y el plazo
 * («Atrasada» con texto e ícono). «Nuevo fondo» registra también el ingreso, si ya llegó. Tocar uno abre su detalle.
 */
@Component({
  selector: 'app-funds-panel',
  imports: [
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    EmptyStateComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    ProgressBarComponent,
    SegmentedComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <app-segmented class="w-full @2xl:w-80" label="Estado" [options]="statuses" [(value)]="$status" />
      <span class="grow"></span>
      @if ($treasury().canManage) {
        <button app-button type="button" (click)="openNew()">
          <app-icon name="plus" [size]="20" />
          Nuevo fondo
        </button>
      }
    </div>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($funds(); as funds) {
      <div class="grid gap-3.5 @4xl:grid-cols-2">
        @for (f of funds; track f.id) {
          <button type="button" class="bg-card border-border rounded-card material:border-0 material:shadow-xs hover:bg-muted flex flex-col gap-2 border p-4 text-left" (click)="openFund(f)">
            <span class="flex flex-wrap items-start gap-2">
              <span class="flex grow flex-col">
                <b class="text-body-lg">{{ f.name }}</b>
                <span class="text-caption text-muted-foreground">{{ source(f) }} · recibido el {{ day(f.grantedOn) }}</span>
              </span>
              @if (f.overdue) {
                <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />Rendición atrasada</app-chip>
              } @else if (f.closed) {
                <app-chip><app-icon name="lock" [size]="14" />Cerrado</app-chip>
              }
            </span>
            <app-progress-bar [value]="f.totals.received ? (f.totals.reported / f.totals.received) * 100 : 0" [label]="'Rendido de ' + f.name" />
            <span class="text-body">Recibido {{ money(f.totals.received) }} · rendido {{ money(f.totals.reported) }} · <b>por rendir {{ money(f.totals.toReport) }}</b></span>
            <span class="text-caption text-muted-foreground">Imputado {{ money(f.totals.allocated) }}{{ f.reportDueOn ? ' · plazo ' + day(f.reportDueOn) : ' · sin plazo' }}</span>
          </button>
        } @empty {
          <app-empty-state class="@4xl:col-span-2" icon="banknote" [title]="$status() === 'OPEN' ? 'Sin fondos por rendir' : 'Sin fondos cerrados'" description="Una subvención, un aporte o una donación con destino: sus gastos se rinden desde aquí." />
        }
      </div>
    } @else if (!$error()) {
      <app-list-skeleton rows="3" label="Cargando los fondos…" />
    }

    <app-form-sheet [open]="!!$form()" title="Nuevo fondo" (dismiss)="$form.set(null)">
      @if ($form(); as form) {
        <form id="fund-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
          <app-field label="Nombre" for="fund-name" hint="Por ejemplo: Subvención municipal 2026.">
            <input app-input id="fund-name" maxlength="120" autocomplete="off" enterkeyhint="next" [value]="form.name" (input)="patch({ name: $any($event.target).value })" />
          </app-field>
          <div class="grid gap-3 @md:grid-cols-2">
            <app-field label="Origen" for="fund-source">
              <select app-select id="fund-source" [value]="form.source" (change)="patch({ source: $any($event.target).value })">
                @for (s of sources; track s.value) {
                  <option [value]="s.value">{{ s.label }}</option>
                }
              </select>
            </app-field>
            <app-field label="Quién lo da (opcional)" for="fund-source-name" hint="Por ejemplo: Municipalidad de Valdivia.">
              <input app-input id="fund-source-name" maxlength="120" autocomplete="off" [value]="form.sourceName" (input)="patch({ sourceName: $any($event.target).value })" />
            </app-field>
            <app-field label="Monto" for="fund-granted">
              <input app-input mono id="fund-granted" inputmode="numeric" autocomplete="off" [value]="form.granted" (input)="patch({ granted: $any($event.target).value })" />
            </app-field>
            <app-field label="Otorgado el" for="fund-granted-on">
              <input app-input id="fund-granted-on" type="date" [max]="today" [value]="form.grantedOn" (input)="patch({ grantedOn: $any($event.target).value })" />
            </app-field>
            <app-field label="Plazo para rendir (opcional)" for="fund-due">
              <input app-input id="fund-due" type="date" [value]="form.reportDueOn" (input)="patch({ reportDueOn: $any($event.target).value })" />
            </app-field>
          </div>
          <app-field label="Objetivo (opcional)" for="fund-purpose" hint="En qué se debe gastar.">
            <input app-input id="fund-purpose" maxlength="300" autocomplete="off" [value]="form.purpose" (input)="patch({ purpose: $any($event.target).value })" />
          </app-field>
          <app-checkbox [checked]="form.withIncome" (checkedChange)="patch({ withIncome: $event })">El dinero ya llegó: registrar el ingreso</app-checkbox>
          @if (form.withIncome) {
            <div class="grid gap-3 @md:grid-cols-2">
              <app-field label="Entró a la cuenta" for="fund-account">
                <select app-select id="fund-account" [value]="form.accountId" (change)="patch({ accountId: $any($event.target).value })">
                  @for (a of $accounts(); track a.id) {
                    <option [value]="a.id">{{ a.name }}</option>
                  }
                </select>
              </app-field>
              <app-field label="N° de documento (opcional)" for="fund-doc">
                <input app-input mono id="fund-doc" maxlength="40" autocomplete="off" enterkeyhint="done" [value]="form.documentNumber" (input)="patch({ documentNumber: $any($event.target).value })" />
              </app-field>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button app-button type="button" variant="tonal" (click)="fileInput.click()">
                <app-icon name="camera" [size]="20" />
                {{ $file() ? 'Cambiar comprobante' : 'Comprobante (opcional)' }}
              </button>
              <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
              @if ($file(); as file) {
                <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
              }
            </div>
          }
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$form.set(null)">Volver</button>
        <button app-button type="submit" form="fund-form" [loading]="$saving()">Crear fondo</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class FundsPanelComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  readonly $treasury = input.required<Treasury>({ alias: 'treasury' });
  readonly $refresh = input(0, { alias: 'refresh' });

  protected readonly today = todayIso();
  protected readonly sources = FUND_SOURCES;
  protected readonly statuses: SegmentedOption<'OPEN' | 'CLOSED'>[] = [
    { value: 'OPEN', label: 'Abiertos' },
    { value: 'CLOSED', label: 'Cerrados' },
  ];
  protected readonly $status = signal<'OPEN' | 'CLOSED'>('OPEN');
  protected readonly $funds = signal<readonly Fund[] | null>(null);
  protected readonly $accounts = signal<readonly TreasuryAccount[]>([]);
  protected readonly $error = signal<string | null>(null);
  protected readonly $form = signal<FundForm | null>(null);
  protected readonly $file = signal<File | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  readonly #reload = signal(0);

  constructor() {
    combineLatest([toObservable(this.$treasury), toObservable(this.$status), toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(([treasury, status]) =>
          this.#api.funds(treasury.id, status).pipe(
            tap((funds) => {
              this.$error.set(null);
              this.$funds.set([...funds].sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.reportDueOn ?? '9').localeCompare(b.reportDueOn ?? '9')));
            }),
            catchError((error) => {
              const { code, status: http, details } = readApiError(error);
              this.$error.set(treasuryErrorText(code, http, details));
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected openFund(f: Fund) {
    void this.#router.navigate(['/treasury/funds', f.id], { queryParams: { treasury: this.$treasury().id } });
  }

  protected openNew() {
    this.$sheetError.set(null);
    this.$file.set(null);
    this.#api.accounts(this.$treasury().id).subscribe({
      next: (list) => {
        const live = list.filter((a) => !a.archived);
        this.$accounts.set(live);
        this.$form.update((form) => (form && !form.accountId ? { ...form, accountId: live.find((a) => a.kind === 'BANK')?.id ?? live[0]?.id ?? '' } : form));
      },
    });
    this.$form.set({ name: '', source: 'MUNICIPALITY', sourceName: '', granted: '', grantedOn: todayIso(), reportDueOn: '', purpose: '', withIncome: true, accountId: '', documentNumber: '' });
  }

  protected patch(change: Partial<FundForm>) {
    this.$form.update((form) => (form ? { ...form, ...change } : form));
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!TREASURY_FILE_TYPES.includes(file.type)) return this.$sheetError.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > TREASURY_FILE_MAX) return this.$sheetError.set('El archivo pesa más de 10 MB.');
    this.$sheetError.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const form = this.$form();
    if (!form || this.$saving()) return;
    const grantedAmount = parseMoney(form.granted);
    if (!form.name.trim()) return this.$sheetError.set('Escribe el nombre.');
    if (!grantedAmount) return this.$sheetError.set('Escribe el monto.');
    if (form.withIncome && !form.accountId) return this.$sheetError.set('Elige la cuenta.');
    this.$saving.set(true);
    this.$sheetError.set(null);
    try {
      const file = this.$file();
      const fileId = form.withIncome && file ? await this.#api.upload(file) : null;
      const fund = await firstValueFrom(
        this.#api.createFund(this.$treasury().id, {
          name: form.name.trim(),
          source: form.source,
          sourceName: form.sourceName.trim() || null,
          grantedAmount,
          grantedOn: form.grantedOn,
          reportDueOn: form.reportDueOn || null,
          purpose: form.purpose.trim() || null,
          income: form.withIncome ? { accountId: form.accountId, occurredOn: form.grantedOn, documentNumber: form.documentNumber.trim() || null, fileId } : null,
        }),
      );
      this.#toast.show(`Fondo «${fund.name}» creado.`, 'success');
      this.$form.set(null);
      this.openFund(fund);
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$sheetError.set(treasuryErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  protected money = money;
  protected day = dayText;
  protected source = (f: Fund) => f.sourceName || FUND_SOURCE_LABEL[f.source];
}
