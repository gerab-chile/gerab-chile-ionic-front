import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import { TenantStructureService } from 'src/app/modules/tenant-setup/data-access';
import { CREW_LIMITS, CREW_MODE_HINTS, CREW_MODE_LABELS, CREW_MODES, CrewForecastApi, crewForecastErrorText, CrewForecastSettings, CrewMode } from 'src/app/shared/crew-forecast';
import { VEHICLE_TYPE_LABELS } from 'src/app/shared/mutual-aid';
import { VehicleType } from 'src/app/core/api/operations/models';
import { ButtonComponent, CheckboxComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SegmentedOption, SelectComponent, ToastService } from 'src/ui';

/** El modo de un nivel (cuerpo o compañía) mientras se edita. `mode: null` en una compañía es «como el cuerpo». */
type ModeDraft = Readonly<{ mode: CrewMode | null; window: boolean; from: string; to: string }>;
type CompanyRow = Readonly<{ id: string; number: number; name: string }>;

const TYPES = Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[];
const EMPTY_DRAFT: ModeDraft = { mode: null, window: false, from: '23:00', to: '07:00' };

/**
 * Administración › «Despacho y dotación» (contrato 66, T-149; ver con `tenant-settings:see`, guardar con `:manage`):
 * cómo despacha el cuerpo y cada compañía (por guardia, por llegada o mixto, con una franja de guardia opcional), la
 * dotación mínima por tipo de carro (con el maquinista) y la espera antes de sugerir un reemplazo. El mínimo de un
 * carro en particular está en su ficha y manda sobre el de su tipo.
 */
