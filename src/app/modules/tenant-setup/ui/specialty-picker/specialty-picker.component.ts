import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { ChoiceChipComponent, FieldComponent, SelectComponent } from 'src/ui';
import { SpecialtyDto, SpecialtyRef, SpecialtySelection } from '../../data-access';

type Option = Readonly<{ id: string; name: string; prefix: string | null; archived: boolean }>;

/**
 * Especialidad principal y otras de una compañía o un carro (contrato 16), elegidas del catálogo del cuerpo. Una
 * archivada que ya estaba asignada se sigue mostrando, marcada, para no quitarla sin querer.
 */
@Component({
  selector: 'app-specialty-picker',
  imports: [ChoiceChipComponent, FieldComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-4' },
  template: `
    <app-field label="Especialidad principal (opcional)" [for]="$idPrefix() + '-primary'" [hint]="$hint()">
      <select app-select [id]="$idPrefix() + '-primary'" [value]="$value().primarySpecialtyId ?? ''" (change)="pickPrimary($any($event.target).value)">
        <option value="">Sin especialidad</option>
        @for (option of $options(); track option.id) {
          <option [value]="option.id">{{ label(option) }}</option>
        }
      </select>
    </app-field>
    @if ($others().length) {
      <fieldset class="flex flex-col gap-2">
        <legend class="text-body text-muted-foreground mb-1.5">Otras especialidades</legend>
        <div class="flex flex-wrap gap-2">
          @for (option of $others(); track option.id) {
            <button app-choice-chip [selected]="$value().otherSpecialtyIds.includes(option.id)" (click)="toggleOther(option.id)">{{ label(option) }}</button>
          }
        </div>
      </fieldset>
    }
  `,
})
export class SpecialtyPickerComponent {
  /** El catálogo activo (GET /specialties). */
  readonly $catalog = input.required<readonly SpecialtyDto[]>({ alias: 'catalog' });
  /** Lo que ya tenía (para mostrar las archivadas). */
  readonly $assigned = input<readonly SpecialtyRef[]>([], { alias: 'assigned' });
  readonly $value = model.required<SpecialtySelection>({ alias: 'value' });
  readonly $idPrefix = input('specialty', { alias: 'idPrefix' });
  readonly $hint = input<string | null>(null, { alias: 'hint' });

  protected readonly $options = computed<Option[]>(() => [
    ...this.$catalog().map(({ id, name, prefix }) => ({ id, name, prefix, archived: false })),
    ...this.$assigned()
      .filter((ref) => ref.archived && !this.$catalog().some((s) => s.id === ref.id))
      .map(({ id, name, prefix }) => ({ id, name, prefix, archived: true })),
  ]);
  protected readonly $others = computed(() => this.$options().filter((option) => option.id !== this.$value().primarySpecialtyId));

  protected label(option: Option): string {
    return `${option.name}${option.prefix ? ` (${option.prefix})` : ''}${option.archived ? ' · archivada' : ''}`;
  }

  protected pickPrimary(id: string) {
    const primary = id || null;
    this.$value.update((value) => ({ primarySpecialtyId: primary, otherSpecialtyIds: value.otherSpecialtyIds.filter((other) => other !== primary) }));
  }

  protected toggleOther(id: string) {
    this.$value.update((value) => ({
      ...value,
      otherSpecialtyIds: value.otherSpecialtyIds.includes(id) ? value.otherSpecialtyIds.filter((other) => other !== id) : [...value.otherSpecialtyIds, id],
    }));
  }
}

/** Lo que tiene una compañía o un carro, como selección para editar. */
export function specialtySelection(refs: readonly SpecialtyRef[] | undefined): SpecialtySelection {
  return { primarySpecialtyId: refs?.find((ref) => ref.primary)?.id ?? null, otherSpecialtyIds: (refs ?? []).filter((ref) => !ref.primary).map((ref) => ref.id) };
}

/** «Agua · Rescate» (la principal primero). */
export function specialtyNames(refs: readonly SpecialtyRef[] | undefined): string {
  return (refs ?? []).map((ref) => ref.name).join(' · ');
}
