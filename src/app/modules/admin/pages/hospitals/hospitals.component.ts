import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { MassCasualtyApi } from 'src/app/shared/mass-casualty/mass-casualty.api';
import { Hospital } from 'src/app/shared/mass-casualty/mass-casualty';
import { environment } from 'src/environments/environment';
import {
  ButtonComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapPoint,
  MapShape,
  NoticeComponent,
  SegmentedComponent,
  SegmentedOption,
  SkeletonComponent,
  ToastService,
} from 'src/ui';

type Filter = 'active' | 'archived';
interface HospitalForm { name: string; point: MapPoint | null }

/**
 * Administración › «Hospitales» (T-150 · contrato 68): la lista de hospitales del cuerpo para el traslado de víctimas
 * múltiples, los más usados primero. Se crean con nombre y, si se quiere, el punto en el mapa; se editan con `version`
 * (409 STALE_UPDATE: se recarga y se avisa) y se archivan, nunca se borran. Un hospital escrito a mano en un traslado no
 * entra solo a esta lista. Con `tenant-settings:manage`.
 */
@Component({
  selector: 'app-hospitals',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, MapComponent, NoticeComponent, SegmentedComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-3.5' },
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <h1 app-heading class="grow">Hospitales</h1>
      <button app-button type="button" (click)="open(null)">
        <app-icon name="plus" [size]="20" />
        Nuevo hospital
      </button>
    </div>
    <p class="text-body text-muted-foreground">Son los destinos que se eligen al trasladar una víctima. Los más usados aparecen primero.</p>

    <app-segmented class="self-start" label="Qué hospitales ver" [options]="filters" [(value)]="$filter" />

    @if ($error(); as error) {
      <app-notice variant="warning">{{ error }}</app-notice>
    }
    @if ($hospitals(); as all) {
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (hospital of $visible(); track hospital.id; let first = $first) {
          <li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first">
            <span class="flex min-w-0 grow basis-64 items-center gap-3">
              <app-icon name="hospital" [size]="20" class="text-muted-foreground shrink-0" />
              <span class="flex min-w-0 flex-col">
                <b class="text-body">{{ hospital.name }}{{ hospital.archived ? ' (archivado)' : '' }}</b>
                <span class="text-caption text-muted-foreground">{{ uses(hospital.uses) }}{{ hospital.location ? '' : ' · sin punto en el mapa' }}</span>
              </span>
            </span>
            @if (!hospital.archived) {
              <span class="ml-auto flex shrink-0">
                <button app-button type="button" variant="text" (click)="open(hospital)">Editar</button>
                <button app-button type="button" variant="text" [loading]="$busy() === hospital.id" (click)="archive(hospital)">Archivar</button>
              </span>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">
            {{ $filter() === 'archived' ? 'No hay hospitales archivados.' : 'Todavía no hay hospitales. Agrega los de tu zona para elegirlos con un toque en el traslado.' }}
          </li>
        }
      </ul>
    } @else if (!$error()) {
      <app-skeleton class="h-32" />
    }

    <app-form-sheet [open]="!!$form()" [title]="$editing() ? 'Editar hospital' : 'Nuevo hospital'" (dismiss)="close()">
      @if ($form(); as form) {
        <div class="flex flex-col gap-4">
          <app-field label="Nombre" for="hospital-name" hint="Por ejemplo: Hospital Base de Valdivia." [error]="$nameError()">
            <input
              app-input
              id="hospital-name"
              maxlength="120"
              autocomplete="off"
              enterkeyhint="done"
              [invalid]="!!$nameError()"
              [value]="form.name"
              (focus)="$any($event.target).select()"
              (input)="patch({ name: $any($event.target).value })" />
          </app-field>
          <div class="flex items-center gap-2">
            <span class="text-body grow font-bold">Ubicación (opcional){{ form.point ? '' : ': toca el mapa' }}</span>
            @if (form.point) {
              <button app-button type="button" variant="text" (click)="patch({ point: null })">Quitar</button>
            }
          </div>
          <app-map [fullscreen]="false" class="rounded-card border-border h-56 border" label="Toca dónde está el hospital" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="form.point ?? $center()" [zoom]="13" [fit]="false" [pickable]="true" [shapes]="$pickShapes()" (pick)="patch({ point: $event })" />
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </div>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="close()">Volver</button>
        <button app-button type="button" [loading]="$busy() === 'save'" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class HospitalsComponent {
  readonly #api = inject(MassCasualtyApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);
  readonly #theme = inject(ThemeService);

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly filters: SegmentedOption<Filter>[] = [
    { value: 'active', label: 'En uso' },
    { value: 'archived', label: 'Archivados' },
  ];
  protected readonly $filter = signal<Filter>('active');
  protected readonly $hospitals = signal<readonly Hospital[] | null>(null);
  protected readonly $visible = computed(() => (this.$hospitals() ?? []).filter((h) => h.archived === (this.$filter() === 'archived')));
  protected readonly $error = signal<string | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $nameError = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $form = signal<HospitalForm | null>(null);
  protected readonly $editing = signal<Hospital | null>(null);
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  protected readonly $center = computed<MapPoint>(() => this.$hospitals()?.find((h) => h.location)?.location ?? environment.mapDefaultCenter);
  protected readonly $pickShapes = computed<MapShape[]>(() => {
    const point = this.$form()?.point;
    return point ? [{ id: 'hospital', geometry: { type: 'Point', point }, tone: 'info', label: this.$form()?.name || 'Hospital' }] : [];
  });

  constructor() {
    this.#load();
  }

  protected open(hospital: Hospital | null) {
    this.$editing.set(hospital);
    this.$sheetError.set(null);
    this.$nameError.set(null);
    this.$form.set({ name: hospital?.name ?? '', point: hospital?.location ? { lat: hospital.location.lat, lng: hospital.location.lng } : null });
  }

  protected close() {
    this.$form.set(null);
    this.$editing.set(null);
  }

  protected patch(change: Partial<HospitalForm>) {
    this.$form.update((form) => (form ? { ...form, ...change } : form));
    if ('name' in change) this.$nameError.set(null);
  }

  protected save() {
    const form = this.$form();
    if (!form || this.$busy()) return;
    const name = form.name.trim();
    if (!name) return this.$nameError.set('Escribe el nombre del hospital.');
    const input = { name, location: form.point ? { lat: form.point.lat, lng: form.point.lng } : null };
    const editing = this.$editing();
    this.$busy.set('save');
    this.$sheetError.set(null);
    (editing ? this.#api.updateHospital(editing, input) : this.#api.createHospital(input)).pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: (saved) => {
        this.#toast.show(`«${saved.name}» guardado.`, 'success');
        this.close();
        this.#load();
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        if (code === 'DUPLICATE_VALUE') return this.$nameError.set('Ya hay un hospital con ese nombre.');
        if (code === 'STALE_UPDATE') {
          // Otro cambio se guardó primero: se toma la versión nueva (y su contenido) y se avisa antes de volver a guardar.
          const current = details['current'] as Hospital | undefined;
          if (current) {
            this.$editing.set(current);
            this.$form.set({ name: current.name, point: current.location ? { lat: current.location.lat, lng: current.location.lng } : null });
          }
          this.#load();
          return this.$sheetError.set('Alguien cambió este hospital mientras lo editabas. Te mostramos lo último guardado: revísalo y guarda de nuevo.');
        }
        this.$sheetError.set(errorText(status));
      },
    });
  }

  protected async archive(hospital: Hospital) {
    const ok = await this.#confirm.ask({
      title: 'Archivar el hospital',
      message: `«${hospital.name}» deja de aparecer al trasladar. Los traslados que ya lo usan lo conservan.`,
      confirmText: 'Archivar',
      destructive: true,
    });
    if (!ok) return;
    this.$busy.set(hospital.id);
    this.#api
      .archiveHospital(hospital.id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.#toast.show(`«${hospital.name}» quedó archivado.`, 'success');
          this.#load();
        },
        error: (error) => this.#toast.show(errorText(readApiError(error).status), 'error'),
      });
  }

  #load() {
    this.#api.hospitals().subscribe({
      next: (list) => {
        this.$error.set(null);
        this.$hospitals.set(list);
      },
      error: (error) => this.$error.set(errorText(readApiError(error).status)),
    });
  }

  protected uses(count: number): string {
    if (!count) return 'Sin traslados en el último año';
    return count === 1 ? 'Usado 1 vez en el último año' : `Usado ${count} veces en el último año`;
  }
}

function errorText(status: number): string {
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo.';
  if (status === 403) return 'Solo quien administra el cuerpo puede cambiar la lista de hospitales.';
  if (status === 404) return 'Ese hospital ya no está en la lista.';
  return 'No se pudo completar. Vuelve a intentarlo.';
}
