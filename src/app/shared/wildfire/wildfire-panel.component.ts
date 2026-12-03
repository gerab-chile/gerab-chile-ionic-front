import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { finalize, Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  StatComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';
import { compassText, fromGeoJson } from '../tactical-map/tactical-map';
import {
  AIR_AGENCY_LABELS,
  AIR_KIND_LABELS,
  AirAsset,
  AirAssetAgency,
  AirAssetKind,
  ALERT_KIND_LABELS,
  growthText,
  hectaresText,
  LACES_LABELS,
  PerimeterVersion,
  weatherLine,
  WildfireAlert,
  wildfireErrorText,
} from './wildfire';
import { WildfireApi } from './wildfire.api';
import { WildfireStore } from './wildfire.store';

/**
 * El panel del modo forestal (T-134 · contrato 52) para la central, el oficial y la tablet de mando: el interruptor
 * «Modo forestal», las alertas con «Visto», el viento vigente (terreno o servicio del clima) con temperatura, humedad y
 * las próximas 6 horas, las hectáreas y su crecimiento con la línea de tiempo del perímetro, lo que falta del protocolo
 * LACES, la evacuación y los medios aéreos. Usa el `WildfireStore` de la pantalla. Con `editable` en false solo se lee.
 */
@Component({
  selector: 'app-wildfire-panel',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, StatComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let wildfire = store.$wildfire();
    <div class="flex items-center gap-3">
      <app-icon name="flame" [size]="22" [class]="store.$active() ? 'text-accent' : 'text-muted-foreground'" />
      <span class="flex grow flex-col">
        <b class="text-body">Modo forestal</b>
        <span class="text-caption text-muted-foreground">{{ modeText() }}</span>
      </span>
      @if ($editable() && wildfire && !wildfire.frozen) {
        <app-toggle ariaLabel="Modo forestal" [checked]="store.$active()" [disabled]="$busy() === 'mode'" (changed)="setMode($event)" />
      }
    </div>

    @if (wildfire && store.$active()) {
      @for (alert of $alerts(); track alert.id) {
        <app-notice [variant]="alert.acknowledgedByMe ? 'info' : 'critical'" [icon]="alert.kind === 'SAFETY_AT_RISK' ? 'shield-check' : 'wind'" [title]="alertTitle(alert)">
          <span class="flex flex-wrap items-center gap-2">
            <span class="grow">{{ alert.text }}</span>
            @if (!alert.acknowledgedByMe) {
              <button app-button type="button" variant="outline" [loading]="$busy() === alert.id" (click)="acknowledge(alert)">
                <app-icon name="check" [size]="18" />
                Visto
              </button>
            }
          </span>
        </app-notice>
      }

      <app-section-label>Viento y clima</app-section-label>
      @if (wildfire.weather.status !== 'OK') {
        <app-notice variant="warning" icon="wind">Sin datos del servicio del clima. Informa el viento a mano en el mapa.</app-notice>
      }
      @if (wildfire.weather.effective; as wind) {
        <p class="text-body-lg"><b>{{ weather(wind) }}</b></p>
        <p class="text-caption text-muted-foreground">{{ wind.source === 'FIELD' ? 'Informado en terreno' : 'Servicio del clima' }} · {{ clock(wind.observedAt) }}</p>
      } @else {
        <p class="text-body text-muted-foreground">Viento sin informar.</p>
      }
      @if (wildfire.weather.field && wildfire.weather.forecast && wildfire.weather.effective?.source === 'FIELD') {
        <p class="text-caption text-muted-foreground">Servicio del clima: {{ weather(wildfire.weather.forecast) }}</p>
      }
      @if (wildfire.weather.nextHours.length) {
        <ul class="text-caption grid grid-cols-3 gap-1.5 @md:grid-cols-6" aria-label="Próximas horas">
          @for (hour of wildfire.weather.nextHours; track hour.at) {
            <li class="bg-muted rounded-tile flex flex-col items-center px-2 py-1.5">
              <span class="font-mono">{{ clock(hour.at) }}</span>
              <b>{{ compass(hour.fromDegrees) }} {{ hour.speedKmh }}</b>
              <span class="text-muted-foreground">{{ hour.gustKmh ? 'ráf. ' + hour.gustKmh : '' }}{{ hour.humidityPct !== null ? ' · ' + hour.humidityPct + ' %' : '' }}</span>
            </li>
          }
        </ul>
      }
      @if (wildfire.weather.attribution) {
        <a class="text-caption text-muted-foreground underline" href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">{{ wildfire.weather.attribution }}</a>
      }

      <app-section-label>Superficie</app-section-label>
      @if (wildfire.perimeter; as perimeter) {
        <div class="flex flex-wrap items-end gap-3">
          <app-stat label="Afectadas" [value]="hectares(perimeter.hectares)" tone="accent" />
          <span class="text-body text-muted-foreground grow">{{ growth(perimeter.growthLastHour) }}</span>
          <button app-button type="button" variant="text" [loading]="$busy() === 'history'" (click)="toggleHistory()">
            <app-icon name="clock" [size]="18" />
            {{ $history() ? 'Ocultar historia' : 'Ver cómo creció' }}
          </button>
        </div>
        @if (perimeter.stale) {
          <app-notice variant="warning" icon="clock">Perímetro sin actualizar hace {{ perimeter.minutesSinceUpdate }} min.</app-notice>
        }
        @if ($history(); as history) {
          @if (history.length > 1) {
            <app-field [label]="'Perímetro de las ' + clock(history[$step()].savedAt) + ' · ' + hectares(history[$step()].hectares)" for="wildfire-history">
              <input id="wildfire-history" type="range" class="accent-primary w-full" min="0" [max]="history.length - 1" [value]="$step()" (input)="preview(history, +$any($event.target).value)" />
            </app-field>
            <p class="text-caption text-muted-foreground">Se ve punteado en el mapa. Al final, el perímetro actual.</p>
          } @else {
            <p class="text-caption text-muted-foreground">Todavía hay una sola versión del perímetro.</p>
          }
        }
      } @else {
        <p class="text-body text-muted-foreground">Sin perímetro. Dibújalo en el mapa con «Perímetro».</p>
      }

      <app-section-label>Seguridad del personal</app-section-label>
      @if (wildfire.laces.missing.length) {
        <div class="flex flex-wrap gap-2">
          @for (item of wildfire.laces.missing; track item) {
            <app-chip variant="warning"><app-icon name="triangle-alert" [size]="14" />{{ laces(item) }}</app-chip>
          }
        </div>
      }
      <p class="text-caption text-muted-foreground">{{ wildfire.laces.lookouts }} vigías · {{ wildfire.laces.escapeRoutes }} rutas de escape · {{ wildfire.laces.safetyZones }} zonas seguras</p>

      <app-section-label>Evacuación</app-section-label>
      @let e = wildfire.evacuation;
      @if (e.pending + e.inProgress + e.done) {
        <div class="flex flex-wrap gap-2">
          <app-chip variant="warning"><app-icon name="circle-alert" [size]="14" />{{ e.pending }} por evacuar</app-chip>
          <app-chip variant="info"><app-icon name="hourglass" [size]="14" />{{ e.inProgress }} en curso</app-chip>
          <app-chip variant="success"><app-icon name="circle-check" [size]="14" />{{ e.done }} evacuadas</app-chip>
        </div>
        <p class="text-caption text-muted-foreground">{{ e.homes }} viviendas · {{ e.refusing }} no quieren salir · {{ e.needsHelp }} necesitan ayuda</p>
      } @else {
        <p class="text-body text-muted-foreground">Sin zonas de evacuación.</p>
      }

      <div class="flex items-center gap-2">
        <app-section-label class="grow">Medios aéreos</app-section-label>
        @if ($editable() && !wildfire.frozen) {
          <button app-button type="button" variant="text" (click)="openAir()">
            <app-icon name="plus" [size]="18" />
            Agregar
          </button>
        }
      </div>
      <ul class="flex flex-col gap-1.5">
        @for (asset of wildfire.airAssets; track asset.id) {
          <li class="text-body flex min-h-10 flex-wrap items-center gap-2" [class.opacity-60]="!!asset.releasedAt">
            <app-icon name="plane" [size]="18" class="text-muted-foreground" />
            <span class="grow"><b>{{ air(asset.kind) }} {{ asset.callSign }}</b> · {{ asset.agencyName || agency(asset.agency) }} · {{ asset.drops }} {{ asset.drops === 1 ? 'descarga' : 'descargas' }}</span>
            <span class="text-caption text-muted-foreground">{{ asset.releasedAt ? 'se retiró ' + clock(asset.releasedAt) : 'llegó ' + clock(asset.arrivedAt) }}</span>
            @if ($editable() && !asset.releasedAt && !wildfire.frozen) {
              <button app-button type="button" variant="text" [loading]="$busy() === asset.id" (click)="release(asset)">Se retiró</button>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Sin medios aéreos.</li>
        }
      </ul>
    } @else if (!wildfire) {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }

    <app-form-sheet [open]="$airOpen()" title="Medio aéreo" description="Helicóptero o avión que trabaja en el incendio." (dismiss)="$airOpen.set(false)">
      <form id="air-form" class="grid gap-3 @md:grid-cols-2" novalidate (submit)="$event.preventDefault(); saveAir()">
        <app-field label="Sigla o matrícula" for="air-callsign">
          <input app-input mono id="air-callsign" maxlength="20" autocomplete="off" enterkeyhint="done" [value]="$callSign()" (input)="$callSign.set($any($event.target).value)" />
        </app-field>
        <app-field label="Tipo" for="air-kind">
          <select app-select id="air-kind" (change)="$kind.set($any($event.target).value)">
            <option value="HELICOPTER" [selected]="$kind() === 'HELICOPTER'">Helicóptero</option>
            <option value="AIRPLANE" [selected]="$kind() === 'AIRPLANE'">Avión</option>
          </select>
        </app-field>
        <app-field label="Institución" for="air-agency">
          <select app-select id="air-agency" (change)="$agency.set($any($event.target).value)">
            @for (option of agencies; track option.value) {
              <option [value]="option.value" [selected]="$agency() === option.value">{{ option.label }}</option>
            }
          </select>
        </app-field>
        @if ($agency() === 'OTHER' || $agency() === 'PRIVATE') {
          <app-field label="Nombre (opcional)" for="air-agency-name">
            <input app-input id="air-agency-name" maxlength="80" autocomplete="off" [value]="$agencyName()" (input)="$agencyName.set($any($event.target).value)" />
          </app-field>
        }
        @if ($error(); as error) {
          <app-notice class="@md:col-span-2" variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$airOpen.set(false)">Volver</button>
        <button app-button type="submit" form="air-form" [loading]="$busy() === 'air'">Agregar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class WildfirePanelComponent {
  protected readonly store = inject(WildfireStore);
  readonly #api = inject(WildfireApi);
  readonly #toast = inject(ToastService);

  /** La central y el oficial (y la tablet de mando) cambian; el resto solo lee. */
  readonly $editable = input(false, { alias: 'editable', transform: booleanAttribute });

  protected readonly agencies = (Object.keys(AIR_AGENCY_LABELS) as AirAssetAgency[]).map((value) => ({ value, label: AIR_AGENCY_LABELS[value] }));
  protected readonly $busy = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $history = signal<readonly PerimeterVersion[] | null>(null);
  protected readonly $step = signal(0);
  protected readonly $airOpen = signal(false);
  protected readonly $callSign = signal('');
  protected readonly $kind = signal<AirAssetKind>('HELICOPTER');
  protected readonly $agency = signal<AirAssetAgency>('CONAF');
  protected readonly $agencyName = signal('');
  /** Las que yo no he visto primero; las vistas, solo de la última hora. */
  protected readonly $alerts = computed(() => {
    const now = this.store.$now();
    return (this.store.$wildfire()?.alerts ?? [])
      .filter((alert) => !alert.acknowledgedByMe || now - new Date(alert.raisedAt).getTime() < 60 * 60_000)
      .sort((a, b) => Number(a.acknowledgedByMe) - Number(b.acknowledgedByMe) || b.raisedAt.localeCompare(a.raisedAt));
  });

  protected modeText(): string {
    const mode = this.store.$wildfire()?.mode;
    if (!mode?.active) return 'Apagado. Actívalo en un incendio forestal o de pastizales.';
    return `${mode.source === 'TYPE' ? 'Por el tipo de emergencia' : 'Activado a mano'}${mode.since ? ' · desde las ' + clockTime(mode.since) : ''}`;
  }

  protected setMode(active: boolean) {
    this.#run('mode', this.store.setMode(active), active ? 'Modo forestal activado.' : 'Modo forestal desactivado.');
  }

  protected acknowledge(alert: WildfireAlert) {
    this.#run(alert.id, this.store.acknowledge(alert.id), null);
  }

  protected toggleHistory() {
    const id = this.store.incidentId();
    if (this.$history() || !id) {
      this.$history.set(null);
      this.store.$preview.set(null);
      return;
    }
    this.$busy.set('history');
    this.#api
      .perimeters(id)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: (list) => {
          const sorted = [...list].sort((a, b) => a.savedAt.localeCompare(b.savedAt));
          this.$history.set(sorted);
          this.$step.set(Math.max(0, sorted.length - 1));
        },
        error: (error) => this.#fail(error),
      });
  }

  /** La última versión es la actual: no hace falta dibujarla aparte. */
  protected preview(history: readonly PerimeterVersion[], step: number) {
    this.$step.set(step);
    this.store.$preview.set(step === history.length - 1 ? null : fromGeoJson(history[step].geometry));
  }

  protected openAir() {
    this.$callSign.set('');
    this.$kind.set('HELICOPTER');
    this.$agency.set('CONAF');
    this.$agencyName.set('');
    this.$error.set(null);
    this.$airOpen.set(true);
  }

  protected saveAir() {
    const id = this.store.incidentId();
    const callSign = this.$callSign().trim();
    if (!id) return;
    if (!callSign) return this.$error.set('Escribe la sigla o matrícula.');
    this.#run('air', this.#api.addAirAsset(id, { kind: this.$kind(), agency: this.$agency(), agencyName: this.$agencyName().trim() || null, callSign }), `${AIR_KIND_LABELS[this.$kind()]} ${callSign} agregado.`, () => this.$airOpen.set(false));
  }

  protected release(asset: AirAsset) {
    this.#run(asset.id, this.#api.releaseAirAsset(asset.id), `${AIR_KIND_LABELS[asset.kind]} ${asset.callSign} se retiró.`);
  }

  #run(key: string, request: Observable<unknown>, success: string | null, done?: () => void) {
    if (this.$busy()) return;
    this.$busy.set(key);
    this.$error.set(null);
    request.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        if (success) this.#toast.show(success, 'success');
        done?.();
        this.store.reload();
      },
      error: (error) => this.#fail(error, !!done),
    });
  }

  #fail(error: unknown, inSheet = false) {
    const { code, status } = readApiError(error);
    const text = wildfireErrorText(code, status);
    if (inSheet) this.$error.set(text);
    else this.#toast.show(text, 'error');
  }

  protected alertTitle = (alert: WildfireAlert) => `${ALERT_KIND_LABELS[alert.kind]} · ${clockTime(alert.raisedAt)}${alert.source === 'TABLET' ? ' · desde una tablet' : ''}`;
  protected clock = clockTime;
  protected compass = compassText;
  protected weather = weatherLine;
  protected hectares = hectaresText;
  protected growth = growthText;
  protected laces = (item: keyof typeof LACES_LABELS) => LACES_LABELS[item];
  protected air = (kind: AirAssetKind) => AIR_KIND_LABELS[kind];
  protected agency = (agency: AirAssetAgency) => AIR_AGENCY_LABELS[agency];
}
