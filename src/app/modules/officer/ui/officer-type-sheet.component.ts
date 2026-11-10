import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { NewCallApi } from 'src/app/modules/dispatch/data-access/new-call.api';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SKELETONS } from 'src/ui';
import { TypeOption } from '../data-access';

/** La clave elegida; fuera de la preliminar va con `force` y la nota que lo explica (contrato 11). */
export type TypeChoice = Readonly<{ incidentTypeId: string; force?: boolean; note?: string }>;

/**
 * Confirmar la clave (contrato 11): la preliminar y sus subclaves (10-0 → 10-0-1 → 10-0-1-2), con sangría por nivel.
 * Si lo que encontraron es otra cosa, «La clave no está en la lista» busca entre todas las del cuerpo y pide una nota
 * (el backend la acepta con `force`; queda en la bitácora). La elegida cambia los campos de la toma de datos.
 */
@Component({
  selector: 'app-officer-type-sheet',
  imports: [...SKELETONS, ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open()" title="Confirmar la clave" [description]="$outside() ? 'Otra clave: busca la que corresponde y explica por qué cambia.' : 'Elige la que corresponde a lo que encontraron en el lugar.'" (dismiss)="$dismiss.emit()">
      @if (!$outside()) {
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Clave">
          @for (option of $rows(); track option.id) {
            <div class="flex" [style.padding-left.rem]="option.indent * 1.25">
              <button
                app-button
                type="button"
                role="radio"
                class="h-auto! min-w-0 flex-1 justify-start! py-2.5! text-left whitespace-normal!"
                [variant]="option.id === $picked() ? 'primary' : 'tonal'"
                [attr.aria-checked]="option.id === $picked()"
                (click)="$picked.set(option.id)">
                <span class="shrink-0 font-mono font-bold">{{ option.code }}</span>
                <span class="font-normal">{{ option.name }}</span>
              </button>
            </div>
          }
        </div>
        <button app-button variant="text" type="button" class="self-start" (click)="showOutside()">La clave no está en la lista</button>
      } @else {
        <app-field label="Buscar la clave" for="type-search" hint="Por código o nombre, por ejemplo «10-4» o «vehicular».">
          <input app-input id="type-search" autocomplete="off" [value]="$query()" (input)="$query.set($any($event.target).value)" />
        </app-field>
        @if (allTypes.value(); as types) {
          <div class="flex flex-col gap-2" role="radiogroup" aria-label="Todas las claves">
            @for (option of $matches(); track option.id) {
              <button
                app-button
                type="button"
                role="radio"
                class="h-auto! justify-start! py-2.5! text-left whitespace-normal!"
                [variant]="option.id === $picked() ? 'primary' : 'tonal'"
                [attr.aria-checked]="option.id === $picked()"
                (click)="$picked.set(option.id)">
                <span class="shrink-0 font-mono font-bold">{{ option.code }}</span>
                <span class="font-normal">{{ option.name }}</span>
              </button>
            } @empty {
              <p class="text-body text-muted-foreground">{{ types.length ? 'Ninguna clave con «' + $query() + '».' : 'No se pudieron cargar las claves.' }}</p>
            }
          </div>
        } @else {
          <app-list-skeleton [rows]="5" label="Cargando las claves…" />
        }
        <app-field label="Por qué cambia la clave" for="type-note" hint="Queda en la bitácora y la ve la central.">
          <textarea app-input id="type-note" rows="2" maxlength="500" [value]="$note()" (input)="$note.set($any($event.target).value)"></textarea>
        </app-field>
        <button app-button variant="text" type="button" class="self-start" (click)="hideOutside()">Volver a la clave preliminar</button>
      }
      @if ($error()) {
        <app-notice variant="critical">{{ $error() }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" [disabled]="!$canConfirm()" (click)="confirm()">Confirmar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class OfficerTypeSheetComponent {
  readonly #calls = inject(NewCallApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $options = input.required<readonly TypeOption[]>({ alias: 'options' });
  /** La clave confirmada hoy (si hay). */
  readonly $currentId = input<string | null>(null, { alias: 'currentId' });
  readonly $saving = input(false, { alias: 'saving' });
  readonly $error = input<string | null>(null, { alias: 'error' });
  /** El backend respondió INCIDENT_TYPE_NOT_DESCENDANT: se abre «otra clave» con la nota. */
  readonly $needsNote = input(false, { alias: 'needsNote' });
  readonly $confirmed = output<TypeChoice>({ alias: 'confirmed' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });

  protected readonly $picked = signal<string | null>(null);
  protected readonly $outside = signal(false);
  protected readonly $query = signal('');
  protected readonly $note = signal('');

  /** Todas las claves del cuerpo, solo al abrir «otra clave» (`tenant-settings:see`). */
  protected readonly allTypes = rxResource({
    params: () => (this.$outside() ? true : undefined),
    stream: () => this.#calls.incidentTypes().pipe(catchError(() => of([]))),
  });
  protected readonly $matches = computed(() => {
    const types = this.allTypes.value() ?? [];
    const query = normalize(this.$query());
    const found = query ? types.filter((type) => normalize(`${type.code} ${type.name}`).includes(query)) : types;
    return found.slice(0, 30);
  });
  protected readonly $canConfirm = computed(() => {
    const picked = this.$picked();
    if (!picked || picked === this.$currentId()) return false;
    return !this.$outside() || this.$note().trim().length >= 3;
  });

  /** En orden de árbol: cada subclave bajo su clave. */
  protected readonly $rows = computed(() => {
    const options = this.$options();
    const top = Math.min(...options.map((option) => option.depth));
    const rows: (TypeOption & { indent: number })[] = [];
    const visit = (parentId: string | null) => {
      const children = options.filter((candidate) => candidate.parentId === parentId || (parentId === null && !options.some((other) => other.id === candidate.parentId)));
      children.sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }));
      for (const option of children) {
        if (rows.some((row) => row.id === option.id)) continue;
        rows.push({ ...option, indent: option.depth - top });
        visit(option.id);
      }
    };
    visit(null);
    return rows;
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      this.$picked.set(this.$currentId());
      this.$outside.set(false);
      this.$query.set('');
      this.$note.set('');
    });
    effect(() => {
      if (this.$needsNote()) this.$outside.set(true);
    });
  }

  protected showOutside() {
    this.$picked.set(null);
    this.$outside.set(true);
  }

  protected hideOutside() {
    this.$picked.set(this.$currentId());
    this.$outside.set(false);
  }

  protected confirm() {
    const incidentTypeId = this.$picked();
    if (!incidentTypeId) return;
    const inPreliminary = this.$options().some((option) => option.id === incidentTypeId);
    const note = this.$note().trim();
    this.$confirmed.emit(this.$outside() && !inPreliminary ? { incidentTypeId, force: true, note } : { incidentTypeId, ...(note ? { note } : {}) });
  }
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
