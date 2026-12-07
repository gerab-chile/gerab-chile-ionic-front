import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, of, switchMap } from 'rxjs';
import { AddressCandidate, NewCallApi } from 'src/app/modules/dispatch/data-access';
import { PointPickerSheetComponent } from 'src/app/shared/incident-location';
import { errorCode, HotspotPushFrom, PrealertSettings, prealertErrorText, PUSH_FROM_LABELS, WildfirePrealertApi } from 'src/app/shared/wildfire-prealert';
import {
  AutocompleteComponent,
  AutocompleteOption,
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  FieldComponent,
  IconComponent,
  InputComponent,
  MapPoint,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

type CommuneRow = Readonly<{ communeId: number; name: string; point: MapPoint; conafPhone: string; fromStations: boolean }>;
interface Form {
  riskEnabled: boolean;
  alertFromLevel: 'HIGH' | 'EXTREME';
  communes: readonly CommuneRow[];
  wildlandCompanyIds: readonly string[];
  guardFrom: string;
  guardTo: string;
  minimumPerCompany: string;
  hotspotsEnabled: boolean;
  distanceKm: string;
  commandPushFrom: HotspotPushFrom;
  suggestedIncidentTypeId: string;
  conafPhone: string;
}

/**
 * «Prealerta» en Administración › «Modo forestal» (contrato 55, `tenant-settings:manage`): las comunas vigiladas (por
 * defecto, las de los cuarteles) con su punto del pronóstico, desde qué nivel se avisa, las compañías forestales y la
 * guardia preventiva, los focos de calor (distancia y push a la comandancia), la clave sugerida y el teléfono de CONAF.
 * Se guarda todo junto con `version`: si otro guardó antes, se cargan sus ajustes.
 */
@Component({
  selector: 'app-prealert-settings',
  imports: [
    AutocompleteComponent,
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    FieldComponent,
    IconComponent,
    InputComponent,
    NoticeComponent,
    PointPickerSheetComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if ($form(); as form) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="prealert-settings">
        <app-section-label id="prealert-settings">Prealerta</app-section-label>

        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Riesgo diario" [checked]="form.riskEnabled" (changed)="patch({ riskEnabled: $event })" />
          Riesgo diario con la regla 30-30-30 (06:00 el de hoy, 18:00 el de mañana)
        </div>
        <app-segmented label="Avisar a la comandancia desde" [options]="levelOptions" [value]="form.alertFromLevel" (valueChange)="patch({ alertFromLevel: $event })" />

        <p class="text-body font-bold">Comunas vigiladas</p>
        @if ((settings()?.stationsWithoutCommune ?? 0) > 0) {
          <app-notice variant="warning">{{ settings()!.stationsWithoutCommune }} {{ settings()!.stationsWithoutCommune === 1 ? 'cuartel no tiene comuna' : 'cuarteles no tienen comuna' }}: su zona no se vigila. Súmala abajo.</app-notice>
        }
        <ul class="flex flex-col gap-2" aria-label="Comunas vigiladas">
          @for (commune of form.communes; track commune.communeId; let i = $index) {
            <li class="bg-background rounded-tile flex flex-col gap-2 p-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body grow font-bold">{{ commune.name }}</span>
                @if (commune.fromStations) {
                  <app-chip><app-icon name="house" [size]="14" />De los cuarteles</app-chip>
                }
                <button app-button type="button" variant="text" (click)="$moving.set(i)"><app-icon name="map-pin" [size]="18" />Mover el punto</button>
                <button app-button type="button" variant="text" (click)="removeCommune(i)">Quitar</button>
              </div>
              <span class="text-caption text-muted-foreground font-mono">{{ commune.point.lat.toFixed(4) }}, {{ commune.point.lng.toFixed(4) }}</span>
              <app-field label="Teléfono de CONAF de esta comuna (opcional)" [for]="'pa-conaf-' + commune.communeId">
                <input app-input [id]="'pa-conaf-' + commune.communeId" type="tel" inputmode="tel" autocomplete="off" [value]="commune.conafPhone" (input)="patchCommune(i, $any($event.target).value)" />
              </app-field>
            </li>
          } @empty {
            <li class="text-body text-muted-foreground">Sin comunas: el riesgo no se calcula.</li>
          }
        </ul>
        <app-field label="Sumar una comuna" for="pa-commune" hint="Escribe un lugar de la comuna (por ejemplo, la zona rural donde arde): ese es el punto del pronóstico.">
          <app-autocomplete inputId="pa-commune" placeholder="Lugar o dirección" [value]="$query()" [options]="$options()" [searching]="$searching()" (valueChange)="$query.set($event)" (picked)="addCommune($event)" />
        </app-field>

        <p class="text-body font-bold">Compañías forestales</p>
        <p class="text-caption text-muted-foreground">Reciben la guardia preventiva y el pedido de disponibilidad.</p>
        <div class="grid grid-cols-2 gap-x-2">
          @for (company of $companies(); track company.id) {
            <app-checkbox [checked]="form.wildlandCompanyIds.includes(company.id)" (checkedChange)="toggleCompany(company.id, $event)">{{ company.number }}.ª Compañía</app-checkbox>
          }
        </div>

        <p class="text-body font-bold">Guardia preventiva</p>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Desde" for="pa-from"><input app-input mono id="pa-from" type="time" [value]="form.guardFrom" (input)="patch({ guardFrom: $any($event.target).value })" /></app-field>
          <app-field label="Hasta" for="pa-to"><input app-input mono id="pa-to" type="time" [value]="form.guardTo" (input)="patch({ guardTo: $any($event.target).value })" /></app-field>
          <app-field label="Mínimo por compañía" for="pa-min"><input app-input mono id="pa-min" type="number" inputmode="numeric" [value]="form.minimumPerCompany" (input)="patch({ minimumPerCompany: $any($event.target).value })" /></app-field>
        </div>

        <p class="text-body font-bold">Focos de calor satelitales (NASA FIRMS)</p>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Focos de calor" [checked]="form.hotspotsEnabled" (changed)="patch({ hotspotsEnabled: $event })" />
          Prealerta en la central si un foco cae cerca de una zona de interfaz o de un cuartel
        </div>
        <div class="grid grid-cols-2 gap-2">
          <app-field label="Distancia (km, de 1 a 10)" for="pa-distance">
            <input app-input mono id="pa-distance" type="number" inputmode="decimal" min="1" max="10" step="0.5" [value]="form.distanceKm" (input)="patch({ distanceKm: $any($event.target).value })" />
          </app-field>
          <app-field label="Push a la comandancia" for="pa-push">
            <select app-select id="pa-push" [value]="form.commandPushFrom" (change)="patch({ commandPushFrom: $any($event.target).value })">
              @for (option of pushOptions; track option.value) {
                <option [value]="option.value">{{ option.label }}</option>
              }
            </select>
          </app-field>
        </div>
        <app-field label="Clave sugerida al crear la emergencia desde un foco" for="pa-type">
          <select app-select id="pa-type" [value]="form.suggestedIncidentTypeId" (change)="patch({ suggestedIncidentTypeId: $any($event.target).value })">
            <option value="">Sin clave sugerida</option>
            @for (type of $types(); track type.id) {
              <option [value]="type.id">{{ type.code }} · {{ type.name }}</option>
            }
          </select>
        </app-field>
        <app-field label="Teléfono de CONAF" for="pa-conaf" hint="Para «Llamar a CONAF» en la prealerta. La comuna puede tener uno propio.">
          <input app-input id="pa-conaf" type="tel" inputmode="tel" autocomplete="off" enterkeyhint="done" [value]="form.conafPhone" (input)="patch({ conafPhone: $any($event.target).value })" />
        </app-field>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save()">
          <app-icon name="save" [size]="20" />Guardar la prealerta
        </button>
      </section>

      <app-point-picker-sheet
        [open]="$moving() !== null"
        [point]="$moving() !== null ? form.communes[$moving()!]?.point ?? null : null"
        [label]="'Punto del pronóstico' + ($moving() !== null ? ' · ' + (form.communes[$moving()!]?.name ?? '') : '')"
        (picked)="movePoint($event)"
        (dismiss)="$moving.set(null)" />
    }
  `,
})
export class PrealertSettingsComponent {
  readonly #api = inject(WildfirePrealertApi);
  readonly #calls = inject(NewCallApi);
  readonly #toast = inject(ToastService);

  /** Cerca de dónde buscar lugares (el centro del cuerpo). */
  readonly near = input<MapPoint | null>(null);

  protected readonly levelOptions = [
    { value: 'EXTREME' as const, label: 'Extremo (3 de 3)' },
    { value: 'HIGH' as const, label: 'Alto (2 de 3)' },
  ];
  protected readonly pushOptions = (Object.keys(PUSH_FROM_LABELS) as HotspotPushFrom[]).map((value) => ({ value, label: PUSH_FROM_LABELS[value] }));
  protected readonly settings = signal<PrealertSettings | null>(null);
  protected readonly $form = signal<Form | null>(null);
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $moving = signal<number | null>(null);
  protected readonly $companies = toSignal(this.#calls.companies().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly $types = toSignal(this.#calls.incidentTypes().pipe(catchError(() => of([]))), { initialValue: [] });

  // ---------- Sumar una comuna con un lugar ----------
  protected readonly $query = signal('');
  protected readonly $searching = signal(false);
  readonly #candidates = signal<readonly AddressCandidate[]>([]);
  protected readonly $options = computed<AutocompleteOption[]>(() =>
    this.#candidates()
      .filter((c) => c.communeId)
      .map((c) => ({ id: c.id, label: c.label, tag: c.communeName })),
  );

  constructor() {
    this.#load();
    toObservable(this.$query)
      .pipe(
        debounceTime(250),
        map((q) => q.trim()),
        distinctUntilChanged(),
        switchMap((q) => {
          if (q.length < 3) return of([]);
          this.$searching.set(true);
          return this.#calls.autocomplete(q, this.near() ?? undefined).pipe(
            map((result) => result.results),
            catchError(() => of([])),
            finalize(() => this.$searching.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((results) => this.#candidates.set(results));
  }

  protected patch(change: Partial<Form>) {
    this.$form.update((form) => form && { ...form, ...change });
    this.$error.set(null);
  }

  protected patchCommune(index: number, conafPhone: string) {
    this.$form.update((form) => form && { ...form, communes: form.communes.map((c, i) => (i === index ? { ...c, conafPhone } : c)) });
  }

  protected removeCommune(index: number) {
    this.$form.update((form) => form && { ...form, communes: form.communes.filter((_, i) => i !== index) });
  }

  protected movePoint(point: MapPoint) {
    const index = this.$moving();
    this.$moving.set(null);
    if (index === null) return;
    this.$form.update((form) => form && { ...form, communes: form.communes.map((c, i) => (i === index ? { ...c, point } : c)) });
  }

  protected addCommune(option: AutocompleteOption) {
    const candidate = this.#candidates().find((c) => c.id === option.id);
    this.$query.set('');
    if (!candidate?.communeId) return;
    const add = (location: MapPoint) =>
      this.$form.update((form) => {
        if (!form) return form;
        if (form.communes.some((c) => c.communeId === candidate.communeId)) {
          this.#toast.show(`${candidate.communeName ?? 'Esa comuna'} ya está vigilada. Usa «Mover el punto».`, 'warning');
          return form;
        }
        return { ...form, communes: [...form.communes, { communeId: candidate.communeId!, name: candidate.communeName ?? candidate.label, point: location, conafPhone: '', fromStations: false }] };
      });
    if (candidate.location) return add(candidate.location);
    this.#calls.place(candidate.id).subscribe({
      next: (place) => (place.location ? add(place.location) : this.#toast.show('Ese lugar no tiene un punto en el mapa. Elige otro.', 'warning')),
      error: () => this.#toast.show('No se pudo ubicar ese lugar. Intenta de nuevo.', 'error'),
    });
  }

  protected toggleCompany(id: string, on: boolean) {
    this.$form.update((form) => form && { ...form, wildlandCompanyIds: on ? [...form.wildlandCompanyIds, id] : form.wildlandCompanyIds.filter((c) => c !== id) });
  }

  protected save() {
    const form = this.$form();
    const settings = this.settings();
    if (!form || !settings || this.$busy()) return;
    const distanceKm = Number(form.distanceKm.replace(',', '.'));
    const minimum = Number(form.minimumPerCompany);
    if (!Number.isFinite(distanceKm) || distanceKm < 1 || distanceKm > 10) return this.$error.set('La distancia de los focos va de 1 a 10 km.');
    if (!Number.isInteger(minimum) || minimum < 1) return this.$error.set('El mínimo por compañía tiene que ser 1 o más.');
    if (!form.guardFrom || !form.guardTo) return this.$error.set('Escribe las horas de la guardia preventiva.');
    this.$busy.set(true);
    this.#api
      .saveSettings({
        riskEnabled: form.riskEnabled,
        alertFromLevel: form.alertFromLevel,
        communes: form.communes.map((c) => ({ communeId: c.communeId, point: { lat: c.point.lat, lng: c.point.lng }, conafPhone: c.conafPhone.trim() || null })),
        wildlandCompanyIds: [...form.wildlandCompanyIds],
        guard: { from: form.guardFrom, to: form.guardTo, minimumPerCompany: minimum },
        hotspots: { enabled: form.hotspotsEnabled, distanceM: Math.round(distanceKm * 1000), commandPushFrom: form.commandPushFrom },
        suggestedIncidentTypeId: form.suggestedIncidentTypeId || null,
        conafPhone: form.conafPhone.trim() || null,
        version: settings.version,
      })
      .pipe(finalize(() => this.$busy.set(false)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show('Prealerta guardada.', 'success');
        },
        error: (error: unknown) => {
          this.#toast.show(prealertErrorText(error), 'error');
          if (errorCode(error) === 'STALE_PREALERT_SETTINGS') this.#load();
        },
      });
  }

  #load() {
    this.#api.settings().subscribe({ next: (settings) => this.#apply(settings), error: () => this.settings.set(null) });
  }

  #apply(settings: PrealertSettings) {
    this.settings.set(settings);
    this.$form.set({
      riskEnabled: settings.riskEnabled,
      alertFromLevel: settings.alertFromLevel === 'HIGH' ? 'HIGH' : 'EXTREME',
      communes: settings.communes.map((c) => ({ communeId: c.communeId, name: c.name, point: { lat: c.point.lat, lng: c.point.lng }, conafPhone: c.conafPhone ?? '', fromStations: c.fromStations })),
      wildlandCompanyIds: [...settings.wildlandCompanyIds],
      guardFrom: settings.guard.from.slice(0, 5),
      guardTo: settings.guard.to.slice(0, 5),
      minimumPerCompany: String(settings.guard.minimumPerCompany),
      hotspotsEnabled: settings.hotspots.enabled,
      distanceKm: String(settings.hotspots.distanceM / 1000),
      commandPushFrom: settings.hotspots.commandPushFrom,
      suggestedIncidentTypeId: settings.suggestedIncidentTypeId ?? '',
      conafPhone: settings.conafPhone ?? '',
    });
  }
}
