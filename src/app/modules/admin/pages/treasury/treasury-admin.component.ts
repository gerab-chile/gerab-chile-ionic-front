import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { money, TreasuryApi, TreasuryCategory, treasuryErrorText, TreasuryOverviewRow, TreasurySettings } from 'src/app/shared/treasury';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  TableCardComponent,
  TableComponent,
  TdComponent,
  ThComponent,
  ToastService,
  TrComponent,
} from 'src/ui';

type CategoryKind = TreasuryCategory['kind'];
const KIND_LABEL: Record<CategoryKind, string> = { INCOME: 'Ingreso', EXPENSE: 'Egreso', BOTH: 'Ingreso y egreso' };

/**
 * Administración › «Tesorería del cuerpo» (T-077 · contrato 51, `tenant-settings:manage`): todas las tesorerías con su
 * saldo, cuotas por cobrar, rendiciones atrasadas y movimientos sin comprobante; los ajustes (desde qué mes se cobran
 * cuotas, el día del recordatorio, los avisos de rendición y si el cuerpo maneja o solo ve las tesorerías de las
 * compañías) y las categorías.
 */
@Component({
  selector: 'app-treasury-admin',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    ListSkeletonComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    TableCardComponent,
    TableComponent,
    TdComponent,
    ThComponent,
    TrComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[2fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Tesorería del cuerpo</h1>

    <div class="flex flex-col gap-3">
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      <app-section-label>Tesorerías</app-section-label>
      @if ($overview(); as rows) {
        <div app-table-card>
          <table app-table>
            <thead>
              <tr>
                <th app-th>Tesorería</th>
                <th app-th class="text-right">Saldo</th>
                <th app-th class="text-right">Cuotas por cobrar</th>
                <th app-th>Alertas</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.treasuryId) {
                <tr app-tr selectable (click)="open(row)">
                  <td app-td><b>{{ row.name }}</b></td>
                  <td app-td class="text-right font-mono" [class.text-accent]="row.balance < 0">{{ money(row.balance) }}</td>
                  <td app-td class="text-right font-mono">{{ row.duesOwed ? money(row.duesOwed) + ' (' + row.firefightersOwing + ')' : '—' }}</td>
                  <td app-td>
                    <span class="flex flex-wrap gap-1">
                      @if (row.overdueReports) {
                        <app-chip variant="critical"><app-icon name="triangle-alert" [size]="14" />{{ row.overdueReports }} {{ row.overdueReports === 1 ? 'rendición atrasada' : 'rendiciones atrasadas' }}</app-chip>
                      }
                      @if (row.withoutFile) {
                        <app-chip variant="warning"><app-icon name="paperclip" [size]="14" />{{ row.withoutFile }} sin comprobante</app-chip>
                      }
                      @if (!row.overdueReports && !row.withoutFile) {
                        <span class="text-muted-foreground">—</span>
                      }
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="text-caption text-muted-foreground">Entre paréntesis, cuántos voluntarios deben. Toca una tesorería para abrirla.</p>
      } @else if (!$error()) {
        <app-list-skeleton rows="4" label="Cargando las tesorerías…" />
      }

      <div class="flex items-center gap-2">
        <app-section-label class="grow">Categorías</app-section-label>
        <button app-button type="button" variant="text" (click)="openCategory(null)">
          <app-icon name="plus" [size]="18" />
          Nueva
        </button>
      </div>
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (c of $categories(); track c.id; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first" [class.opacity-60]="c.archived">
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ c.name }}{{ c.archived ? ' (archivada)' : '' }}</b>
              <span class="text-caption text-muted-foreground">{{ kind(c) }}{{ c.systemCode ? ' · del sistema' : '' }}</span>
            </span>
            @if (!c.systemCode) {
              @if (!c.archived) {
                <button app-button type="button" variant="text" (click)="openCategory(c)">Editar</button>
              }
              <button app-button type="button" variant="text" [loading]="$busy() === c.id" (click)="archive(c)">{{ c.archived ? 'Restaurar' : 'Archivar' }}</button>
            }
          </li>
        }
      </ul>
    </div>

    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="treasury-settings">
        <app-section-label id="treasury-settings">Ajustes</app-section-label>
        <app-field label="Cuotas desde el mes" for="ts-start" hint="Sin él no se generan cuotas.">
          <input app-input id="ts-start" type="month" [value]="$start()" (input)="$start.set($any($event.target).value)" />
        </app-field>
        <app-field label="Recordatorio de cuotas, día del mes" for="ts-day" hint="Del 1 al 28. Vacío: solo cuando el tesorero lo pide.">
          <input app-input mono id="ts-day" type="number" inputmode="numeric" min="1" max="28" [value]="$day()" (input)="$day.set($any($event.target).value)" />
        </app-field>
        <app-field label="Avisos de rendición, días antes" for="ts-notice" hint="Separados por coma. 0 = el día del plazo.">
          <input app-input mono id="ts-notice" inputmode="numeric" autocomplete="off" [value]="$notice()" (input)="$notice.set($any($event.target).value)" />
        </app-field>
        <app-field label="Tesorerías de las compañías, desde el cuerpo" for="ts-access">
          <select app-select id="ts-access" [value]="$access()" (change)="$access.set($any($event.target).value)">
            <option value="SEE">El tesorero general solo las ve</option>
            <option value="MANAGE">El tesorero general las maneja</option>
          </select>
        </app-field>
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$saving()" (click)="saveSettings(settings)">
          <app-icon name="save" [size]="20" />
          Guardar ajustes
        </button>
      </section>
    }

    <app-form-sheet [open]="$categoryOpen()" [title]="$editing() ? 'Editar categoría' : 'Nueva categoría'" (dismiss)="$categoryOpen.set(false)">
      <form id="category-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveCategory()">
        <app-field label="Nombre" for="cat-name">
          <input app-input id="cat-name" maxlength="60" autocomplete="off" enterkeyhint="done" [value]="$name()" (input)="$name.set($any($event.target).value)" />
        </app-field>
        <app-field label="Para" for="cat-kind">
          <select app-select id="cat-kind" [value]="$kind()" (change)="$kind.set($any($event.target).value)">
            <option value="EXPENSE">Egresos</option>
            <option value="INCOME">Ingresos</option>
            <option value="BOTH">Ingresos y egresos</option>
          </select>
        </app-field>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$categoryOpen.set(false)">Volver</button>
        <button app-button type="submit" form="category-form" [loading]="$saving()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class TreasuryAdminComponent {
  readonly #api = inject(TreasuryApi);
  readonly #toast = inject(ToastService);
  readonly #router = inject(Router);

  protected readonly $overview = signal<readonly TreasuryOverviewRow[] | null>(null);
  protected readonly $categoriesAll = signal<readonly TreasuryCategory[]>([]);
  protected readonly $categories = computed(() => [...this.$categoriesAll()].sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort - b.sort || a.name.localeCompare(b.name, 'es')));
  protected readonly $settings = signal<TreasurySettings | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $start = signal('');
  protected readonly $day = signal('');
  protected readonly $notice = signal('');
  protected readonly $access = signal<'SEE' | 'MANAGE'>('SEE');
  protected readonly $categoryOpen = signal(false);
  protected readonly $editing = signal<TreasuryCategory | null>(null);
  protected readonly $name = signal('');
  protected readonly $kind = signal<CategoryKind>('EXPENSE');

  constructor() {
    this.#api.overview().subscribe({ next: (rows) => this.$overview.set(rows), error: (e) => this.#fail(e) });
    this.#loadCategories();
    this.#api.settings().subscribe({ next: (s) => this.#apply(s), error: (e) => this.#fail(e) });
  }

  protected open(row: TreasuryOverviewRow) {
    void this.#router.navigate(['/treasury'], { queryParams: { treasury: row.treasuryId } });
  }

  protected saveSettings(settings: TreasurySettings) {
    const day = this.$day().trim() ? Number(this.$day()) : null;
    if (day !== null && !(day >= 1 && day <= 28)) return this.#toast.show('El día del recordatorio va del 1 al 28.', 'error');
    const notice = this.$notice()
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
      .map(Number);
    if (notice.some((n) => !Number.isInteger(n) || n < 0)) return this.#toast.show('Los avisos de rendición son días enteros, separados por coma.', 'error');
    this.$saving.set(true);
    this.#api
      .saveSettings({ version: settings.version, duesStartMonth: this.$start() || null, duesReminderDay: day, fundReportNoticeDays: [...new Set(notice)].sort((a, b) => b - a), companyTreasuriesByTenant: this.$access() })
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show('Ajustes guardados.', 'success');
        },
        error: (error) => {
          this.#toastError(error);
          if (readApiError(error).code === 'STALE_UPDATE') this.#api.settings().subscribe({ next: (s) => this.#apply(s) });
        },
      });
  }

  protected openCategory(c: TreasuryCategory | null) {
    this.$editing.set(c);
    this.$name.set(c?.name ?? '');
    this.$kind.set(c?.kind ?? 'EXPENSE');
    this.$sheetError.set(null);
    this.$categoryOpen.set(true);
  }

  protected saveCategory() {
    const name = this.$name().trim();
    if (!name) return this.$sheetError.set('Escribe el nombre.');
    const editing = this.$editing();
    this.#save(editing ? this.#api.updateCategory(editing.id, { version: editing.version, name, kind: this.$kind() }) : this.#api.createCategory({ name, kind: this.$kind() }), `Categoría «${name}» guardada.`);
  }

  protected archive(c: TreasuryCategory) {
    this.$busy.set(c.id);
    this.#api
      .archiveCategory(c.id, !c.archived)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => this.#loadCategories(), error: (error) => this.#toastError(error) });
  }

  #save(request: Observable<unknown>, success: string) {
    this.$saving.set(true);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        this.$categoryOpen.set(false);
        this.#loadCategories();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$sheetError.set(code === 'DUPLICATE_VALUE' ? 'Ya hay una categoría con ese nombre.' : treasuryErrorText(code, status, details));
      },
    });
  }

  #apply(s: TreasurySettings) {
    this.$settings.set(s);
    this.$start.set(s.duesStartMonth ?? '');
    this.$day.set(s.duesReminderDay ? String(s.duesReminderDay) : '');
    this.$notice.set(s.fundReportNoticeDays.join(', '));
    this.$access.set(s.companyTreasuriesByTenant);
  }

  #loadCategories() {
    this.#api.categories().subscribe({ next: (list) => this.$categoriesAll.set(list), error: () => undefined });
  }

  #toastError(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.#toast.show(treasuryErrorText(code, status, details), 'error');
  }

  #fail(error: unknown) {
    const { code, status, details } = readApiError(error);
    this.$error.set(treasuryErrorText(code, status, details));
  }

  protected money = money;
  protected kind = (c: TreasuryCategory) => KIND_LABEL[c.kind];
}
