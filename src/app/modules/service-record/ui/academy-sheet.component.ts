import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { Academy, isoDay, ServiceRecordApi, serviceRecordErrorText } from 'src/app/shared/service-record';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent, ToastService, ToggleComponent } from 'src/ui';
import { AttendanceCompany, AttendanceStation } from '../data-access';

/** Tipos frecuentes: se ofrecen como sugerencia, el campo acepta cualquier texto. */
const KIND_SUGGESTIONS = ['Ejercicio de escalas', 'Ejercicio de mangueras', 'Teórica de rescate', 'Teórica de primeros auxilios', 'Ejercicio de material menor', 'Ejercicio de ERA'];

/**
 * «Nueva academia» o «Editar academia» (contrato 44): tipo, fecha, inicio y término, lugar, el cuartel cuyo marcador
 * toma la asistencia y a quién se le exige. Al crearla, les llega un aviso a los citados (salvo a quien tiene licencia).
 * El tipo queda listo para escribir; Enter guarda.
 */
@Component({
  selector: 'app-academy-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SelectComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="$open()" [title]="$academy() ? 'Editar academia' : 'Nueva academia'" [description]="$academy() ? null : 'Les avisamos a los citados al guardarla, y otra vez a las 9:00 del día.'" (dismiss)="dismiss.emit()">
      <form id="academy-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Tipo" for="academy-kind" [error]="$kindError()" hint="Por ejemplo: Ejercicio de escalas.">
          <input app-input id="academy-kind" list="academy-kinds" autocomplete="off" maxlength="80" enterkeyhint="next" [value]="$kind()" [invalid]="!!$kindError()" (input)="$kind.set($any($event.target).value)" />
          <datalist id="academy-kinds">
            @for (kind of suggestions; track kind) {
              <option [value]="kind"></option>
            }
          </datalist>
        </app-field>
        <div class="grid grid-cols-3 gap-3">
          <app-field label="Fecha" for="academy-date">
            <input app-input id="academy-date" type="date" [value]="$date()" (input)="$date.set($any($event.target).value)" />
          </app-field>
          <app-field label="Desde" for="academy-start">
            <input app-input mono id="academy-start" type="time" [value]="$start()" (input)="$start.set($any($event.target).value)" />
          </app-field>
          <app-field label="Hasta" for="academy-end" [error]="$timeError()">
            <input app-input mono id="academy-end" type="time" [value]="$end()" [invalid]="!!$timeError()" (input)="$end.set($any($event.target).value)" />
          </app-field>
        </div>
        <app-field label="Lugar (opcional)" for="academy-place">
          <input app-input id="academy-place" autocomplete="off" maxlength="120" enterkeyhint="done" [value]="$place()" (input)="$place.set($any($event.target).value)" />
        </app-field>
        <div class="grid gap-3 @md:grid-cols-2">
          <app-field label="Citada" for="academy-company">
            <select app-select id="academy-company" [value]="$companyId()" [disabled]="!!$academy()" (change)="$companyId.set($any($event.target).value)">
              @for (company of $companies(); track company.id) {
                <option [value]="company.id">{{ company.number }}ª Compañía · {{ company.name }}</option>
              }
              @if ($tenantWide()) {
                <option value="">Todo el cuerpo</option>
              }
            </select>
          </app-field>
          <app-field label="Marcador que toma la asistencia" for="academy-station" hint="Quien marque entrada ahí, dentro del horario, queda presente.">
            <select app-select id="academy-station" [value]="$stationId()" (change)="$stationId.set($any($event.target).value)">
              <option value="">Sin marcador: solo la lista</option>
              @for (station of $stationOptions(); track station.id) {
                <option [value]="station.id">{{ station.name }}</option>
              }
            </select>
          </app-field>
        </div>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="También se les exige a los honorarios" [checked]="$includeHonorary()" (changed)="$includeHonorary.set($event)" />
          También se les exige a los honorarios
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="academy-form" [loading]="$saving()">{{ $academy() ? 'Guardar' : 'Citar academia' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class AcademySheetComponent {
  readonly #api = inject(ServiceRecordApi);
  readonly #toast = inject(ToastService);

  readonly $open = input(false, { alias: 'open' });
  /** Con una academia, la edita (con su `version`). */
  readonly $academy = input<Academy | null>(null, { alias: 'academy' });
  readonly $companies = input<readonly AttendanceCompany[]>([], { alias: 'companies' });
  readonly $stations = input<readonly AttendanceStation[]>([], { alias: 'stations' });
  readonly $tenantWide = input(false, { alias: 'tenantWide' });
  readonly $defaultCompanyId = input<string | null>(null, { alias: 'defaultCompanyId' });
  readonly saved = output<Academy>();
  readonly dismiss = output<void>();

  protected readonly suggestions = KIND_SUGGESTIONS;
  protected readonly $kind = signal('');
  protected readonly $date = signal(isoDay());
  protected readonly $start = signal('19:30');
  protected readonly $end = signal('21:30');
  protected readonly $place = signal('');
  protected readonly $companyId = signal('');
  protected readonly $stationId = signal('');
  protected readonly $includeHonorary = signal(false);
  protected readonly $kindError = signal<string | null>(null);
  protected readonly $timeError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** Los cuarteles de la compañía citada; con todo el cuerpo, todos. */
  protected readonly $stationOptions = computed(() => {
    const companyId = this.$companyId();
    return companyId ? this.$stations().filter((s) => s.companyIds.includes(companyId)) : this.$stations();
  });
  #id = crypto.randomUUID();

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const academy = this.$academy();
      untracked(() => this.#reset(academy));
    });
  }

  protected save() {
    const kind = this.$kind().trim();
    const startsAt = this.#at(this.$start());
    const endsAt = this.#at(this.$end());
    this.$kindError.set(kind ? null : 'Escribe el tipo de academia.');
    this.$timeError.set(startsAt && endsAt && endsAt > startsAt ? null : 'El término debe ir después del inicio.');
    if (this.$kindError() || this.$timeError() || this.$saving()) return;
    const academy = this.$academy();
    const place = this.$place().trim();
    const stationId = this.$stationId() || null;
    const request = academy
      ? this.#api.updateAcademy(academy.id, { kindLabel: kind, startsAt: startsAt!, endsAt: endsAt!, place: place || null, stationId, includeHonorary: this.$includeHonorary(), version: academy.version })
      : this.#api.createAcademy({ id: this.#id, companyId: this.$companyId() || null, stationId, kindLabel: kind, startsAt: startsAt!, endsAt: endsAt!, includeHonorary: this.$includeHonorary(), ...(place ? { place } : {}) });
    this.$saving.set(true);
    this.$error.set(null);
    request.pipe(finalize(() => this.$saving.set(false))).subscribe({
      next: (saved) => {
        this.#toast.show(academy ? 'Guardaste la academia.' : `Citaste la academia · ${saved.kindLabel}. Les avisamos a los citados.`, 'success');
        this.saved.emit(saved);
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.$error.set(serviceRecordErrorText(code, status, details));
      },
    });
  }

  /** La hora local del día elegido, en ISO con zona. */
  #at(time: string): string | null {
    if (!this.$date() || !time) return null;
    const [y, m, d] = this.$date().split('-').map(Number);
    const [h, min] = time.split(':').map(Number);
    return new Date(y, m - 1, d, h, min).toISOString();
  }

  #reset(academy: Academy | null) {
    this.#id = crypto.randomUUID();
    const clock = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
    const companyId = academy ? (academy.companyId ?? '') : (this.$defaultCompanyId() ?? this.$companies()[0]?.id ?? '');
    this.$kind.set(academy?.kindLabel ?? '');
    this.$date.set(academy ? isoDay(new Date(academy.startsAt)) : isoDay());
    this.$start.set(academy ? clock(academy.startsAt) : '19:30');
    this.$end.set(academy ? clock(academy.endsAt) : '21:30');
    this.$place.set(academy?.place ?? '');
    this.$companyId.set(companyId);
    const stations = companyId ? this.$stations().filter((s) => s.companyIds.includes(companyId)) : this.$stations();
    this.$stationId.set(academy ? (academy.stationId ?? '') : (stations[0]?.id ?? ''));
    this.$includeHonorary.set(academy?.includeHonorary ?? false);
    this.$kindError.set(null);
    this.$timeError.set(null);
    this.$error.set(null);
  }
}
