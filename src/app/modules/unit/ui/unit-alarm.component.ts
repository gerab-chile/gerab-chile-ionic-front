import { booleanAttribute, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AlarmToneService, DEFAULT_TONES } from 'src/app/core/services/alarm-tone';
import { ButtonComponent, DrillBannerComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, RadioComponent, SectionLabelComponent } from 'src/ui';
import {
  CANNOT_DEPART_LABELS,
  CannotDepartReason,
  clockTime,
  CRITICAL_FACTS,
  CrewCandidate,
  CrewSelection,
  DISPATCH_STATUS_LABELS,
  distanceLabel,
  duration,
  FACT_LABELS,
  GeoPoint,
  TabletDispatch,
  TabletIncident,
} from '../data-access';
import { UnitMapComponent } from './unit-map.component';

type CrewRow = CrewCandidate & { selected: boolean; role: CrewSelection['role']; detail: string; late: boolean };

/**
 * Alarma del carro (`tablet-carro-01`): a la izquierda, en rojo, la clave, el tipo, la dirección, los hechos (los
 * críticos resaltados), los otros carros y el mapa; a la derecha, la tripulación a bordo y «SALIR» en un toque.
 *
 * Tripulación (contrato 10, decisión 4): van marcados el maquinista asignado y quienes marcaron en el cuartel desde la
 * alarma; los que ya estaban antes, o llegaron tarde, aparecen para «Confirmar». El oficial a cargo es el único con la
 * etiqueta de oficial entre los marcados. Quien ya va en otro carro no se marca solo.
 */
