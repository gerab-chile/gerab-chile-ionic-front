import { booleanAttribute, ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { CheckboxComponent, FieldComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent } from 'src/ui';
import { MissingPersonDraft } from './missing-person-draft';
import { MISSING_PERSON_PROFILE_LABELS, MISSING_PERSON_PROFILES, MISSING_PERSON_SEX_LABELS, MISSING_PERSON_SEXES } from './missing-persons';

/**
 * Formulario de la ficha de la persona buscada (contrato 23). `compact` deja lo mínimo para dar la alarma (nueva
 * emergencia): el resto se completa después en el detalle. `sensitive` muestra los datos médicos y de contacto, solo
 * para quien tiene `searches:see-sensitive`. `prefix` separa los id cuando hay más de un formulario en la pantalla.
 */
@Component({
  selector: 'app-missing-person-form',
  imports: [CheckboxComponent, FieldComponent, IconComponent, InputComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    @let draft = $draft();
    @let id = $prefix();
    <div class="grid gap-4 md:grid-cols-3">
      <app-field class="md:col-span-2" label="Nombre completo" [for]="id + '-name'" hint="Si no se sabe, describe a la persona más abajo.">
        <input app-input [id]="id + '-name'" maxlength="160" autocomplete="off" [value]="draft.fullName" (input)="set('fullName', $event)" />
      </app-field>
      <app-field label="Cómo le dicen (opcional)" [for]="id + '-alias'">
        <input app-input [id]="id + '-alias'" maxlength="80" autocomplete="off" [value]="draft.alias" (input)="set('alias', $event)" />
      </app-field>
    </div>

    <div class="grid gap-4 md:grid-cols-3">
      <div class="flex flex-col gap-1">
        <app-field label="Edad" [for]="id + '-age'">
          <input app-input mono type="number" inputmode="numeric" min="0" max="120" [id]="id + '-age'" [value]="draft.age" (input)="set('age', $event)" />
        </app-field>
        <app-checkbox [checked]="draft.ageApproximate" (checkedChange)="patch({ ageApproximate: $event })">Aproximada</app-checkbox>
      </div>
      <app-field label="Sexo" [for]="id + '-sex'">
        <select app-select [id]="id + '-sex'" (change)="set('sex', $event)">
          @for (sex of sexes; track sex) {
            <option [value]="sex" [selected]="draft.sex === sex">{{ sexLabels[sex] }}</option>
          }
        </select>
      </app-field>
      <app-field label="Perfil" [for]="id + '-profile'" hint="Cambia cómo y dónde se busca.">
        <select app-select [id]="id + '-profile'" (change)="set('profile', $event)">
          @for (profile of profiles; track profile) {
            <option [value]="profile" [selected]="draft.profile === profile">{{ profileLabels[profile] }}</option>
          }
        </select>
      </app-field>
    </div>

    <div class="grid gap-4 md:grid-cols-2">
      <app-field label="Descripción física" [for]="id + '-description'" hint="Estatura, contextura, pelo, señas.">
        <textarea app-input rows="2" class="py-3" maxlength="1000" [id]="id + '-description'" [value]="draft.description" (input)="set('description', $event)"></textarea>
      </app-field>
      <app-field label="Ropa" [for]="id + '-clothing'">
        <textarea app-input rows="2" class="py-3" maxlength="1000" [id]="id + '-clothing'" [value]="draft.clothing" (input)="set('clothing', $event)"></textarea>
      </app-field>
    </div>

    @if (!$compact()) {
      <app-field label="Lo que lleva (opcional)" [for]="id + '-carrying'" hint="Teléfono, mascota, vehículo, bastón.">
        <input app-input maxlength="500" [id]="id + '-carrying'" [value]="draft.carrying" (input)="set('carrying', $event)" />
      </app-field>
    }

    <section class="flex flex-col gap-3" [attr.aria-labelledby]="id + '-last-seen'">
      <app-section-label [id]="id + '-last-seen'">Última vez vista</app-section-label>
      <div class="grid gap-4 md:grid-cols-3">
        <app-field class="md:col-span-2" label="Dónde" [for]="id + '-seen-where'">
          <input app-input maxlength="300" [id]="id + '-seen-where'" [value]="draft.lastSeenAddress" (input)="set('lastSeenAddress', $event)" />
        </app-field>
        <app-field label="Cuándo" [for]="id + '-seen-when'">
          <input app-input mono type="datetime-local" [id]="id + '-seen-when'" [value]="draft.lastSeenAt" (input)="set('lastSeenAt', $event)" />
        </app-field>
      </div>
      @if (!$compact()) {
        <app-field label="Quién la vio (opcional)" [for]="id + '-seen-by'">
          <input app-input maxlength="300" [id]="id + '-seen-by'" [value]="draft.seenBy" (input)="set('seenBy', $event)" />
        </app-field>
      }
    </section>

    @if ($sensitive()) {
      <section class="border-border flex flex-col gap-3 border-t pt-4" [attr.aria-labelledby]="id + '-sensitive'">
        <p class="text-body text-muted-foreground flex items-center gap-2" [id]="id + '-sensitive'">
          <app-icon name="lock" [size]="16" />
          Datos médicos y de contacto · los ve solo quien tiene permiso
        </p>
        <app-field label="Condición médica" [for]="id + '-medical'">
          <textarea app-input rows="2" class="py-3" maxlength="1000" [id]="id + '-medical'" [value]="draft.medicalConditions" (input)="set('medicalConditions', $event)"></textarea>
        </app-field>
        @if (!$compact()) {
          <div class="grid gap-4 md:grid-cols-2">
            <app-field label="Medicamentos" [for]="id + '-medications'">
              <textarea app-input rows="2" class="py-3" maxlength="1000" [id]="id + '-medications'" [value]="draft.medications" (input)="set('medications', $event)"></textarea>
            </app-field>
            <app-field label="Notas médicas" [for]="id + '-medical-notes'">
              <textarea app-input rows="2" class="py-3" maxlength="2000" [id]="id + '-medical-notes'" [value]="draft.medicalNotes" (input)="set('medicalNotes', $event)"></textarea>
            </app-field>
          </div>
          <div class="grid gap-4 md:grid-cols-3">
            <app-field label="Quien avisó" [for]="id + '-informant'">
              <input app-input maxlength="160" autocomplete="off" [id]="id + '-informant'" [value]="draft.informantName" (input)="set('informantName', $event)" />
            </app-field>
            <app-field label="Teléfono" [for]="id + '-informant-phone'">
              <input app-input mono type="tel" inputmode="tel" maxlength="25" autocomplete="off" placeholder="+56 9 1234 5678" [id]="id + '-informant-phone'" [value]="draft.informantPhone" (input)="set('informantPhone', $event)" />
            </app-field>
            <app-field label="Relación" [for]="id + '-informant-relationship'" hint="Por ejemplo: hija.">
              <input app-input maxlength="80" [id]="id + '-informant-relationship'" [value]="draft.informantRelationship" (input)="set('informantRelationship', $event)" />
            </app-field>
          </div>
        }
      </section>
    }
  `,
})
export class MissingPersonFormComponent {
  readonly $draft = model.required<MissingPersonDraft>({ alias: 'draft' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $sensitive = input(false, { alias: 'sensitive', transform: booleanAttribute });
  readonly $prefix = input('missing-person', { alias: 'prefix' });

  protected readonly profiles = MISSING_PERSON_PROFILES;
  protected readonly profileLabels = MISSING_PERSON_PROFILE_LABELS;
  protected readonly sexes = MISSING_PERSON_SEXES;
  protected readonly sexLabels = MISSING_PERSON_SEX_LABELS;

  protected set(field: keyof MissingPersonDraft, event: Event) {
    this.patch({ [field]: (event.target as HTMLInputElement).value });
  }

  protected patch(changes: Partial<MissingPersonDraft>) {
    this.$draft.update((draft) => ({ ...draft, ...changes }));
  }
}
