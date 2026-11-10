import { ChangeDetectionStrategy, Component, effect, input, output, signal, untracked } from '@angular/core';
import { isValidRut } from 'src/app/shared/validators/rut.validator';
import { ButtonComponent, FieldComponent, IconComponent, InputComponent } from 'src/ui';
import { FieldPerson } from '../data-access';

interface PersonForm { name: string; rut: string; phone: string; age: string; injury: string; destination: string }

const BLANK: PersonForm = { name: '', rut: '', phone: '', age: '', injury: '', destination: '' };

/**
 * Un campo `PEOPLE` (afectados, lesionados): una tarjeta por persona con nombre, RUT, teléfono y edad; si el campo es
 * sensible (lesionados), también lesión y destino. Se guarda al salir de un dato, solo las personas con nombre y datos
 * válidos (el backend rechaza la lista completa si una no lo es).
 */
@Component({
  selector: 'app-people-field',
  imports: [ButtonComponent, FieldComponent, IconComponent, InputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    <div class="flex flex-col gap-0.5">
      <span class="text-body text-muted-foreground font-medium">{{ $label() }}</span>
      @if ($hint()) {
        <span class="text-caption text-muted-foreground">{{ $hint() }}</span>
      }
    </div>
    @for (person of $forms(); track $index; let i = $index) {
      <fieldset class="border-border rounded-tile flex flex-col gap-3 border p-3">
        <legend class="sr-only">Persona {{ i + 1 }}</legend>
        <div class="flex items-end gap-2">
          <app-field class="grow" label="Nombre" [for]="$key() + '-name-' + i">
            <input app-input [id]="$key() + '-name-' + i" maxlength="120" autocomplete="off" [disabled]="$disabled()" [value]="person.name" (input)="set(i, 'name', $any($event.target).value)" (change)="commit()" />
          </app-field>
          <button app-button variant="text" type="button" [attr.aria-label]="'Quitar a ' + (person.name || 'la persona ' + (i + 1))" [disabled]="$disabled()" (click)="remove(i)">
            <app-icon name="trash-2" [size]="20" />
          </button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="RUT" [for]="$key() + '-rut-' + i" [error]="person.rut && !rutOk(person.rut) ? 'RUT no válido' : null">
            <input app-input mono [id]="$key() + '-rut-' + i" maxlength="12" autocomplete="off" [disabled]="$disabled()" [value]="person.rut" (input)="set(i, 'rut', $any($event.target).value)" (change)="commit()" />
          </app-field>
          <app-field label="Edad" [for]="$key() + '-age-' + i">
            <input app-input mono [id]="$key() + '-age-' + i" inputmode="numeric" maxlength="3" autocomplete="off" [disabled]="$disabled()" [value]="person.age" (input)="set(i, 'age', $any($event.target).value)" (change)="commit()" />
          </app-field>
        </div>
        <app-field label="Teléfono" [for]="$key() + '-phone-' + i">
          <input app-input mono type="tel" [id]="$key() + '-phone-' + i" maxlength="20" autocomplete="off" [disabled]="$disabled()" [value]="person.phone" (input)="set(i, 'phone', $any($event.target).value)" (change)="commit()" />
        </app-field>
        @if ($sensitive()) {
          <app-field label="Lesión" [for]="$key() + '-injury-' + i">
            <input app-input [id]="$key() + '-injury-' + i" maxlength="300" autocomplete="off" [disabled]="$disabled()" [value]="person.injury" (input)="set(i, 'injury', $any($event.target).value)" (change)="commit()" />
          </app-field>
          <app-field label="Destino" [for]="$key() + '-destination-' + i" hint="Por ejemplo: SAMU a Hospital Regional.">
            <input app-input [id]="$key() + '-destination-' + i" maxlength="200" autocomplete="off" [disabled]="$disabled()" [value]="person.destination" (input)="set(i, 'destination', $any($event.target).value)" (change)="commit()" />
          </app-field>
        }
      </fieldset>
    }
    <button app-button variant="tonal" type="button" class="self-start" [disabled]="$disabled()" (click)="add()">
      <app-icon name="plus" [size]="20" />
      Agregar persona
    </button>
    @if ($sensitive()) {
      <span class="text-caption text-muted-foreground flex items-center gap-1.5"><app-icon name="lock" [size]="14" />Dato de salud: anota solo lo necesario.</span>
    }
  `,
})
export class PeopleFieldComponent {
  /** Para los id de los controles. */
  readonly $key = input.required<string>({ alias: 'key' });
  readonly $label = input.required<string>({ alias: 'label' });
  readonly $hint = input<string | null>(null, { alias: 'hint' });
  readonly $sensitive = input(false, { alias: 'sensitive' });
  readonly $people = input<readonly FieldPerson[]>([], { alias: 'people' });
  readonly $disabled = input(false, { alias: 'disabled' });
  readonly $changed = output<FieldPerson[] | null>({ alias: 'changed' });

  protected readonly $forms = signal<PersonForm[]>([]);
  protected readonly rutOk = isValidRut;

  constructor() {
    // Lo guardado manda, pero sin borrar una persona recién agregada que todavía no tiene nombre.
    effect(() => {
      const saved = this.$people().map(toForm);
      const drafts = untracked(this.$forms).filter((form) => !form.name.trim());
      this.$forms.set([...saved, ...drafts]);
    });
  }

  protected set(index: number, key: keyof PersonForm, value: string) {
    this.$forms.update((forms) => forms.map((form, i) => (i === index ? { ...form, [key]: value } : form)));
  }

  protected add() {
    this.$forms.update((forms) => [...forms, { ...BLANK }]);
  }

  protected remove(index: number) {
    this.$forms.update((forms) => forms.filter((_, i) => i !== index));
    this.commit();
  }

  protected commit() {
    const people = this.$forms().filter(valid).map(toPerson);
    if (JSON.stringify(people) === JSON.stringify(this.$people())) return;
    this.$changed.emit(people.length ? people : null);
  }
}

function valid(form: PersonForm): boolean {
  const age = form.age.trim();
  return !!form.name.trim() && (!form.rut.trim() || isValidRut(form.rut)) && (!age || /^\d{1,3}$/.test(age)) && (!form.phone.trim() || /^\+?[\d\s-]{6,20}$/.test(form.phone.trim()));
}

function toForm(person: FieldPerson): PersonForm {
  return {
    name: person.name,
    rut: person.rut ?? '',
    phone: person.phone ?? '',
    age: person.age === undefined || person.age === null ? '' : String(person.age),
    injury: person.injury ?? '',
    destination: person.destination ?? '',
  };
}

function toPerson(form: PersonForm): FieldPerson {
  const text = (value: string) => value.trim() || undefined;
  const person: FieldPerson = { name: form.name.trim() };
  if (text(form.rut)) person.rut = form.rut.trim();
  if (text(form.phone)) person.phone = form.phone.trim();
  if (text(form.age)) person.age = Number(form.age);
  if (text(form.injury)) person.injury = form.injury.trim();
  if (text(form.destination)) person.destination = form.destination.trim();
  return person;
}
