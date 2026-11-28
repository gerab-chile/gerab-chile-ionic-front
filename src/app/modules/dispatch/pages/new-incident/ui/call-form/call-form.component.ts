import { ChangeDetectionStrategy, Component, ElementRef, input, model, output, signal, viewChild } from '@angular/core';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, IconComponent, InputComponent } from 'src/ui';
import { ClickOutsideDirective } from 'src/ui/utils';
import { AddressCandidate, FACT_LABELS, INCIDENT_FACTS, IncidentFact } from '../../../../data-access';

/**
 * Formulario de recepción del llamado (tarjeta izquierda de escritorio-02): llamante, dirección con autocompletado,
 * hechos clave de un toque y lo que dice el llamante. La dirección es lo único obligatorio para despachar.
 * Autocompletado con el patrón combobox: flechas, Enter para elegir, Escape para cerrar.
 */
@Component({
  selector: 'app-call-form',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, IconComponent, InputComponent, ClickOutsideDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'bg-card border-border rounded-card flex flex-col gap-4 border p-4.5' },
  template: `
    <div class="grid gap-3.5 @2xl:grid-cols-2">
      <app-field label="Teléfono del llamante" for="call-phone">
        <input app-input mono id="call-phone" type="tel" inputmode="tel" autocomplete="off" placeholder="+56 9 1234 5678" [value]="$phone()" (input)="$phone.set(value($event))" />
      </app-field>
      <app-field label="Nombre (opcional)" for="call-name">
        <input app-input id="call-name" autocomplete="off" [value]="$name()" (input)="$name.set(value($event))" />
      </app-field>
    </div>

    <div class="flex flex-col gap-1.5" (appClickOutside)="close()">
      <label class="text-body text-muted-foreground" for="call-address">
        Dirección <span class="text-accent" aria-hidden="true">*</span> · lo único obligatorio para despachar
      </label>
      <div class="relative">
        <div
          class="rounded-field bg-background flex min-h-14 items-center gap-2.5 border-2 pr-2 pl-3.5"
          [class]="$addressError() ? 'border-destructive' : 'border-foreground'">
          <app-icon name="map-pin" [size]="22" />
          <input
            #addressInput
            id="call-address"
            class="text-body-lg min-w-0 grow border-0 bg-transparent px-0 py-3 font-bold outline-none placeholder:text-inactive placeholder:font-normal focus:ring-0"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            aria-controls="call-address-options"
            [attr.aria-expanded]="$open()"
            [attr.aria-activedescendant]="$open() && $active() >= 0 ? 'call-address-option-' + $active() : null"
            [attr.aria-invalid]="$addressError() ? true : null"
            [attr.aria-describedby]="$addressError() ? 'call-address-error' : 'call-address-hint'"
            placeholder="Calle y número, comuna"
            [value]="$query()"
            (input)="onType(value($event))"
            (focus)="$query() && $open.set(true)"
            (keydown)="onKey($event)" />
          <button app-button variant="tonal" type="button" disabled title="Próximamente" class="text-body shrink-0">
            <app-icon name="phone" [size]="16" />
            Pedir ubicación por SMS
            <span class="sr-only">, próximamente</span>
          </button>
        </div>

        @if ($open() && ($options().length || $searching() || $searchError() || $noResults())) {
          <ul
            id="call-address-options"
            role="listbox"
            aria-label="Direcciones"
            class="bg-card border-border rounded-field absolute inset-x-0 top-full z-20 mt-1 flex flex-col overflow-hidden border shadow-xl">
            <!-- El foco se queda en el campo (aria-activedescendant): el teclado lo maneja onKey. -->
            @for (option of $options(); track option.id; let i = $index) {
              <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
              <li
                [id]="'call-address-option-' + i"
                role="option"
                [attr.aria-selected]="i === $active()"
                class="min-h-touch flex cursor-pointer items-center gap-3 px-4 py-2"
                [class.bg-muted]="i === $active()"
                (mousedown)="$event.preventDefault()"
                (click)="pick(option)">
                <app-icon name="map-pin" [size]="18" class="text-muted-foreground" />
                <span class="text-body-lg grow">{{ option.label }}</span>
                @if (option.corrected) {
                  <span class="text-caption text-info">Corregida por la central</span>
                } @else if (option.source === 'TENANT') {
                  <span class="text-caption text-info">Usada antes</span>
                }
              </li>
            }
            @if ($searching() && !$options().length) {
              <li class="text-body text-muted-foreground px-4 py-3" role="status">Buscando…</li>
            } @else if ($searchError()) {
              <li class="text-body text-muted-foreground px-4 py-3" role="status">{{ $searchError() }}</li>
            } @else if ($noResults()) {
              <li class="text-body text-muted-foreground px-4 py-3" role="status">No encontramos esa dirección. Escríbela completa y sigue: se guarda tal cual.</li>
            }
          </ul>
        }
      </div>
      @if ($addressError()) {
        <span id="call-address-error" class="text-caption text-destructive" role="alert">{{ $addressError() }}</span>
      } @else {
        <span id="call-address-hint" class="text-caption text-muted-foreground">{{ $addressHint() }}</span>
      }
      <!-- Contrato 41: «Marcar en el mapa», lo pone la página. -->
      <ng-content select="[addressActions]" />
    </div>

    <app-field label="Referencia (opcional)" for="call-reference">
      <input app-input id="call-reference" autocomplete="off" placeholder="Casa interior, block, color del portón…" [value]="$reference()" (input)="$reference.set(value($event))" />
    </app-field>

    <fieldset class="flex flex-col gap-2">
      <legend class="text-body text-muted-foreground mb-2">Hechos clave · un toque</legend>
      <div class="flex flex-wrap gap-2">
        @for (fact of facts; track fact) {
          <button app-choice-chip [selected]="$facts().includes(fact)" (click)="toggle(fact)">{{ factLabels[fact] }}</button>
        }
      </div>
    </fieldset>

    <app-field label="Lo que dice el llamante" for="call-statement">
      <textarea app-input id="call-statement" rows="2" class="py-3" [value]="$statement()" (input)="$statement.set(value($event))"></textarea>
    </app-field>
  `,
})
export class CallFormComponent {
  readonly $phone = model<string>('', { alias: 'phone' });
  readonly $name = model<string>('', { alias: 'name' });
  readonly $reference = model<string>('', { alias: 'reference' });
  readonly $statement = model<string>('', { alias: 'statement' });
  readonly $facts = model<readonly IncidentFact[]>([], { alias: 'facts' });
  /** Texto de la dirección (lo que se ve en el campo). */
  readonly $query = input<string>('', { alias: 'query' });
  readonly $options = input<readonly AddressCandidate[]>([], { alias: 'options' });
  readonly $searching = input<boolean>(false, { alias: 'searching' });
  /** Aviso bajo los resultados: el proveedor de mapas no responde o la búsqueda falló (se sigue a mano). */
  readonly $searchError = input<string | null>(null, { alias: 'searchError' });
  /** «Referencia: … · cuartel más cercano: 2ª Cía (1,9 km)». */
  readonly $addressHint = input<string>('', { alias: 'addressHint' });
  /** La búsqueda terminó sin resultados (se dice, para que no parezca que sigue cargando). */
  readonly $noResults = input<boolean>(false, { alias: 'noResults' });
  readonly $addressError = input<string | null>(null, { alias: 'addressError' });

  readonly $queryChange = output<string>({ alias: 'queryChange' });
  readonly $addressPicked = output<AddressCandidate>({ alias: 'addressPicked' });

  protected readonly facts = INCIDENT_FACTS;
  protected readonly factLabels = FACT_LABELS;
  protected readonly $open = signal(false);
  protected readonly $active = signal(-1);
  private readonly addressInput = viewChild.required<ElementRef<HTMLInputElement>>('addressInput');

  /** Lleva el foco a la dirección (al empezar un llamado nuevo). */
  focusAddress() {
    this.addressInput().nativeElement.focus();
  }

  protected onType(text: string) {
    this.$queryChange.emit(text);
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
      this.close();
    }
  }

  protected pick(option: AddressCandidate) {
    this.$addressPicked.emit(option);
    this.close();
  }

  protected close() {
    this.$open.set(false);
    this.$active.set(-1);
  }

  protected toggle(fact: IncidentFact) {
    this.$facts.update((facts) => (facts.includes(fact) ? facts.filter((f) => f !== fact) : [...facts, fact]));
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
