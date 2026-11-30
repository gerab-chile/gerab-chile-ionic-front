import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, debounceTime, of, switchMap } from 'rxjs';
import { MembershipType } from 'src/app/core/api/operations/models';
import { Audience, AudiencePreview, MeetingPosition, MeetingScope, MeetingsApi, POSITIONS, SCOPES } from 'src/app/shared/meetings';
import { ChipComponent, ChoiceChipComponent, IconComponent, SectionLabelComponent } from 'src/ui';
import { AttendanceCompany } from 'src/app/modules/service-record/data-access';

export type SpecialtyOption = Readonly<{ id: string; name: string }>;

/**
 * Los destinatarios de una citación o un comunicado (mockup `09-Citaciones.jpg`, columna derecha): alcance, compañías,
 * cargos, especialidades y calidad, con el total en grande, los excluidos por licencia y una vista previa. Con alcance de
 * compañía solo se ofrece «Por compañía» con las suyas.
 */
@Component({
  selector: 'app-audience-panel',
  imports: [ChipComponent, ChoiceChipComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div class="flex items-baseline gap-2">
      <span class="font-display text-card-title grow font-bold">Destinatarios</span>
      <span class="font-display text-alarm-title text-accent font-bold" aria-live="polite">{{ $preview()?.total ?? '…' }}</span>
      <span class="text-body text-muted-foreground">personas</span>
    </div>

    <app-section-label>Alcance</app-section-label>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Alcance">
      @for (scope of $scopes(); track scope.value) {
        <button app-choice-chip [selected]="$audience().scope === scope.value" [disabled]="$locked()" (click)="setScope(scope.value)">{{ scope.label }}</button>
      }
    </div>

    @if ($audience().scope === 'COMPANIES') {
      <app-section-label>Compañías</app-section-label>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Compañías">
        @for (company of $companies(); track company.id) {
          <button app-choice-chip [selected]="has('companyIds', company.id)" [disabled]="$locked()" (click)="toggle('companyIds', company.id)">{{ company.number }}ª Cía</button>
        }
      </div>
    }

    <app-section-label>Solo estos cargos (opcional)</app-section-label>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Cargos">
      @for (position of positions; track position.value) {
        <button app-choice-chip [selected]="has('positions', position.value)" [disabled]="$locked()" (click)="toggle('positions', position.value)">{{ position.label }}</button>
      }
    </div>

    <app-section-label>Solo estas especialidades (opcional)</app-section-label>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Especialidades">
      <button app-choice-chip [selected]="has('qualifications', 'DRIVER')" [disabled]="$locked()" (click)="toggle('qualifications', 'DRIVER')">Maquinista</button>
      @for (specialty of $specialties(); track specialty.id) {
        <button app-choice-chip [selected]="has('specialtyIds', specialty.id)" [disabled]="$locked()" (click)="toggle('specialtyIds', specialty.id)">{{ specialty.name }}</button>
      }
    </div>

    <app-section-label>Calidad del voluntario</app-section-label>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Calidad">
      <button app-choice-chip [selected]="has('membership', 'ACTIVE')" [disabled]="$locked()" (click)="toggle('membership', 'ACTIVE')">Activos</button>
      <button app-choice-chip [selected]="has('membership', 'HONORARY')" [disabled]="$locked()" (click)="toggle('membership', 'HONORARY')">Honorarios</button>
    </div>

    @if ($preview(); as preview) {
      @if ($showLeave() && preview.excludedOnLeave) {
        <app-chip variant="info" class="self-start"><app-icon name="calendar-x" [size]="14" />Excluyendo a {{ preview.excludedOnLeave }} con licencia vigente</app-chip>
      }
      @if (preview.sample.length) {
        <div class="bg-background flex flex-col gap-2 rounded-lg p-3">
          <span class="text-caption text-muted-foreground">Vista previa de la lista</span>
          <div class="flex flex-wrap gap-1.5">
            @for (person of preview.sample; track person.firefighterId) {
              <app-chip [title]="person.name">{{ person.label }}</app-chip>
            }
          </div>
          @if (preview.total > preview.sample.length) {
            <span class="text-caption text-muted-foreground">y {{ preview.total - preview.sample.length }} más</span>
          }
        </div>
      }
    } @else if ($previewError()) {
      <span class="text-caption text-warning">{{ $previewError() }}</span>
    }
    @if ($locked()) {
      <span class="text-caption text-muted-foreground">La lista se congeló al enviar. Para sumar a alguien, usa «Agregar a alguien».</span>
    }
  `,
})
export class AudiencePanelComponent {
  readonly #api = inject(MeetingsApi);

  readonly $audience = model.required<Audience>({ alias: 'audience' });
  readonly $companies = input<readonly AttendanceCompany[]>([], { alias: 'companies' });
  readonly $specialties = input<readonly SpecialtyOption[]>([], { alias: 'specialties' });
  readonly $tenantWide = input(false, { alias: 'tenantWide' });
  /** Para descontar las licencias de ese día (sin fecha: hoy). */
  readonly $startsAt = input<string | null>(null, { alias: 'startsAt' });
  /** Los comunicados no excluyen por licencia: no tienen fecha. */
  readonly $showLeave = input(true, { alias: 'showLeave' });
  /** Enviada: el segmento ya no cambia. */
  readonly $locked = input(false, { alias: 'locked' });

  /** El total para el botón «Enviar a N personas». */
  readonly previewed = output<AudiencePreview | null>();

  protected readonly positions = POSITIONS;
  protected readonly $scopes = computed(() => (this.$tenantWide() ? SCOPES : SCOPES.filter((s) => s.value === 'COMPANIES')));
  protected readonly $preview = signal<AudiencePreview | null>(null);
  protected readonly $previewError = signal<string | null>(null);

  constructor() {
    combineLatest([toObservable(this.$audience), toObservable(this.$startsAt)])
      .pipe(
        debounceTime(400),
        switchMap(([audience, startsAt]) => {
          if (audience.scope === 'COMPANIES' && !audience.companyIds?.length) return of({ total: 0, excludedOnLeave: 0, sample: [] } as AudiencePreview);
          return this.#api.preview(audience, startsAt).pipe(
            catchError(() => {
              this.$previewError.set('No pudimos calcular los destinatarios.');
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((preview) => {
        if (preview) this.$previewError.set(null);
        // Un comunicado llega también a quien tiene licencia.
        if (preview && !this.$showLeave()) preview = { ...preview, total: preview.total + preview.excludedOnLeave, excludedOnLeave: 0 };
        this.$preview.set(preview);
        this.previewed.emit(preview);
      });
  }

  protected setScope(scope: MeetingScope) {
    this.$audience.update((audience) => ({ ...audience, scope, ...(scope === 'COMPANIES' ? {} : { companyIds: [] }) }));
  }

  protected has(key: 'companyIds' | 'positions' | 'specialtyIds' | 'qualifications' | 'membership', value: string): boolean {
    return ((this.$audience()[key] as string[] | undefined) ?? []).includes(value);
  }

  protected toggle(key: 'companyIds' | 'positions' | 'specialtyIds' | 'qualifications' | 'membership', value: string) {
    this.$audience.update((audience) => {
      const list = (audience[key] as string[] | undefined) ?? [];
      const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
      // Sin ninguna calidad elegida, el backend usa activos: se deja al menos una.
      if (key === 'membership' && !next.length) return audience;
      return { ...audience, [key]: next as MeetingPosition[] & MembershipType[] };
    });
  }
}
