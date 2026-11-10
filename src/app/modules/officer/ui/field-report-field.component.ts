import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { isValidRut } from 'src/app/shared/validators/rut.validator';
import { ChoiceChipComponent, FieldComponent, IconComponent, InputComponent, SelectComponent } from 'src/ui';
import { FieldPerson, FieldReportField, FieldValue } from '../data-access';
import { PeopleFieldComponent } from './people-field.component';

const PHONE = /^\+?[\d\s-]{6,20}$/;

/**
 * Un campo de la toma de datos según su tipo (contrato 11): texto, número, lista, varias opciones, RUT, teléfono, fecha
 * y hora, sí o no, y personas. Se guarda solo al salir del campo (o al elegir), y solo si es válido; vacío lo borra.
 */
@Component({
  selector: 'app-field-report-field',
  imports: [ChoiceChipComponent, FieldComponent, IconComponent, InputComponent, PeopleFieldComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1.5' },
  template: `
    @let field = $field();
    @let id = 'field-' + field.key;
    @switch (field.type) {
      @case ('SELECT') {
        <app-field [label]="$label()" [for]="id" [hint]="field.hint">
          <select app-select [id]="id" [disabled]="$disabled()" (change)="emit($any($event.target).value || null)">
            <option value="" [selected]="!$value()">Elegir…</option>
            @for (option of field.options; track option.value) {
              <option [value]="option.value" [selected]="option.value === $value()">{{ option.label }}</option>
            }
          </select>
        </app-field>
      }
      @case ('MULTISELECT') {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body text-muted-foreground pb-2 font-medium">{{ $label() }}</legend>
          <div class="flex flex-wrap gap-2">
            @for (option of field.options; track option.value) {
              <button app-choice-chip type="button" [selected]="$selected().includes(option.value)" [disabled]="$disabled()" (click)="toggle(option.value)">{{ option.label }}</button>
            }
          </div>
        </fieldset>
      }
      @case ('BOOLEAN') {
        <fieldset class="flex flex-col gap-2">
          <legend class="text-body text-muted-foreground pb-2 font-medium">{{ $label() }}</legend>
          <div class="flex gap-2">
            <button app-choice-chip type="button" [selected]="$value() === true" [disabled]="$disabled()" (click)="emit($value() === true ? null : true)">Sí</button>
            <button app-choice-chip type="button" [selected]="$value() === false" [disabled]="$disabled()" (click)="emit($value() === false ? null : false)">No</button>
          </div>
        </fieldset>
      }
      @case ('PEOPLE') {
        <app-people-field [key]="id" [label]="$label()" [hint]="field.hint" [sensitive]="field.sensitive" [people]="$people()" [disabled]="$disabled()" (changed)="emit($event)" />
      }
      @case ('LONG_TEXT') {
        <app-field [label]="$label()" [for]="id" [hint]="field.hint">
          <textarea app-input [id]="id" rows="4" maxlength="4000" [disabled]="$disabled()" [value]="$draft()" (input)="$draft.set($any($event.target).value)" (change)="commit()"></textarea>
        </app-field>
      }
      @default {
        <app-field [label]="$label()" [for]="id" [hint]="field.hint" [error]="$error()">
          <input
            app-input
            [id]="id"
            [mono]="field.type === 'RUT' || field.type === 'NUMBER' || field.type === 'PHONE'"
            [type]="field.type === 'DATE_TIME' ? 'datetime-local' : field.type === 'PHONE' ? 'tel' : 'text'"
            [attr.inputmode]="field.type === 'NUMBER' ? 'decimal' : null"
            [attr.maxlength]="field.type === 'TEXT' ? 300 : 30"
            autocomplete="off"
            [disabled]="$disabled()"
            [invalid]="!!$error()"
            [value]="$draft()"
            (input)="$draft.set($any($event.target).value); $error.set(null)"
            (change)="commit()" />
        </app-field>
      }
    }
    @if (field.sensitive && field.type !== 'PEOPLE') {
      <span class="text-caption text-muted-foreground flex items-center gap-1.5"><app-icon name="lock" [size]="14" />Dato sensible: anota solo lo necesario.</span>
    }
  `,
})
export class FieldReportFieldComponent {
  readonly $field = input.required<FieldReportField>({ alias: 'field' });
  readonly $value = input<FieldValue>(null, { alias: 'value' });
  readonly $disabled = input(false, { alias: 'disabled' });
  readonly $changed = output<FieldValue>({ alias: 'changed' });

  protected readonly $label = computed(() => `${this.$field().label}${this.$field().required ? ' *' : ''}`);
  protected readonly $selected = computed(() => (Array.isArray(this.$value()) ? (this.$value() as string[]) : []));
  protected readonly $people = computed(() => (Array.isArray(this.$value()) ? (this.$value() as FieldPerson[]) : []));
  /** Lo escrito; vuelve al valor guardado cuando llega uno nuevo. */
  protected readonly $draft = signal('');
  protected readonly $error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const value = this.$value();
      const type = this.$field().type;
      this.$draft.set(value === null || value === undefined ? '' : type === 'DATE_TIME' ? toLocalInput(String(value)) : String(value));
    });
  }

  protected toggle(option: string) {
    const selected = this.$selected();
    const next = selected.includes(option) ? selected.filter((value) => value !== option) : [...selected, option];
    this.emit(next.length ? next : null);
  }

  protected commit() {
    const text = this.$draft().trim();
    const type = this.$field().type;
    if (!text) return this.emit(null);
    switch (type) {
      case 'NUMBER': {
        const number = Number(text.replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(number) || number < 0) return this.$error.set('Escribe un número, sin signos.');
        return this.emit(number);
      }
      case 'RUT':
        return isValidRut(text) ? this.emit(text) : this.$error.set('El RUT no es válido. Revisa el dígito verificador.');
      case 'PHONE':
        return PHONE.test(text) ? this.emit(text) : this.$error.set('Escribe el teléfono con su código, por ejemplo +56 9 1234 5678.');
      case 'DATE_TIME':
        return Number.isNaN(Date.parse(text)) ? this.$error.set('Fecha u hora no válida.') : this.emit(new Date(text).toISOString());
      default:
        return this.emit(text);
    }
  }

  protected emit(value: FieldValue) {
    if (JSON.stringify(value) === JSON.stringify(this.$value() ?? null)) return;
    this.$changed.emit(value);
  }
}

/** ISO → «2026-11-09T14:38» en la hora del equipo (lo que pide `datetime-local`). */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
