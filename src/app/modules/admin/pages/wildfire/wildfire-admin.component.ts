import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { ThemeService } from 'src/app/core/services/theme.service';
import { readApiError } from 'src/app/core/utils';
import { WATER_SOURCE_KIND_LABELS, WaterSourceKind } from 'src/app/shared/tactical-map';
import { WaterSource, WildfireApi, wildfireErrorText, WildfireSettings } from 'src/app/shared/wildfire';
import { environment } from 'src/environments/environment';
import { PrealertSettingsComponent } from './prealert-settings.component';
import { WildfireCostsSettingsComponent } from './wildfire-costs-settings.component';
import {
  ButtonComponent,
  CheckboxComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  MapComponent,
  MapPoint,
  MapShape,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

interface SourceForm { name: string; kind: WaterSourceKind; capacity: string; access: string; helicopter: boolean; point: MapPoint | null }
interface SettingsForm {
  windRotationDegrees: string;
  windSpeedIncreaseKmh: string;
  gustThresholdKmh: string;
  thirtyRuleEnabled: boolean;
  riskDistanceM: string;
  windRiskDistanceM: string;
  fieldWindPriorityMinutes: string;
  perimeterStaleMinutes: string;
  dropNoEntryRadiusM: string;
  dropNoEntryMinutes: string;
  crews: boolean;
  dispatchers: boolean;
  commandOfficers: boolean;
}

/**
 * Administración › «Modo forestal» (T-134 · contrato 52): las fuentes de agua permanentes del cuerpo (tranques,
 * piscinas, estanques, ríos, grifos rurales y puntos de carga del helicóptero), que se ven en todo incendio forestal a
 * menos de 30 km, y los ajustes de las alertas (con `tenant-settings:manage`). Quien maneja los grifos también carga las
 * fuentes.
 */
@Component({
  selector: 'app-wildfire-admin',
  imports: [
    PrealertSettingsComponent,
    WildfireCostsSettingsComponent,
    ButtonComponent,
    CheckboxComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    HeadingComponent,
    IconComponent,
    InputComponent,
    MapComponent,
    NoticeComponent,
    SectionLabelComponent,
    SelectComponent,
    ToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[2fr_1fr]' },
  template: `
    <div class="col-span-full flex flex-wrap items-center gap-3">
      <h1 app-heading class="grow">Modo forestal</h1>
      <button app-button type="button" (click)="open(null)">
        <app-icon name="plus" [size]="20" />
        Nueva fuente de agua
      </button>
    </div>

    <div class="flex flex-col gap-3">
      <app-section-label>Fuentes de agua permanentes</app-section-label>
      <app-map class="rounded-card border-border h-80 border" label="Fuentes de agua del cuerpo" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="$center()" [focus]="$center()" [zoom]="13" [shapes]="$shapes()" [fit]="false" (shapeClick)="openById($event)" />
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      <ul class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border">
        @for (source of $sources(); track source.id; let first = $first) {
          <li class="flex flex-wrap items-center gap-2 px-4 py-2" [class.border-t]="!first" [class.border-border]="!first" [class.opacity-60]="source.archived">
            <span class="flex min-w-0 grow flex-col">
              <b class="text-body">{{ source.name }}{{ source.archived ? ' (archivada)' : '' }}</b>
              <span class="text-caption text-muted-foreground">{{ kind(source.kind) }}{{ source.capacityM3 ? ' · ' + source.capacityM3 + ' m³' : '' }}{{ source.accessNotes ? ' · ' + source.accessNotes : '' }}</span>
            </span>
            @if (source.helicopterLoading) {
              <app-chip variant="info"><app-icon name="plane" [size]="14" />Carga de helicóptero</app-chip>
            }
            @if (!source.archived) {
              <button app-button type="button" variant="text" (click)="open(source)">Editar</button>
            }
            <button app-button type="button" variant="text" [loading]="$busy() === source.id" (click)="archive(source)">{{ source.archived ? 'Restaurar' : 'Archivar' }}</button>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground px-4 py-3">Sin fuentes. Agrega tranques, piscinas y puntos de carga del helicóptero de tu comuna.</li>
        }
      </ul>
    </div>

    @if ($canSettings() && $settings(); as settings) {
      @let form = $form();
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="wildfire-settings">
        <app-section-label id="wildfire-settings">Alertas</app-section-label>
        @if (!settings.weatherServiceEnabled) {
          <app-notice variant="warning" icon="wind">Sin servicio del clima: el viento se informa a mano.</app-notice>
        }
        <p class="text-body font-bold">Aviso de cambio de viento</p>
        <div class="grid grid-cols-3 gap-2">
          <app-field label="Rotación (°)" for="ws-rotation"><input app-input mono id="ws-rotation" type="number" inputmode="numeric" [value]="form.windRotationDegrees" (input)="patch({ windRotationDegrees: $any($event.target).value })" /></app-field>
          <app-field label="Sube (km/h)" for="ws-speed"><input app-input mono id="ws-speed" type="number" inputmode="numeric" [value]="form.windSpeedIncreaseKmh" (input)="patch({ windSpeedIncreaseKmh: $any($event.target).value })" /></app-field>
          <app-field label="Ráfagas (km/h)" for="ws-gust"><input app-input mono id="ws-gust" type="number" inputmode="numeric" [value]="form.gustThresholdKmh" (input)="patch({ gustThresholdKmh: $any($event.target).value })" /></app-field>
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Regla 30-30-30" [checked]="form.thirtyRuleEnabled" (changed)="patch({ thirtyRuleEnabled: $event })" />
          Regla 30-30-30 (más de 30 °C, menos de 30 % de humedad, viento sobre 30 km/h)
        </div>
        <p class="text-body font-bold">Rutas de escape y zonas seguras en riesgo</p>
        <div class="grid grid-cols-2 gap-2">
          <app-field label="Del fuego (m)" for="ws-risk"><input app-input mono id="ws-risk" type="number" inputmode="numeric" [value]="form.riskDistanceM" (input)="patch({ riskDistanceM: $any($event.target).value })" /></app-field>
          <app-field label="Con viento hacia ellas (m)" for="ws-wind-risk"><input app-input mono id="ws-wind-risk" type="number" inputmode="numeric" [value]="form.windRiskDistanceM" (input)="patch({ windRiskDistanceM: $any($event.target).value })" /></app-field>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <app-field label="Viento de terreno manda (min)" for="ws-field"><input app-input mono id="ws-field" type="number" inputmode="numeric" [value]="form.fieldWindPriorityMinutes" (input)="patch({ fieldWindPriorityMinutes: $any($event.target).value })" /></app-field>
          <app-field label="Perímetro sin actualizar (min)" for="ws-stale"><input app-input mono id="ws-stale" type="number" inputmode="numeric" [value]="form.perimeterStaleMinutes" (input)="patch({ perimeterStaleMinutes: $any($event.target).value })" /></app-field>
          <app-field label="No ingreso por descarga (m)" for="ws-drop-r"><input app-input mono id="ws-drop-r" type="number" inputmode="numeric" [value]="form.dropNoEntryRadiusM" (input)="patch({ dropNoEntryRadiusM: $any($event.target).value })" /></app-field>
          <app-field label="Por cuántos minutos" for="ws-drop-m"><input app-input mono id="ws-drop-m" type="number" inputmode="numeric" [value]="form.dropNoEntryMinutes" (input)="patch({ dropNoEntryMinutes: $any($event.target).value })" /></app-field>
        </div>
        <p class="text-body font-bold">El push de alerta llega a</p>
        <p class="text-caption text-muted-foreground">El oficial a cargo siempre lo recibe.</p>
        <app-checkbox [checked]="form.commandOfficers" (checkedChange)="patch({ commandOfficers: $event })">Los oficiales de la emergencia</app-checkbox>
        <app-checkbox [checked]="form.crews" (checkedChange)="patch({ crews: $event })">Las tripulaciones que no han vuelto al cuartel</app-checkbox>
        <app-checkbox [checked]="form.dispatchers" (checkedChange)="patch({ dispatchers: $event })">La central</app-checkbox>
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy() === 'settings'" (click)="saveSettings(settings)">
          <app-icon name="save" [size]="20" />
          Guardar alertas
        </button>
      </section>
    }

    <!-- T-137 · contrato 55: comunas vigiladas, guardia preventiva, focos de calor y CONAF. -->
    @if ($canSettings()) {
      <app-prealert-settings class="@5xl:col-start-2" [near]="$center()" />
      <!-- T-138 · contrato 56: las tarifas del informe del incendio. -->
      <app-wildfire-costs-settings class="@5xl:col-start-2" />
    }

    <app-form-sheet [open]="!!$source()" [title]="$editing() ? 'Editar fuente de agua' : 'Nueva fuente de agua'" [autofocus]="false" (dismiss)="$source.set(null)">
      @if ($source(); as form) {
        <form id="source-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); saveSource()">
          <app-field label="Nombre" for="source-name" hint="Por ejemplo: Tranque Los Maitenes.">
            <input app-input id="source-name" maxlength="80" autocomplete="off" [value]="form.name" (input)="patchSource({ name: $any($event.target).value })" />
          </app-field>
          <div class="grid grid-cols-2 gap-3">
            <app-field label="Tipo" for="source-kind">
              <select app-select id="source-kind" (change)="patchSource({ kind: $any($event.target).value })">
                @for (option of kinds; track option.value) {
                  <option [value]="option.value" [selected]="form.kind === option.value">{{ option.label }}</option>
                }
              </select>
            </app-field>
            <app-field label="Capacidad (m³, opcional)" for="source-capacity">
              <input app-input mono id="source-capacity" type="number" inputmode="numeric" min="0" [value]="form.capacity" (input)="patchSource({ capacity: $any($event.target).value })" />
            </app-field>
          </div>
          <app-field label="Acceso (opcional)" for="source-access" hint="Por ejemplo: portón con candado, pedir llave al cuidador.">
            <input app-input id="source-access" maxlength="200" autocomplete="off" [value]="form.access" (input)="patchSource({ access: $any($event.target).value })" />
          </app-field>
          <app-checkbox [checked]="form.helicopter" (checkedChange)="patchSource({ helicopter: $event })">Sirve para cargar el helicóptero</app-checkbox>
          <span class="text-body font-bold">Ubicación{{ form.point ? '' : ': toca el mapa' }}</span>
          <app-map [fullscreen]="false" class="rounded-card border-border h-64 border" label="Toca dónde está la fuente" [tilesUrl]="tilesUrl" [dark]="$dark()" [center]="form.point ?? $center()" [zoom]="14" [fit]="false" [pickable]="true" [shapes]="$pickShapes()" (pick)="patchSource({ point: $event })" />
          @if ($sheetError(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$source.set(null)">Volver</button>
        <button app-button type="submit" form="source-form" [loading]="$busy() === 'source'">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class WildfireAdminComponent {
  readonly #api = inject(WildfireApi);
  readonly #toast = inject(ToastService);
  readonly #theme = inject(ThemeService);

  protected readonly tilesUrl = environment.mapTilesUrl;
  protected readonly kinds = (Object.keys(WATER_SOURCE_KIND_LABELS) as WaterSourceKind[]).map((value) => ({ value, label: WATER_SOURCE_KIND_LABELS[value] }));
  protected readonly $dark = computed(() => this.#theme.$resolvedMode() === 'dark');
  readonly #access = inject(AccessService);
  protected readonly $canSettings = computed(() => this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE));
  protected readonly $sources = signal<readonly WaterSource[]>([]);
  protected readonly $settings = signal<WildfireSettings | null>(null);
  protected readonly $form = signal<SettingsForm>(blankSettings());
  protected readonly $error = signal<string | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $source = signal<SourceForm | null>(null);
  protected readonly $editing = signal<WaterSource | null>(null);
  protected readonly $center = computed<MapPoint>(() => {
    const first = this.$sources().find((s) => !s.archived);
    return first ? { lng: first.point.coordinates[0], lat: first.point.coordinates[1] } : environment.mapDefaultCenter;
  });
  protected readonly $shapes = computed<MapShape[]>(() =>
    this.$sources()
      .filter((s) => !s.archived)
      .map((s) => ({ id: s.id, geometry: { type: 'Point', point: { lng: s.point.coordinates[0], lat: s.point.coordinates[1] } }, tone: 'info', symbol: 'WATER_SOURCE', label: s.name })),
  );
  protected readonly $pickShapes = computed<MapShape[]>(() => {
    const point = this.$source()?.point;
    return point ? [{ id: 'new', geometry: { type: 'Point', point }, tone: 'info', symbol: 'WATER_SOURCE', label: this.$source()?.name || 'Fuente de agua' }] : [];
  });

  constructor() {
    this.#load();
    if (this.#access.can(PERMISSIONS.TENANT_SETTINGS.MANAGE)) this.#api.settings().subscribe({ next: (s) => this.#apply(s), error: (e) => this.#fail(e) });
  }

  protected openById(id: string) {
    const source = this.$sources().find((s) => s.id === id);
    if (source) this.open(source);
  }

  protected open(source: WaterSource | null) {
    this.$editing.set(source);
    this.$sheetError.set(null);
    this.$source.set(
      source
        ? { name: source.name, kind: source.kind, capacity: source.capacityM3 ? String(source.capacityM3) : '', access: source.accessNotes ?? '', helicopter: source.helicopterLoading, point: { lng: source.point.coordinates[0], lat: source.point.coordinates[1] } }
        : { name: '', kind: 'RESERVOIR', capacity: '', access: '', helicopter: false, point: null },
    );
  }

  protected patchSource(change: Partial<SourceForm>) {
    this.$source.update((form) => (form ? { ...form, ...change } : form));
  }

  protected saveSource() {
    const form = this.$source();
    if (!form) return;
    if (!form.name.trim()) return this.$sheetError.set('Escribe el nombre.');
    if (!form.point) return this.$sheetError.set('Toca el mapa donde está la fuente.');
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      capacityM3: form.capacity.trim() ? Number(form.capacity) : null,
      accessNotes: form.access.trim() || null,
      helicopterLoading: form.helicopter,
      latitude: form.point.lat,
      longitude: form.point.lng,
    };
    const editing = this.$editing();
    this.#run('source', editing ? this.#api.updateWaterSource(editing.id, { ...body, version: editing.version }) : this.#api.createWaterSource(body), `«${body.name}» guardada.`, () => this.$source.set(null));
  }

  protected archive(source: WaterSource) {
    this.#run(source.id, this.#api.archiveWaterSource(source.id, !source.archived), source.archived ? `«${source.name}» volvió.` : `«${source.name}» quedó archivada.`);
  }

  protected patch(change: Partial<SettingsForm>) {
    this.$form.update((form) => ({ ...form, ...change }));
  }

  protected saveSettings(settings: WildfireSettings) {
    const f = this.$form();
    const n = (value: string) => Math.max(0, Math.round(Number(value) || 0));
    const recipients = [...(f.commandOfficers ? (['COMMAND_OFFICERS'] as const) : []), ...(f.crews ? (['CREWS'] as const) : []), ...(f.dispatchers ? (['DISPATCHERS'] as const) : [])];
    this.$busy.set('settings');
    this.#api
      .saveSettings({
        version: settings.version,
        windRotationDegrees: n(f.windRotationDegrees),
        windSpeedIncreaseKmh: n(f.windSpeedIncreaseKmh),
        gustThresholdKmh: n(f.gustThresholdKmh),
        thirtyRuleEnabled: f.thirtyRuleEnabled,
        riskDistanceM: n(f.riskDistanceM),
        windRiskDistanceM: n(f.windRiskDistanceM),
        fieldWindPriorityMinutes: n(f.fieldWindPriorityMinutes),
        perimeterStaleMinutes: n(f.perimeterStaleMinutes),
        dropNoEntryRadiusM: n(f.dropNoEntryRadiusM),
        dropNoEntryMinutes: n(f.dropNoEntryMinutes),
        alertPushRecipients: [...recipients],
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (saved) => {
          this.#apply(saved);
          this.#toast.show('Alertas guardadas.', 'success');
        },
        error: (error) => {
          const { code, status } = readApiError(error);
          this.#toast.show(wildfireErrorText(code, status), 'error');
          if (code === 'STALE_WILDFIRE_SETTINGS') this.#api.settings().subscribe({ next: (s) => this.#apply(s) });
        },
      });
  }

  #run(key: string, request: Observable<unknown>, success: string, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$sheetError.set(null);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.#toast.show(success, 'success');
        done?.();
        this.#load();
      },
      error: (error) => {
        const { code, status } = readApiError(error);
        const text = wildfireErrorText(code, status);
        if (done) this.$sheetError.set(text);
        else this.#toast.show(text, 'error');
      },
    });
  }

  #load() {
    this.#api.waterSources(true).subscribe({ next: (list) => this.$sources.set([...list].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'es'))), error: (e) => this.#fail(e) });
  }

  #apply(s: WildfireSettings) {
    this.$settings.set(s);
    this.$form.set({
      windRotationDegrees: String(s.windRotationDegrees),
      windSpeedIncreaseKmh: String(s.windSpeedIncreaseKmh),
      gustThresholdKmh: String(s.gustThresholdKmh),
      thirtyRuleEnabled: s.thirtyRuleEnabled,
      riskDistanceM: String(s.riskDistanceM),
      windRiskDistanceM: String(s.windRiskDistanceM),
      fieldWindPriorityMinutes: String(s.fieldWindPriorityMinutes),
      perimeterStaleMinutes: String(s.perimeterStaleMinutes),
      dropNoEntryRadiusM: String(s.dropNoEntryRadiusM),
      dropNoEntryMinutes: String(s.dropNoEntryMinutes),
      commandOfficers: s.alertPushRecipients.includes('COMMAND_OFFICERS'),
      crews: s.alertPushRecipients.includes('CREWS'),
      dispatchers: s.alertPushRecipients.includes('DISPATCHERS'),
    });
  }

  #fail(error: unknown) {
    const { code, status } = readApiError(error);
    this.$error.set(wildfireErrorText(code, status));
  }

  protected kind = (kind: WaterSourceKind) => WATER_SOURCE_KIND_LABELS[kind];
}

function blankSettings(): SettingsForm {
  return {
    windRotationDegrees: '45',
    windSpeedIncreaseKmh: '15',
    gustThresholdKmh: '40',
    thirtyRuleEnabled: true,
    riskDistanceM: '300',
    windRiskDistanceM: '1000',
    fieldWindPriorityMinutes: '30',
    perimeterStaleMinutes: '60',
    dropNoEntryRadiusM: '100',
    dropNoEntryMinutes: '10',
    commandOfficers: true,
    crews: true,
    dispatchers: false,
  };
}