@Component({
  selector: 'app-unit-alarm',
  imports: [DrillBannerComponent, ButtonComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, RadioComponent, SectionLabelComponent, UnitMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'ion-page bg-background text-foreground' },
  template: `
    @let incident = $incident();
    <div class="pt-safe grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[3fr_2fr] lg:overflow-hidden">
      <section class="bg-primary text-primary-foreground flex flex-col gap-4 p-6 lg:overflow-y-auto" aria-labelledby="alarm-title">
        <div class="flex flex-wrap items-center gap-3">
          <span class="bg-alarm text-alarm-foreground text-label flex items-center gap-2 rounded-full px-3.5 py-2 tracking-widest uppercase">
            <span class="bg-primary size-2.5 rounded-full" aria-hidden="true"></span>
            {{ $badge() }}
          </span>
          <span class="text-body-lg font-mono">hace {{ $since() }}</span>
          @if ($ring()) {
            <span class="grow"></span>
            <button
              type="button"
              class="bg-primary-deep flex size-14 items-center justify-center rounded-full"
              [attr.aria-label]="$muted() ? 'Activar el sonido de la alarma' : 'Silenciar la alarma'"
              [attr.aria-pressed]="$muted()"
              (click)="$muted.set(!$muted())">
              <app-icon [name]="$muted() ? 'volume-2' : 'volume-x'" [size]="26" />
            </button>
          }
        </div>
        @if ($ring() && tones.$blocked() && !$muted()) {
          <button type="button" class="bg-primary-deep rounded-card text-body-lg flex min-h-touch items-center justify-center gap-2 px-4 font-bold" (click)="tones.unlock()">
            <app-icon name="volume-2" [size]="22" />
            Toca para activar el sonido
          </button>
        }
        @if (incident.isDrill) {
          <app-drill-banner text="Sal igual que en una emergencia real: es un ejercicio del cuerpo." />
        }
        <div class="flex flex-col">
          @if (incident.type) {
            <span app-heading level="alarm-code" class="whitespace-nowrap">{{ incident.type.code }}</span>
            <h1 app-heading level="alarm-title" id="alarm-title">{{ incident.type.name }}</h1>
          } @else {
            <h1 app-heading level="alarm-title" id="alarm-title">{{ incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ' }}{{ incident.number }}</h1>
          }
        </div>
        <div class="flex flex-col gap-1">
          <p class="text-card-title font-bold">{{ incident.address ?? 'Punto marcado en el mapa' }}</p>
          <p class="text-body-lg">{{ $where() }}</p>
        </div>

        <app-unit-map class="min-h-56 flex-1" [incident]="incident.location" [incidentLabel]="(incident.isDrill ? 'Simulacro S-' : 'Emergencia N° ') + incident.number" [vehicle]="$vehiclePosition()" [vehicleCode]="$vehicleCode()" [nearby]="incident.nearbyHydrants" [nearbyAeds]="incident.nearbyAeds" />

        <ul class="flex flex-wrap gap-2.5" aria-label="Hechos y otros carros">
          @for (fact of incident.facts; track fact) {
            @if (isCritical(fact)) {
              <li class="bg-alarm text-alarm-foreground text-body-lg flex min-h-11 items-center gap-2 rounded-full px-4 font-bold">
                <app-icon name="triangle-alert" [size]="20" />
                {{ factLabels[fact] }}
              </li>
            } @else {
              <li class="bg-primary-deep text-body-lg flex min-h-11 items-center rounded-full px-4">{{ factLabels[fact] }}</li>
            }
          }
          @for (other of $otherVehicles(); track other.code) {
            <li class="bg-primary-deep text-body-lg flex min-h-11 items-center rounded-full px-4">
              <span class="font-mono">{{ other.code }}</span>&nbsp;{{ statusLabels[other.status]?.toLowerCase() }}
            </li>
          }
        </ul>
      </section>

      <section class="flex flex-col gap-4 p-6 lg:overflow-y-auto" aria-labelledby="crew-title">
        <div class="flex items-baseline justify-between gap-3">
          <h2 id="crew-title"><app-section-label>Tripulación a bordo</app-section-label></h2>
          <p class="text-status-code font-mono" [attr.aria-label]="$selectedCount() + ' a bordo y ' + $toConfirm() + ' por confirmar'">
            {{ $selectedCount() }}{{ $toConfirm() ? ' + ' + $toConfirm() : '' }}
          </p>
        </div>

        @if ($rows().length) {
          <ul class="bg-card border-border rounded-card flex flex-col border px-4">
            @for (row of $rows(); track row.firefighterId; let first = $first) {
              <li [class.border-t]="!first" [class.border-border]="!first">
                <label class="flex min-h-18 cursor-pointer items-center gap-4 py-2.5">
                  <input type="checkbox" class="peer sr-only" [checked]="row.selected" [disabled]="$busy()" (change)="toggle(row.firefighterId, row.selected)" />
                  <span
                    class="peer-focus-visible:outline-foreground flex size-11 shrink-0 items-center justify-center rounded-lg border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2"
                    [class]="row.selected ? 'bg-success border-success text-background' : row.late ? 'border-warning' : 'border-muted-foreground'"
                    aria-hidden="true">
                    @if (row.selected) {
                      <app-icon name="check" [size]="24" [strokeWidth]="3" />
                    }
                  </span>
                  <span class="flex min-w-0 grow flex-col">
                    <span class="text-body-lg truncate">{{ row.name }}</span>
                    <span class="text-body text-muted-foreground truncate">{{ row.detail }}</span>
                  </span>
                  @if (row.selected && row.role === 'DRIVER') {
                    <span class="bg-info-muted text-info text-caption rounded-md px-2 py-1 font-bold">Maq</span>
                  } @else if (row.selected && row.role === 'OFFICER') {
                    <span class="bg-alarm text-alarm-foreground text-caption rounded-md px-2 py-1 font-bold">Of</span>
                  } @else if (!row.selected) {
                    <span class="text-body-lg text-warning font-bold" aria-hidden="true">Confirmar</span>
                  }
                </label>
              </li>
            }
          </ul>
        } @else {
          <p class="text-body-lg text-muted-foreground">Nadie ha marcado en el cuartel. Sale solo el maquinista, si hay uno asignado.</p>
        }
        <p class="text-body text-muted-foreground">La tripulación se toma del marcador del cuartel. Al salir, cada voluntario queda registrado en la asistencia de esta emergencia.</p>

        <span class="grow"></span>
        @if ($declined(); as reason) {
          <p class="text-body-lg text-warning" role="status">Informaste que {{ $vehicleCode() }} no puede salir ({{ cannotLabels[reason].toLowerCase() }}). La central decide; si se resolvió, puedes salir igual.</p>
        } @else if (!$hasDriver()) {
          <p class="text-body text-warning" role="status">Nadie marcado como maquinista. Puedes salir igual; la central lo verá.</p>
        }
        <button app-button type="button" variant="alarm" size="xl" full class="text-card-title! min-h-24!" [disabled]="$busy()" (click)="depart()">
          <app-icon name="truck" [size]="32" />
          Salir · {{ $vehicleCode() }} en camino
        </button>
        @if (!$declined()) {
          <button app-button type="button" variant="tonal" size="lg" full (click)="$sheet.set(true)">{{ $vehicleCode() }} no puede salir · indicar motivo</button>
        }
        @if ($canGoBack()) {
          <button app-button type="button" variant="text" (click)="$back.emit()">Volver a las emergencias</button>
        }
      </section>
    </div>

    <app-form-sheet [open]="$sheet()" [title]="$vehicleCode() + ' no puede salir'" description="La central lo ve como evento crítico y despacha otro carro." (dismiss)="$sheet.set(false)">
      <fieldset class="flex flex-col gap-2">
        <legend class="text-body font-bold pb-2">Motivo</legend>
        @for (reason of reasons; track reason) {
          <label class="rounded-tile border-field-border has-checked:border-primary has-checked:bg-primary-muted flex min-h-touch cursor-pointer items-center gap-3 border px-4">
            <input app-radio type="radio" name="cannot-depart" [checked]="$reason() === reason" (change)="$reason.set(reason)" />
            <span class="text-body-lg">{{ cannotLabels[reason] }}</span>
          </label>
        }
      </fieldset>
      @if ($reason() === 'BREAKDOWN') {
        <p class="text-body text-warning">{{ $vehicleCode() }} queda fuera de servicio (6-11).</p>
      }
      <app-field label="Nota (opcional)" for="cannot-depart-note">
        <input app-input id="cannot-depart-note" maxlength="500" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$sheet.set(false)">Cancelar</button>
        <button app-button type="button" [disabled]="!$reason()" (click)="decline()">Avisar a la central</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitAlarmComponent {
  protected readonly tones = inject(AlarmToneService);
  protected readonly $muted = signal(false);
  readonly $vehicleCode = input.required<string>({ alias: 'vehicleCode' });
  readonly $incident = input.required<TabletIncident>({ alias: 'incident' });
  /** null en una salida libre: no hay despacho todavía. */
  readonly $dispatch = input<TabletDispatch | null>(null, { alias: 'dispatch' });
  readonly $distanceMeters = input<number | null>(null, { alias: 'distanceMeters' });
  readonly $otherVehicles = input<TabletDispatch['otherVehicles']>([], { alias: 'otherVehicles' });
  readonly $candidates = input<readonly CrewCandidate[]>([], { alias: 'candidates' });
  readonly $alertedAt = input.required<string>({ alias: 'alertedAt' });
  readonly $now = input.required<Date>({ alias: 'now' });
  readonly $vehiclePosition = input<GeoPoint | null>(null, { alias: 'vehiclePosition' });
  readonly $declined = input<CannotDepartReason | null>(null, { alias: 'declined' });
  readonly $busy = input(false, { alias: 'busy' });
  readonly $canGoBack = input(false, { alias: 'canGoBack', transform: booleanAttribute });
  /** Suena el tono de la emergencia (T-041 · contrato 13) hasta salir, decir que no se puede o silenciar. */
  readonly $ring = input(false, { alias: 'ring', transform: booleanAttribute });
  readonly $depart = output<CrewSelection[]>({ alias: 'depart' });
  readonly $cannotDepart = output<{ reason: CannotDepartReason; note: string | undefined }>({ alias: 'cannotDepart' });
  readonly $back = output<void>({ alias: 'back' });

  constructor() {
    effect(() => {
      const ring = this.$ring() && !this.$muted() && !this.$declined() && !this.$busy();
      const incident = this.$incident();
      const tone = incident.alarmTone ?? DEFAULT_TONES[incident.priority];
      untracked(() => {
        if (!ring) return this.tones.stop();
        if (this.tones.$playing() !== tone) void this.tones.play(tone);
      });
    });
    inject(DestroyRef).onDestroy(() => this.tones.stop());
  }

  protected readonly factLabels = FACT_LABELS;
  protected readonly statusLabels = DISPATCH_STATUS_LABELS;
  protected readonly cannotLabels = CANNOT_DEPART_LABELS;
  protected readonly reasons: CannotDepartReason[] = ['NO_DRIVER', 'NO_CREW', 'BREAKDOWN', 'OTHER'];
  protected readonly $sheet = signal(false);
  protected readonly $reason = signal<CannotDepartReason | null>(null);
  protected readonly $note = signal('');
  /** Lo que la tripulación cambió a mano (marcar o desmarcar); lo demás sigue la regla. */
  readonly #toggled = signal<Record<string, boolean>>({});

  protected readonly $badge = computed(() => (this.$dispatch()?.mode === 'CENTRAL_DISPATCH' ? `Alarma · ${this.$vehicleCode()} despachado` : `Salida libre · emergencia N° ${this.$incident().number}`));
  protected readonly $since = computed(() => duration(this.$alertedAt(), this.$now(), false));
  protected readonly $where = computed(() => {
    const distance = this.$distanceMeters();
    return [this.$incident().reference, distance === null ? null : `${distanceLabel(distance)} en línea recta`].filter(Boolean).join(' · ');
  });

  protected readonly $rows = computed<CrewRow[]>(() => {
    const alertedAt = this.$alertedAt();
    const toggled = this.#toggled();
    // Quien escaneó el QR del carro antes de salir (contrato 15) ya va en `dispatch.crew`: marcado, aunque no haya marcado
    // en el cuartel.
    const boarded = new Map((this.$dispatch()?.crew ?? []).filter((member) => member.source === 'QR').map((member) => [member.firefighterId, member]));
    const extra: CrewCandidate[] = [...boarded.values()]
      .filter((member) => !this.$candidates().some((candidate) => candidate.firefighterId === member.firefighterId))
      .map((member) => ({
        firefighterId: member.firefighterId,
        name: member.name,
        initials: member.initials,
        tags: member.role === 'CREW' ? [] : [member.role],
        checkedInAt: null,
        isAssignedDriver: false,
        onOtherVehicle: false,
      }));
    const rows = [...this.$candidates(), ...extra].map((candidate) => {
      const fresh = !!candidate.checkedInAt && candidate.checkedInAt >= alertedAt;
      const byDefault = candidate.isAssignedDriver || boarded.has(candidate.firefighterId) || (fresh && !candidate.onOtherVehicle);
      const selected = toggled[candidate.firefighterId] ?? byDefault;
      const qr = boarded.get(candidate.firefighterId);
      const detail = qr ? `Escaneó el QR del carro ${clockTime(qr.joinedAt)}` : this.#detail(candidate);
      return { ...candidate, selected, late: !selected, role: 'CREW' as CrewSelection['role'], detail };
    });
    // Maquinista: el asignado; si no está marcado, el primero marcado con la etiqueta. Oficial: el único marcado con la suya.
    const driver = rows.find((row) => row.selected && row.isAssignedDriver) ?? rows.find((row) => row.selected && row.tags.includes('DRIVER'));
    const officers = rows.filter((row) => row.selected && row.tags.includes('OFFICER') && row !== driver);
    for (const row of rows) row.role = row === driver ? 'DRIVER' : officers.length === 1 && row === officers[0] ? 'OFFICER' : 'CREW';
    const order = { DRIVER: 0, OFFICER: 1, CREW: 2 };
    return rows.sort((a, b) => Number(b.selected) - Number(a.selected) || order[a.role] - order[b.role]);
  });
  protected readonly $selectedCount = computed(() => this.$rows().filter((row) => row.selected).length);
  protected readonly $toConfirm = computed(() => this.$rows().filter((row) => !row.selected && !row.onOtherVehicle).length);
  protected readonly $hasDriver = computed(() => this.$rows().some((row) => row.selected && row.role === 'DRIVER'));

  protected isCritical(fact: string): boolean {
    return CRITICAL_FACTS.includes(fact);
  }

  protected toggle(id: string, selected: boolean) {
    this.#toggled.update((toggled) => ({ ...toggled, [id]: !selected }));
  }

  protected depart() {
    this.$depart.emit(this.$rows().filter((row) => row.selected).map((row) => ({ firefighterId: row.firefighterId, role: row.role })));
  }

  protected decline() {
    const reason = this.$reason();
    if (!reason) return;
    this.$cannotDepart.emit({ reason, note: this.$note().trim() || undefined });
    this.$sheet.set(false);
  }

  #detail(candidate: CrewCandidate): string {
    if (candidate.onOtherVehicle) return 'Ya va en otro carro';
    if (candidate.isAssignedDriver) return `Maquinista · habilitado ${this.$vehicleCode()}`;
    if (!candidate.checkedInAt) return 'Sin marca en el cuartel';
    const at = clockTime(candidate.checkedInAt);
    return candidate.checkedInAt >= this.$alertedAt() ? `Marcó en el cuartel ${at}` : `En el cuartel desde ${at} · confirmar`;
  }
}
