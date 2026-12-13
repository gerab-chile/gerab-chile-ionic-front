import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { aerialErrorText, clock, pastFromClock, SearchesApi, SearchFlight } from 'src/app/shared/searches';
import { ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption } from 'src/ui';

/** Qué se hace con el vuelo: aterrizar, abortar o informar cuánto cubrió sin registro. */
export type FlightCloseMode = 'land' | 'abort' | 'report';

/**
 * Cerrar un vuelo (contrato 65): «Aterrizar» con la hora (ahora, o la real si se olvidó; un vuelo cerrado solo a los 45
 * min la corrige una vez), «Abortar» con el motivo, o «Informar lo volado» sin registro de vuelo: completo o un
 * porcentaje del sector. Lo informado no pinta la cobertura: se ve como «lo informó el piloto».
 */
@Component({
  selector: 'app-flight-close-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, InputComponent, NoticeComponent, SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="$open() && !!$flight()" [title]="titles[$mode()]" [description]="$description()" (dismiss)="$dismiss.emit()">
      @switch ($mode()) {
        @case ('land') {
          <app-field label="Aterrizó a las" for="land-clock" hint="Déjala vacía si aterrizó recién.">
            <input app-input mono id="land-clock" type="time" [value]="$clock()" (input)="$clock.set($any($event.target).value)" />
          </app-field>
          <div class="grid grid-cols-2 gap-4">
            <app-field label="Baterías usadas (opcional)" for="land-batteries">
              <input app-input mono id="land-batteries" type="number" inputmode="numeric" min="0" max="20" enterkeyhint="go" [value]="$batteries()" (input)="$batteries.set($any($event.target).value)" />
            </app-field>
            <app-field label="Nota (opcional)" for="land-note">
              <input app-input id="land-note" maxlength="300" enterkeyhint="go" [value]="$note()" (input)="$note.set($any($event.target).value)" />
            </app-field>
          </div>
          <p class="text-caption text-muted-foreground">Después, sube el registro de vuelo y las fotos o el video desde «Subir material».</p>
        }
        @case ('abort') {
          <app-field label="Por qué se abortó" for="abort-reason" hint="Por ejemplo: viento, batería, aeronave tripulada.">
            <input app-input id="abort-reason" maxlength="200" enterkeyhint="go" [value]="$reason()" (input)="$reason.set($any($event.target).value)" />
          </app-field>
        }
        @case ('report') {
          <div class="flex flex-col gap-1.5">
            <span class="text-body font-bold">Cuánto del sector se voló</span>
            <app-segmented label="Cuánto del sector se voló" [options]="amounts" [value]="$amount()" (valueChange)="$amount.set($event)" />
          </div>
          @if ($amount() === 'PCT') {
            <app-field label="Porcentaje del sector" for="report-pct" hint="De 1 a 100.">
              <input app-input mono id="report-pct" type="number" inputmode="numeric" min="1" max="100" enterkeyhint="go" [value]="$pct()" (input)="$pct.set($any($event.target).value)" />
            </app-field>
          }
          <p class="text-caption text-muted-foreground">Sin registro de vuelo no se pinta en el mapa de la cobertura: queda como «lo informó el piloto». Si tienes el registro (GPX, KML, CSV o .SRT), súbelo mejor.</p>
        }
      }
      @if ($problem(); as problem) {
        <app-notice variant="critical">{{ problem }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$dismiss.emit()">Cancelar</button>
        <button app-button type="button" [variant]="$mode() === 'abort' ? 'alarm' : 'primary'" [loading]="$saving()" [disabled]="!$ready()" (click)="save()">{{ actions[$mode()] }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class FlightCloseSheetComponent {
  readonly #api = inject(SearchesApi);

  readonly $open = input(false, { alias: 'open' });
  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $flight = input<SearchFlight | null>(null, { alias: 'flight' });
  readonly $mode = input<FlightCloseMode>('land', { alias: 'mode' });
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $saved = output<SearchFlight>({ alias: 'saved' });

  protected readonly titles: Record<FlightCloseMode, string> = { land: 'Aterrizar', abort: 'Abortar el vuelo', report: 'Informar lo volado' };
  protected readonly actions: Record<FlightCloseMode, string> = { land: 'Aterrizar', abort: 'Abortar', report: 'Guardar' };
  protected readonly amounts: SegmentedOption<'ALL' | 'PCT'>[] = [
    { value: 'ALL', label: 'Completo' },
    { value: 'PCT', label: 'Una parte' },
  ];
  protected readonly $clock = signal('');
  protected readonly $batteries = signal('');
  protected readonly $note = signal('');
  protected readonly $reason = signal('');
  protected readonly $amount = signal<'ALL' | 'PCT'>('ALL');
  protected readonly $pct = signal('');
  protected readonly $saving = signal(false);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $description = computed(() => {
    const flight = this.$flight();
    if (!flight) return '';
    return `${flight.teamName} · despegó a las ${clock(flight.takeoffAt)}${flight.sectorCode ? ' · ' + flight.sectorCode : ''}${flight.autoClosed ? ' · se cerró solo a los 45 min' : ''}`;
  });
  protected readonly $ready = computed(() => {
    switch (this.$mode()) {
      case 'abort':
        return !!this.$reason().trim();
      case 'report': {
        const pct = Number(this.$pct());
        return this.$amount() === 'ALL' || (Number.isInteger(pct) && pct >= 1 && pct <= 100);
      }
      default:
        return true;
    }
  });

  constructor() {
    effect(() => {
      if (!this.$open()) return;
      const flight = this.$flight();
      untracked(() => {
        this.$clock.set('');
        this.$batteries.set(flight?.batteries ? String(flight.batteries) : '');
        this.$note.set('');
        this.$reason.set('');
        this.$amount.set('ALL');
        this.$pct.set(flight?.reportedPct ? String(flight.reportedPct) : '');
        this.$problem.set(null);
      });
    });
  }

  protected save() {
    const flight = this.$flight();
    if (!flight || !this.$ready() || this.$saving()) return;
    const id = this.$incidentId();
    let request: Observable<SearchFlight>;
    switch (this.$mode()) {
      case 'abort':
        request = this.#api.abortFlight(id, flight.id, this.$reason().trim());
        break;
      case 'report':
        request = this.#api.reportFlightCoverage(id, flight.id, this.$amount() === 'ALL' ? { complete: true } : { pct: Number(this.$pct()) });
        break;
      default: {
        const landedAt = this.$clock() ? pastFromClock(this.$clock()) : new Date().toISOString();
        if (!landedAt) return this.$problem.set('Revisa la hora.');
        request = this.#api.land(id, flight.id, { landedAt, batteries: this.$batteries() ? Number(this.$batteries()) : null, note: this.$note().trim() || null });
      }
    }
    this.$saving.set(true);
    this.$problem.set(null);
    request.subscribe({
      next: (saved) => {
        this.$saving.set(false);
        this.$saved.emit(saved);
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, details, status } = readApiError(error);
        this.$problem.set(status === 0 || status === -1 ? 'No hay conexión. Inténtalo de nuevo.' : aerialErrorText(code, details));
      },
    });
  }
}
