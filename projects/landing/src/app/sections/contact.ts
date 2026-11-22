import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { UI } from '../ui/classes';

const EMAIL = 'contacto@gerab.cl';
type Field = 'nombre' | 'cargo' | 'cuerpo' | 'correo' | 'mensaje';

/** Contacto para ser cuerpo piloto: el formulario arma el correo y lo abre en la aplicación de correo (no hay backend). */
@Component({
  selector: 'lnd-contact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="contacto" [class]="ui.section + ' pt-0 sm:pt-0 lg:pt-0'" aria-labelledby="contact-title">
      <div [class]="ui.wrap + ' grid items-start gap-8 lg:grid-cols-2 lg:gap-22'">
        <div class="min-w-0">
          <span [class]="ui.eyebrow" data-reveal>Cuerpo piloto</span>
          <h2 id="contact-title" [class]="ui.h2 + ' mt-4.5'" data-split>¿Tu cuerpo quiere probar GERAB?</h2>
          <p [class]="ui.lead + ' mt-4.5'" data-reveal style="--d: 0.1s">
            Cuéntanos de tu cuerpo y coordinamos una demostración con la comandancia y la central.
          </p>
          <div class="mt-8 grid gap-3" data-reveal style="--d: 0.2s">
            <a
              class="bg-card border-border hover:border-night px-4.5 flex items-center gap-3.5 rounded-xl border py-4 no-underline transition duration-300 hover:translate-x-1"
              [href]="'mailto:' + email">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
                <path d="m3 7 9 6 9-6" />
              </svg>
              <span
                ><small class="text-micro text-muted-foreground block font-mono uppercase tracking-wider">Correo</small
                >{{ email }}</span
              >
            </a>
          </div>
        </div>
        <form
          #form
          class="bg-card border-border p-5.5 sm:p-8.5 grid min-w-0 grid-cols-1 gap-3.5 rounded-2xl border sm:grid-cols-2"
          novalidate
          data-reveal="right"
          (submit)="send($event, form)">
          @for (field of fields; track field.name) {
          <div class="grid gap-1.5 text-sm font-bold" [class]="field.full ? 'sm:col-span-2' : ''">
            <label [for]="'contact-' + field.name">{{ field.label }}</label>
            @if (field.name === 'mensaje') {
            <textarea
              [id]="'contact-' + field.name"
              [name]="field.name"
              [placeholder]="field.placeholder ?? ''"
              [class]="input + ' min-h-30 resize-y'"></textarea>
            } @else {
            <input
              [id]="'contact-' + field.name"
              [name]="field.name"
              [type]="field.type ?? 'text'"
              [attr.autocomplete]="field.autocomplete ?? null"
              [placeholder]="field.placeholder ?? ''"
              [attr.aria-invalid]="!!errors()[field.name]"
              [class]="input" />
            }
            <span class="text-primary min-h-4 text-caption font-normal">{{ errors()[field.name] }}</span>
          </div>
          }
          <button type="submit" [class]="ui.btn + ' sm:col-span-2'">
            Enviar
            <svg
              [class]="ui.btnArrow"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
          <p class="text-muted-foreground text-sm sm:col-span-2" aria-live="polite">{{ status() }}</p>
        </form>
      </div>
    </section>
  `,
})
export class Contact {
  protected readonly ui = UI;
  protected readonly email = EMAIL;
  protected readonly input =
    'border-border bg-paper text-night focus:border-night focus:bg-card aria-invalid:border-primary min-h-12.5 w-full rounded-lg border-2 px-3.5 py-3 text-base font-normal transition-colors outline-none';
  protected readonly fields: readonly {
    name: Field;
    label: string;
    full?: boolean;
    type?: string;
    autocomplete?: string;
    placeholder?: string;
  }[] = [
    { name: 'nombre', label: 'Nombre', autocomplete: 'name' },
    { name: 'cargo', label: 'Cargo', placeholder: 'Comandante, capitán, director…' },
    { name: 'cuerpo', label: 'Cuerpo de bomberos', full: true },
    { name: 'correo', label: 'Correo', full: true, type: 'email', autocomplete: 'email' },
    {
      name: 'mensaje',
      label: 'Mensaje',
      full: true,
      placeholder: 'Cuántas compañías tienen, si cuentan con central propia…',
    },
  ];
  protected readonly errors = signal<Partial<Record<Field, string>>>({});
  protected readonly status = signal('Se abrirá tu correo con el mensaje listo para enviar.');

  protected send(event: Event, form: HTMLFormElement) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form)) as Record<Field, string>;
    const value = (field: Field) => (data[field] ?? '').trim();
    const errors: Partial<Record<Field, string>> = {};
    for (const field of ['nombre', 'cuerpo', 'correo'] as const)
      if (!value(field)) errors[field] = 'Completa este campo.';
    if (value('correo') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value('correo'))) errors.correo = 'Revisa el correo.';
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.status.set('Faltan datos. Revisa los campos marcados.');
      (form.querySelector('[name="' + Object.keys(errors)[0] + '"]') as HTMLElement | null)?.focus();
      return;
    }
    const body = `Nombre: ${value('nombre')}\nCargo: ${value('cargo') || '-'}\nCuerpo: ${value(
      'cuerpo',
    )}\nCorreo: ${value('correo')}\n\n${value('mensaje')}`;
    location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(
      'Cuerpo piloto: ' + value('cuerpo'),
    )}&body=${encodeURIComponent(body)}`;
    this.status.set('Listo. Revisa tu aplicación de correo para enviar el mensaje.');
  }
}
