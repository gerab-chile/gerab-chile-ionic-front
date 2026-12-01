import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { NoteSheetComponent, NoteSheetRequest } from 'src/app/shared/service-record';
import { ButtonComponent, ChipComponent, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { Agreement, agreementTag, minutesErrorText, ownerText } from './minutes';
import { MinutesApi } from './minutes.api';

/**
 * «Mis acuerdos» en el inicio (contrato 46): los pendientes donde soy responsable, directo o por mi cargo, el más urgente
 * primero, con «Vence en 3 días» o «Vencido» y «Marcar cumplido» con una nota opcional. Sin acuerdos no se muestra.
 */
@Component({
  selector: 'app-my-agreements',
  imports: [ButtonComponent, ChipComponent, IconComponent, NoteSheetComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if ($items().length) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4 @2xl:col-span-2" aria-labelledby="my-agreements-title">
        <div class="flex items-center gap-2">
          <app-icon name="list-checks" [size]="20" class="text-muted-foreground" />
          <app-section-label id="my-agreements-title" class="grow">Mis acuerdos · {{ $items().length }}</app-section-label>
        </div>
        @for (agreement of $items(); track agreement.id) {
          <div class="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2">
            <div class="flex min-w-0 grow basis-52 flex-col">
              <span class="text-body">{{ agreement.text }}</span>
              <span class="text-caption text-muted-foreground"><span class="font-mono">{{ agreement.code }}</span> · {{ agreement.book.label }} · {{ owner(agreement) }} · {{ agreement.dueText }}</span>
            </div>
            <app-chip [variant]="tag(agreement).tone"><app-icon [name]="tag(agreement).icon" [size]="14" />{{ tag(agreement).label }}</app-chip>
            <button app-button type="button" variant="tonal" (click)="$asking.set(agreement)">Marcar cumplido</button>
          </div>
        }
      </section>
    }
    <app-note-sheet [request]="$request()" [busy]="$busy()" (send)="done($event)" (dismiss)="$asking.set(null)" />
  `,
})
export class MyAgreementsComponent {
  readonly #api = inject(MinutesApi);
  readonly #toast = inject(ToastService);

  readonly #items = signal<readonly Agreement[]>([]);
  protected readonly $items = computed(() => [...this.#items()].sort((a, b) => a.dueOn.localeCompare(b.dueOn)));
  protected readonly $asking = signal<Agreement | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $request = computed<NoteSheetRequest | null>(() => {
    const agreement = this.$asking();
    return agreement ? { title: 'Marcar cumplido', description: `Acuerdo ${agreement.code}: ${agreement.text}`, label: 'Nota (opcional)', hint: 'Por ejemplo: se compraron el 12 de diciembre.', confirm: 'Marcar cumplido' } : null;
  });

  constructor() {
    this.reload();
  }

  /** Al abrir y al deslizar hacia abajo (el celular no tiene sala propia). */
  reload() {
    this.#api.myAgreements().subscribe({ next: (mine) => this.#items.set(mine.items), error: () => this.#items.set([]) });
  }

  protected done(note: string | null) {
    const agreement = this.$asking();
    if (!agreement || this.$busy()) return;
    this.$busy.set(true);
    this.#api
      .setStatus(agreement.id, 'DONE', note, agreement.version)
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show(`Listo: el acuerdo ${agreement.code} quedó cumplido.`, 'success');
          this.$asking.set(null);
          this.reload();
        },
        error: (error) => {
          const { code, status, details } = readApiError(error);
          this.#toast.show(minutesErrorText(code, status, details), 'error');
        },
      });
  }

  protected owner = (agreement: Agreement) => ownerText(agreement.owner);
  protected tag = agreementTag;
}