@Component({
  selector: 'app-crew-forecast-admin',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SegmentedComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[1fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Despacho y dotación</h1>
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="crew-default">
        <app-section-label id="crew-default">Cómo despacha el cuerpo</app-section-label>
        <p class="text-body text-muted-foreground">La central ve, por cada carro despachado, quién viene y cuándo puede salir. Vale para las compañías que no tengan uno propio.</p>
        <app-segmented label="Modo del cuerpo" [options]="modeOptions" [value]="$default().mode ?? 'MIXED'" (valueChange)="setDefault({ mode: $event })" />
        <p class="text-caption text-muted-foreground">{{ modeHints[$default().mode ?? 'MIXED'] }}</p>
        @if ($default().mode !== 'ARRIVAL') {
          <app-checkbox [checked]="$default().window" (checkedChange)="setDefault({ window: $event })">Solo en un horario; fuera de él, por llegada</app-checkbox>
          @if ($default().window) {
            <div class="grid grid-cols-2 gap-3">
              <app-field label="Desde" for="crew-default-from" [hint]="'Hora de ' + settings.timeZone">
                <input app-input mono id="crew-default-from" type="time" [value]="$default().from" (input)="setDefault({ from: $any($event.target).value })" />
              </app-field>
              <app-field label="Hasta" for="crew-default-to" hint="Puede pasar la medianoche.">
                <input app-input mono id="crew-default-to" type="time" [value]="$default().to" (input)="setDefault({ to: $any($event.target).value })" />
              </app-field>
            </div>
          }
        }
      </section>

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="crew-minimum">
        <app-section-label id="crew-minimum">Dotación mínima para salir</app-section-label>
        <p class="text-body text-muted-foreground">Con el maquinista incluido (bomba: 5 es maquinista y 4 más). Vacío: basta el maquinista. El mínimo de un carro en particular se cambia en su ficha y manda sobre este.</p>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          @for (type of types; track type) {
            <app-field [label]="typeLabels[type]" [for]="'crew-min-' + type">
              <input app-input mono [id]="'crew-min-' + type" type="number" inputmode="numeric" min="1" max="20" enterkeyhint="next" [value]="$minimums()[type] ?? ''" (input)="setMinimum(type, $any($event.target).value)" />
            </app-field>
          }
        </div>
        <app-field label="Espera antes de sugerir un reemplazo (min)" for="crew-wait" hint="De 2 a 30, desde el despacho del carro.">
          <input app-input mono id="crew-wait" type="number" inputmode="numeric" min="2" max="30" enterkeyhint="done" class="w-28" [value]="$wait()" (input)="$wait.set($any($event.target).value)" />
        </app-field>
      </section>

      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col gap-3 border p-4" aria-labelledby="crew-companies">
        <app-section-label id="crew-companies">Por compañía</app-section-label>
        <p class="text-body text-muted-foreground">Cada compañía puede despachar distinto: por ejemplo, con guardia de 23:00 a 07:00 y por llegada el resto del día.</p>
        @for (company of $companies(); track company.id) {
          <div class="border-border flex flex-col gap-2 border-t pt-3">
            <div class="grid items-end gap-3 sm:grid-cols-[1fr_1fr]">
              <app-field [label]="company.number + '.ª Compañía' + (company.name ? ' · ' + company.name : '')" [for]="'crew-company-' + company.id">
                <select app-select [id]="'crew-company-' + company.id" (change)="setCompany(company.id, { mode: $any($event.target).value || null })">
                  <option value="" [selected]="!draftOf(company.id).mode">Como el cuerpo ({{ modeLabels[$default().mode ?? 'MIXED'] }})</option>
                  @for (mode of modes; track mode) {
                    <option [value]="mode" [selected]="draftOf(company.id).mode === mode">{{ modeLabels[mode] }}</option>
                  }
                </select>
              </app-field>
              @if (draftOf(company.id).mode && draftOf(company.id).mode !== 'ARRIVAL') {
                <app-checkbox [checked]="draftOf(company.id).window" (checkedChange)="setCompany(company.id, { window: $event })">Solo en un horario</app-checkbox>
              }
            </div>
            @if (draftOf(company.id).mode && draftOf(company.id).mode !== 'ARRIVAL' && draftOf(company.id).window) {
              <div class="grid grid-cols-2 gap-3 sm:max-w-md">
                <app-field label="Desde" [for]="'crew-from-' + company.id" [hint]="'Hora de ' + settings.timeZone">
                  <input app-input mono [id]="'crew-from-' + company.id" type="time" [value]="draftOf(company.id).from" (input)="setCompany(company.id, { from: $any($event.target).value })" />
                </app-field>
                <app-field label="Hasta" [for]="'crew-to-' + company.id" hint="Fuera de la franja, por llegada.">
                  <input app-input mono [id]="'crew-to-' + company.id" type="time" [value]="draftOf(company.id).to" (input)="setCompany(company.id, { to: $any($event.target).value })" />
                </app-field>
              </div>
            }
          </div>
        } @empty {
          <p class="text-caption text-muted-foreground">No hay compañías.</p>
        }
      </section>

      <div class="col-span-full flex flex-col gap-2">
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        @if (settings.updatedAt) {
          <p class="text-caption text-muted-foreground">Guardado {{ updated(settings.updatedAt) }}{{ settings.updatedBy ? ' por ' + settings.updatedBy : '' }}.</p>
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
export class CrewForecastAdminComponent {
  readonly #api = inject(CrewForecastApi);
  readonly #toast = inject(ToastService);

  protected readonly modes = CREW_MODES;
  protected readonly types = TYPES;
  protected readonly modeLabels = CREW_MODE_LABELS;
  protected readonly modeHints = CREW_MODE_HINTS;
  protected readonly typeLabels = VEHICLE_TYPE_LABELS;
  protected readonly modeOptions: SegmentedOption<CrewMode>[] = CREW_MODES.map((value) => ({ value, label: CREW_MODE_LABELS[value] }));

  protected readonly $settings = signal<CrewForecastSettings | null>(null);
  protected readonly $loadError = signal(false);
  protected readonly $default = signal<ModeDraft>({ ...EMPTY_DRAFT, mode: 'MIXED' });
  protected readonly $drafts = signal<ReadonlyMap<string, ModeDraft>>(new Map());
  protected readonly $minimums = signal<Partial<Record<VehicleType, string>>>({});
  protected readonly $wait = signal('6');
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $companyList = signal<readonly CompanyRow[]>([]);
  protected readonly $companies = computed(() => [...this.$companyList()].sort((a, b) => a.number - b.number));

  constructor() {
    inject(TenantStructureService)
      .companies()
      .subscribe({ next: (companies) => this.$companyList.set(companies.map((c) => ({ id: c.id, number: c.number, name: c.name }))), error: () => undefined });
    this.#load();
  }

  protected draftOf(companyId: string): ModeDraft {
    return this.$drafts().get(companyId) ?? EMPTY_DRAFT;
  }

  protected setDefault(change: Partial<ModeDraft>) {
    this.$default.update((draft) => ({ ...draft, ...change }));
  }

  protected setCompany(companyId: string, change: Partial<ModeDraft>) {
    this.$drafts.update((drafts) => new Map(drafts).set(companyId, { ...this.draftOf(companyId), ...change }));
  }

  protected setMinimum(type: VehicleType, value: string) {
    this.$minimums.update((minimums) => ({ ...minimums, [type]: value }));
  }

  protected save(settings: CrewForecastSettings) {
    const wait = Number(this.$wait());
    const [minWait, maxWait] = CREW_LIMITS.waitMinutes;
    if (!Number.isInteger(wait) || wait < minWait || wait > maxWait) return this.$error.set('La espera va de 2 a 30 minutos.');
    const [minCrew, maxCrew] = CREW_LIMITS.minimumCrew;
    const minimumCrewByType: { vehicleType: VehicleType; minimumCrew: number }[] = [];
    for (const type of TYPES) {
      const text = (this.$minimums()[type] ?? '').trim();
      if (!text) continue;
      const value = Number(text);
      if (!Number.isInteger(value) || value < minCrew || value > maxCrew) return this.$error.set(`La dotación mínima de ${VEHICLE_TYPE_LABELS[type].toLowerCase()} va de 1 a 20.`);
      minimumCrewByType.push({ vehicleType: type, minimumCrew: value });
    }
    const windowOf = (draft: ModeDraft) => (draft.mode !== 'ARRIVAL' && draft.window ? { from: draft.from, to: draft.to } : null);
    const invalid = (draft: ModeDraft) => draft.mode !== 'ARRIVAL' && draft.window && (!draft.from || !draft.to || draft.from === draft.to);
    if (invalid(this.$default())) return this.$error.set('Revisa el horario del cuerpo: «Desde» y «Hasta» deben ser distintos.');
    const companies = this.$companies()
      .map((company) => ({ company, draft: this.draftOf(company.id) }))
      .filter(({ draft }) => !!draft.mode);
    const wrong = companies.find(({ draft }) => invalid(draft));
    if (wrong) return this.$error.set(`Revisa el horario de la ${wrong.company.number}.ª Compañía: «Desde» y «Hasta» deben ser distintos.`);
    this.$error.set(null);
    this.$busy.set(true);
    this.#api
      .saveSettings({
        version: settings.version,
        default: { mode: this.$default().mode ?? 'MIXED', guardWindow: windowOf(this.$default()) },
        companies: companies.map(({ company, draft }) => ({ companyId: company.id, mode: draft.mode!, guardWindow: windowOf(draft) })),
        minimumCrewByType,
        replacementWaitMinutes: wait,
      })
      .subscribe({
        next: (saved) => {
          this.$busy.set(false);
          this.#apply(saved);
          this.#toast.show('Guardado. La dotación prevista ya usa estos ajustes.', 'success');
        },
        error: (error: unknown) => {
          this.$busy.set(false);
          const { code, status } = readApiError(error);
          if (status === 400) return this.$error.set('Revisa los valores: los horarios no pueden estar vacíos y van solo con guardia o mixto.');
          this.#toast.show(crewForecastErrorText(error, 'No se pudo guardar.'), 'error');
          if (code === 'STALE_CREW_FORECAST_SETTINGS' || code === 'COMPANY_NOT_FOUND') this.#load();
        },
      });
  }

  protected updated(iso: string) {
    return new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  #load() {
    this.#api.settings().subscribe({ next: (settings) => this.#apply(settings), error: () => this.$loadError.set(true) });
  }

  #apply(settings: CrewForecastSettings) {
    this.$settings.set(settings);
    const draft = (mode: CrewMode, window: { from: string; to: string } | null): ModeDraft => ({ mode, window: !!window, from: window?.from ?? EMPTY_DRAFT.from, to: window?.to ?? EMPTY_DRAFT.to });
    this.$default.set(draft(settings.default.mode, settings.default.guardWindow));
    this.$drafts.set(new Map(settings.companies.map((company) => [company.companyId, draft(company.mode, company.guardWindow)])));
    this.$minimums.set(Object.fromEntries(settings.minimumCrewByType.map((item) => [item.vehicleType, String(item.minimumCrew)])));
    this.$wait.set(String(settings.replacementWaitMinutes));
  }
}
