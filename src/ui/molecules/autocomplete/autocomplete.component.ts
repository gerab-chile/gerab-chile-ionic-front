import { booleanAttribute, ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { IconComponent, InputComponent } from '../../atoms';
import { ClickOutsideDirective } from '../../utils';

export type AutocompleteOption = Readonly<{ id: string; label: string; tag?: string | null }>;

/**
 * Campo de texto con lista de sugerencias (patrón combobox): flechas para recorrer, Enter para elegir, Escape para cerrar.
 * El foco se queda en el campo (aria-activedescendant). La página busca y entrega `options`; aquí solo se muestra y se elige.
 * <app-autocomplete inputId="station-address" [value]="…" [options]="…" (valueChange)="…" (picked)="…" />
 */
@Component({
  selector: 'app-autocomplete',
  imports: [IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block' },
  hostDirectives: [ClickOutsideDirective],
  template: `
    <input
      app-input
      [id]="$inputId()"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      [attr.aria-controls]="$inputId() + '-options'"
      [attr.aria-expanded]="$open()"
      [attr.aria-activedescendant]="$open() && $active() >= 0 ? $inputId() + '-option-' + $active() : null"
      [attr.aria-describedby]="$describedBy()"
      [attr.placeholder]="$placeholder()"
      [invalid]="$invalid()"
      [value]="$value()"
      (input)="onType($any($event.target).value)"
      (keydown)="onKey($event)" />

    @if ($open() && ($options().length || $searching() || $message())) {
      <ul
        [id]="$inputId() + '-options'"
        role="listbox"
        [attr.aria-label]="$listLabel()"
        class="bg-card border-border rounded-field absolute inset-x-0 top-full z-20 mt-1 flex flex-col overflow-hidden border shadow-xl">
        <!-- El foco se queda en el campo (aria-activedescendant): el teclado lo maneja onKey. -->
        @for (option of $options(); track option.id; let i = $index) {
          <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
          <li
            [id]="$inputId() + '-option-' + i"
            role="option"
            [attr.aria-selected]="i === $active()"
            class="min-h-touch flex cursor-pointer items-center gap-3 px-4 py-2"
            [class.bg-muted]="i === $active()"
            (mousedown)="$event.preventDefault()"
            (click)="pick(option)">
            <app-icon name="map-pin" [size]="18" class="text-muted-foreground" />
            <span class="text-body-lg grow">{{ option.label }}</span>
            @if (option.tag) {
              <span class="text-caption text-info">{{ option.tag }}</span>
            }
          </li>
        }
        @if ($searching() && !$options().length) {
          <li class="text-body text-muted-foreground px-4 py-3" role="status">Buscando…</li>
        } @else if ($message()) {
          <li class="text-body text-muted-foreground px-4 py-3" role="status">{{ $message() }}</li>
        }
      </ul>
    }
  `,
})
export class AutocompleteComponent {
  readonly $inputId = input.required<string>({ alias: 'inputId' });
  readonly $value = input<string>('', { alias: 'value' });
  readonly $options = input<readonly AutocompleteOption[]>([], { alias: 'options' });
  readonly $searching = input(false, { alias: 'searching', transform: booleanAttribute });
  /** Aviso bajo la lista: sin resultados, servicio caído o sin permiso para buscar. */
  readonly $message = input<string | null>(null, { alias: 'message' });
  readonly $placeholder = input<string | null>(null, { alias: 'placeholder' });
  readonly $invalid = input(false, { alias: 'invalid', transform: booleanAttribute });
  readonly $describedBy = input<string | null>(null, { alias: 'describedBy' });
  readonly $listLabel = input<string>('Sugerencias', { alias: 'listLabel' });

  readonly $valueChange = output<string>({ alias: 'valueChange' });
  readonly $picked = output<AutocompleteOption>({ alias: 'picked' });

  protected readonly $open = signal(false);
  protected readonly $active = signal(-1);

  constructor() {
    const outside = inject(ClickOutsideDirective).appClickOutside.subscribe(() => this.close());
    inject(DestroyRef).onDestroy(() => outside.unsubscribe());
  }

  protected onType(text: string) {
    this.$valueChange.emit(text);
    this.$open.set(text.trim().length > 0);
    this.$active.set(-1);
  }

  protected onKey(event: KeyboardEvent) {
    const count = this.$options().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      this.$open.set(true);
      this.$active.update((i) => (i + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      this.$open.set(true);
      this.$active.update((i) => (i <= 0 ? count - 1 : i - 1));
    } else if (event.key === 'Enter' && this.$open() && this.$active() >= 0) {
      event.preventDefault();
      this.pick(this.$options()[this.$active()]);
    } else if (event.key === 'Escape' && this.$open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }

  protected pick(option: AutocompleteOption) {
    this.$picked.emit(option);
    this.close();
  }

  protected close() {
    this.$open.set(false);
    this.$active.set(-1);
  }
}
