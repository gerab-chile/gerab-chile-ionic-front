import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findAllSpecialties } from 'src/app/core/api/operations/functions';
import { readApiError } from 'src/app/core/utils';
import { NewCallApi } from 'src/app/modules/dispatch/data-access';
import { CoursesApi } from 'src/app/shared/courses';
import { FIRST_RESPONDER_RANGES, FirstResponderApi, firstResponderErrorText, FirstResponderSettings } from 'src/app/shared/first-responder';
import { ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToastService, ToggleComponent } from 'src/ui';

type Option = Readonly<{ id: string; label: string }>;

/**
 * Administración › «Primeros respondedores» (contrato 60, T-069; `tenant-settings:manage`): encenderlo (apagado por
 * defecto), con qué claves se avisa solo, qué cursos y especialidades habilitan, el radio, cuántos bastan y si vale en
 * simulacros. Encenderlo exige al menos un curso o una especialidad.
 */
@Component({
  selector: 'app-first-responder-admin',
  imports: [ButtonComponent, ChoiceChipComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[1fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Primeros respondedores</h1>
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="fr-settings">
        <app-section-label id="fr-settings">Ajustes</app-section-label>
        <p class="text-body text-muted-foreground">
          En un paro, GERAB avisa a los voluntarios habilitados que lo aceptaron en su perfil y están disponibles. Cada celular decide si suena con su ubicación (o la de su cuartel): nadie
          comparte dónde está hasta que dice «Voy».
        </p>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body font-bold">Avisar a primeros respondedores</span>
          <app-toggle ariaLabel="Avisar a primeros respondedores" [checked]="$enabled()" (changed)="$enabled.set($event)" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Radio (m)" for="fr-radius" hint="De 300 a 3.000.">
            <input app-input mono id="fr-radius" type="number" inputmode="numeric" min="300" max="3000" step="100" [value]="$radius()" (input)="$radius.set($any($event.target).value)" />
          </app-field>
          <app-field label="Bastan" for="fr-enough" hint="De 1 a 5 que digan «Voy».">
            <input app-input mono id="fr-enough" type="number" inputmode="numeric" min="1" max="5" enterkeyhint="done" [value]="$enough()" (input)="$enough.set($any($event.target).value)" />
          </app-field>
        </div>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body">También en simulacros</span>
          <app-toggle ariaLabel="También en simulacros" [checked]="$drills()" (changed)="$drills.set($event)" />
        </div>
        @if (settings.updatedAt) {
          <p class="text-caption text-muted-foreground">Guardado {{ updated(settings.updatedAt) }}{{ settings.updatedBy ? ' por ' + settings.updatedBy : '' }}.</p>
        }
      </section>

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="fr-qualified">
        <app-section-label id="fr-qualified">Quiénes están habilitados · {{ $courseIds().size + $specialtyIds().size }}</app-section-label>
        <p class="text-body text-muted-foreground">Un curso vigente (validado y sin vencer) o una especialidad de las marcadas.</p>
        <span class="text-label text-muted-foreground">Cursos</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Cursos que habilitan">
          @for (course of $courseOptions(); track course.id) {
            <button app-choice-chip [selected]="$courseIds().has(course.id)" (click)="toggle($courseIds, course.id)">{{ course.label }}</button>
          } @empty {
            <p class="text-caption text-muted-foreground">No hay cursos en el catálogo (Administración › Cursos).</p>
          }
        </div>
        <span class="text-label text-muted-foreground">Especialidades</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Especialidades que habilitan">
          @for (specialty of $specialtyOptions(); track specialty.id) {
            <button app-choice-chip [selected]="$specialtyIds().has(specialty.id)" (click)="toggle($specialtyIds, specialty.id)">{{ specialty.label }}</button>
          } @empty {
            <p class="text-caption text-muted-foreground">No hay especialidades.</p>
          }
        </div>
      </section>

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col gap-3 border p-4" aria-labelledby="fr-types">
        <app-section-label id="fr-types">Claves que avisan solas · {{ $typeIds().size }}</app-section-label>
        <p class="text-body text-muted-foreground">Con estas claves (preliminar o confirmada) se avisa al crear la emergencia. En cualquier otra, la central o el mando puede avisar a mano.</p>
        <app-field label="Buscar clave" for="fr-type-search">
          <input app-input id="fr-type-search" type="search" enterkeyhint="search" placeholder="Por ejemplo: paro" [value]="$typeQuery()" (input)="$typeQuery.set($any($event.target).value)" />
        </app-field>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Claves que avisan solas">
          @for (type of $shownTypes(); track type.id) {
            <button app-choice-chip [selected]="$typeIds().has(type.id)" (click)="toggle($typeIds, type.id)">{{ type.label }}</button>
          } @empty {
            <p class="text-caption text-muted-foreground">Ninguna clave coincide.</p>
          }
        </div>
      </section>

      <div class="col-span-full flex flex-col gap-2">
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save(settings)"><app-icon name="save" [size]="20" />Guardar</button>
      </div>
    } @else if ($loadError()) {
      <app-notice variant="warning" class="col-span-full">No se pudieron cargar los ajustes. Revisa tu conexión y vuelve a entrar.</app-notice>
    } @else {
      <p class="text-body text-muted-foreground col-span-full" role="status">Cargando…</p>
    }
  `,
})
export class FirstResponderAdminComponent {
  readonly #api = inject(FirstResponderApi);
  readonly #operations = inject(OperationsApi);
  readonly #toast = inject(ToastService);

  protected readonly $settings = signal<FirstResponderSettings | null>(null);
  protected readonly $loadError = signal(false);
  protected readonly $enabled = signal(false);
  protected readonly $radius = signal('1000');
  protected readonly $enough = signal('2');
  protected readonly $drills = signal(false);
  protected readonly $courseIds = signal<ReadonlySet<string>>(new Set());
  protected readonly $specialtyIds = signal<ReadonlySet<string>>(new Set());
  protected readonly $typeIds = signal<ReadonlySet<string>>(new Set());
  protected readonly $typeQuery = signal('');
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  readonly #courses = toSignal(inject(CoursesApi).catalog().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly $courseOptions = computed<Option[]>(() => this.#courses().map((course) => ({ id: course.id, label: course.name })));
  readonly #specialties = toSignal(this.#operations.invoke(findAllSpecialties, {}).pipe(catchError(() => of([]))), { initialValue: [] });
  /** Las archivadas no se ofrecen, salvo si ya estaban marcadas. */
  protected readonly $specialtyOptions = computed<Option[]>(() =>
    this.#specialties()
      .filter((specialty) => !specialty.archivedAt || this.$specialtyIds().has(specialty.id))
      .map((specialty) => ({ id: specialty.id, label: specialty.name })),
  );
  readonly #types = toSignal(inject(NewCallApi).incidentTypes().pipe(catchError(() => of([]))), { initialValue: [] });
  /** Las marcadas primero; con texto, las que coinciden por clave o nombre. */
  protected readonly $shownTypes = computed<Option[]>(() => {
    const query = normalize(this.$typeQuery());
    const selected = this.$typeIds();
    return this.#types()
      .filter((type) => !query || normalize(`${type.code} ${type.name}`).includes(query) || selected.has(type.id))
      .map((type) => ({ id: type.id, label: `${type.code} · ${type.name}` }))
      .sort((a, b) => Number(selected.has(b.id)) - Number(selected.has(a.id)));
  });

  constructor() {
    this.#load();
  }

  protected toggle(target: ReturnType<typeof signal<ReadonlySet<string>>>, id: string) {
    target.update((ids) => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected save(settings: FirstResponderSettings) {
    const radius = Number(this.$radius());
    const enough = Number(this.$enough());
    const [minRadius, maxRadius] = FIRST_RESPONDER_RANGES.radiusMeters;
    const [minEnough, maxEnough] = FIRST_RESPONDER_RANGES.enough;
    if (!Number.isInteger(radius) || radius < minRadius || radius > maxRadius) return this.$error.set('El radio va de 300 a 3.000 m.');
    if (!Number.isInteger(enough) || enough < minEnough || enough > maxEnough) return this.$error.set('«Bastan» va de 1 a 5.');
    if (this.$enabled() && !this.$courseIds().size && !this.$specialtyIds().size) return this.$error.set('Para encenderlo, marca al menos un curso o una especialidad que habilite.');
    this.$error.set(null);
    this.$busy.set(true);
    this.#api
      .saveSettings({
        enabled: this.$enabled(),
        radiusMeters: radius,
        enough,
        drills: this.$drills(),
        courseIds: [...this.$courseIds()],
        specialtyIds: [...this.$specialtyIds()],
        incidentTypeIds: [...this.$typeIds()],
        version: settings.version,
      })
      .subscribe({
        next: (saved) => {
          this.$busy.set(false);
          this.#apply(saved);
          this.#toast.show(saved.enabled ? 'Guardado. Los primeros respondedores están encendidos.' : 'Guardado.', 'success');
        },
        error: (error: unknown) => {
          this.$busy.set(false);
          const { code, status } = readApiError(error);
          if (status === 400) return this.$error.set('Revisa los valores: para encenderlo hace falta al menos un curso o una especialidad.');
          this.#toast.show(firstResponderErrorText(error, 'No se pudo guardar.'), 'error');
          if (code === 'STALE_FIRST_RESPONDER_SETTINGS') this.#load();
        },
      });
  }

  protected updated(iso: string) {
    return new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  #load() {
    this.#api.settings().subscribe({ next: (settings) => this.#apply(settings), error: () => this.$loadError.set(true) });
  }

  #apply(settings: FirstResponderSettings) {
    this.$settings.set(settings);
    this.$enabled.set(settings.enabled);
    this.$radius.set(String(settings.radiusMeters));
    this.$enough.set(String(settings.enough));
    this.$drills.set(settings.drills);
    this.$courseIds.set(new Set(settings.courseIds));
    this.$specialtyIds.set(new Set(settings.specialtyIds));
    this.$typeIds.set(new Set(settings.incidentTypeIds));
  }
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
