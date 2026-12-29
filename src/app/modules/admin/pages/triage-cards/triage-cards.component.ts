import { afterNextRender, ChangeDetectionStrategy, Component, inject, Injector, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { MassCasualtyApi } from 'src/app/shared/mass-casualty/mass-casualty.api';
import { TriageCard, TriageCardBatch } from 'src/app/shared/mass-casualty/mass-casualty';
import { ButtonComponent, ConfirmService, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent, ToastService } from 'src/ui';
import { TriageCardSheetComponent } from './triage-card-sheet.component';

const SUGGESTED = 50;
const MAX = 200;

/**
 * Administración › «Tarjetas de triage» (T-150 · contrato 68): los lotes de tarjetas QR del cuerpo para el triage START
 * con víctimas múltiples. Se crean de 1 a 200 por lote (con su número correlativo `T-0054`), se imprimen recortables y
 * se pueden reimprimir. Una tarjeta queda unida para siempre a la víctima en que se escaneó. Con `tenant-settings:manage`.
 */
@Component({
  selector: 'app-triage-cards',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SkeletonComponent, TriageCardSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <h1 app-heading class="grow">Tarjetas de triage</h1>
      <button app-button type="button" (click)="openCreate()">
        <app-icon name="plus" [size]="20" />
        Crear tarjetas
      </button>
    </div>
    <p class="text-body text-muted-foreground">El voluntario escanea la tarjeta al hacer el triage; cada tarjeta sirve para una sola víctima. Imprímelas, recórtalas y llévalas en los carros.</p>

    <app-section-label>Lotes impresos</app-section-label>
    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($batches(); as batches) {
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (batch of batches; track batch.batchId; let first = $first) {
          <li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="flex min-w-0 grow basis-56 flex-col">
              <b class="text-body font-mono">{{ batch.first }} a {{ batch.last }}</b>
              <span class="text-caption text-muted-foreground">{{ day(batch.createdAt) }} · {{ plural(batch.count) }} · {{ batch.used }} de {{ batch.count }} usadas</span>
            </span>
            <button app-button type="button" variant="text" class="ml-auto" [loading]="$busy() === batch.batchId" (click)="reprint(batch)">
              <app-icon name="printer" [size]="18" />
              Reimprimir
            </button>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Todavía no hay tarjetas. Crea un lote e imprímelo antes de necesitarlo.</li>
        }
      </ul>
    } @else if (!$error()) {
      <app-skeleton class="h-32" />
    }

    <app-form-sheet [open]="$creating()" title="Crear tarjetas" description="Cada tarjeta lleva un número correlativo y un QR que solo sirve en este cuerpo." (dismiss)="$creating.set(false)">
      <app-field label="Cuántas tarjetas" for="triage-card-count" [hint]="'De 1 a ' + max + '. Caben 8 por hoja.'" [error]="$sheetError()">
        <input
          app-input
          mono
          id="triage-card-count"
          type="number"
          inputmode="numeric"
          enterkeyhint="done"
          min="1"
          [max]="max"
          [value]="$count()"
          [invalid]="!!$sheetError()"
          (focus)="$any($event.target).select()"
          (input)="$count.set($any($event.target).value)" />
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$creating.set(false)">Volver</button>
        <button app-button type="button" [loading]="$busy() === 'create'" (click)="create()">Crear</button>
      </ng-container>
    </app-form-sheet>

    <app-triage-card-sheet [cards]="$printCards()" />
  `,
})
export class TriageCardsComponent {
  readonly #api = inject(MassCasualtyApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #injector = inject(Injector);

  protected readonly max = MAX;
  protected readonly $batches = signal<readonly TriageCardBatch[] | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $creating = signal(false);
  protected readonly $count = signal<string>(String(SUGGESTED));
  protected readonly $printCards = signal<readonly TriageCard[]>([]);
  private readonly sheet = viewChild.required(TriageCardSheetComponent);

  constructor() {
    this.#load();
  }

  protected openCreate() {
    this.$count.set(String(SUGGESTED));
    this.$sheetError.set(null);
    this.$creating.set(true);
  }

  protected create() {
    if (this.$busy()) return;
    const count = Number(this.$count());
    if (!Number.isInteger(count) || count < 1 || count > MAX) return this.$sheetError.set(`Escribe un número entre 1 y ${MAX}.`);
    this.$busy.set('create');
    this.$sheetError.set(null);
    this.#api
      .createCardBatch(count)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: async (batch) => {
          this.$creating.set(false);
          this.#load();
          const print = await this.#confirm.ask({
            title: `${plural(batch.count)} creadas`,
            message: `De la ${batch.first} a la ${batch.last}. Puedes imprimirlas ahora o más tarde con «Reimprimir».`,
            confirmText: 'Imprimir',
            cancelText: 'Más tarde',
          });
          if (print) this.#print(batch, batch.cards ?? []);
        },
        error: (error) => this.$sheetError.set(errorText(error)),
      });
  }

  protected reprint(batch: TriageCardBatch) {
    if (this.$busy()) return;
    this.$busy.set(batch.batchId);
    this.#api
      .cardBatch(batch.batchId)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (full) => this.#print(full, full.cards ?? []),
        error: (error) => this.#toast.show(errorText(error), 'error'),
      });
  }

  /** La hoja se dibuja con las tarjetas y recién entonces se imprime. */
  #print(batch: TriageCardBatch, cards: readonly TriageCard[]) {
    if (!cards.length) return this.#toast.show('El lote no trae tarjetas para imprimir.', 'error');
    this.$printCards.set(cards);
    afterNextRender(() => this.sheet().print(`Tarjetas de triage ${batch.first} a ${batch.last}`), { injector: this.#injector });
  }

  #load() {
    this.#api.cardBatches().subscribe({
      next: (batches) => {
        this.$error.set(null);
        this.$batches.set(batches);
      },
      error: (error) => this.$error.set(errorText(error)),
    });
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected readonly plural = plural;
}

function plural(count: number): string {
  return count === 1 ? '1 tarjeta' : `${count} tarjetas`;
}

function errorText(error: unknown): string {
  const { status } = readApiError(error);
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo.';
  if (status === 403) return 'Solo quien administra el cuerpo puede crear e imprimir tarjetas.';
  if (status === 400) return `Escribe un número entre 1 y ${MAX}.`;
  return 'No se pudieron cargar las tarjetas. Vuelve a intentarlo.';
}
