import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, of, switchMap, timer } from 'rxjs';
import { CrewRole, ResponderCompanyResponseDto } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  IconButtonComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  SegmentedComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import { AttendanceApi, AttendanceMember, CREW_ROLE_LABELS, CREW_ROLES, CREW_SOURCE_LABELS, IncidentAttendance } from '../data-access';

/** El grupo «sin carro» en el selector (el resto son `dispatchId`). */
const NO_VEHICLE = 'NONE';
type ResponderCompany = ResponderCompanyResponseDto;
type ResponderPerson = ResponderCompany['people'][number];
/** `specialties`: las vigentes del voluntario en la asistencia (contrato 16), «HazMat, Rescate». */
type Row = Readonly<{ key: string; name: string; specialties: string; caption: string; dot: string; member: AttendanceMember | null }>;
type Company = Readonly<{ key: string; title: string; line: string; rows: readonly Row[] }>;

/**
 * Voluntarios de la emergencia (contrato 15), en la central y en el celular del oficial: por compañía, quién está en la
 * emergencia (en qué carro o sin carro, con su rol y cómo entró: tablet, QR del carro, central u oficial) y, con
 * `responders` (la central), la respuesta a la alarma de quienes todavía no llegan. Con `canEdit` se agrega (buscando
 * por nombre) y se quita con motivo; los quitados quedan tachados. Todo queda en la bitácora.
 */
@Component({
  selector: 'app-incident-attendance',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    IconButtonComponent,
    InputComponent,
    NoticeComponent,
    SectionLabelComponent,
    SegmentedComponent,
    SelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col gap-2' },
  template: `
    <div class="flex items-center gap-2">
      <h2 class="grow"><app-section-label>{{ $responders() ? 'Voluntarios' : 'Asistencia' }}</app-section-label></h2>
      @if ($canEdit() && $attendance()) {
        <button app-button variant="text" type="button" class="-my-2" (click)="openAdd()">Agregar</button>
      }
    </div>

    @if ($loadError(); as error) {
      <app-notice [variant]="error.forbidden ? 'info' : 'warning'">{{ error.text }}</app-notice>
    }

    @for (company of $companies(); track company.key) {
      <details class="group" [open]="!$responders()">
        <summary class="text-body min-h-touch active:bg-muted -mx-2 flex cursor-pointer list-none items-center gap-2 rounded-lg px-2">
          <span class="w-14 shrink-0 font-bold">{{ company.title }}</span>
          <span class="grow">{{ company.line }}</span>
          <app-icon name="chevron-down" [size]="18" class="text-muted-foreground transition group-open:rotate-180" />
        </summary>
        <ul class="flex flex-col pb-1 pl-4 sm:pl-16">
          @for (row of company.rows; track row.key) {
            <li class="border-border flex min-h-touch items-center gap-2 border-b py-1 last:border-b-0">
              <span class="flex w-3.5 shrink-0 justify-center" aria-hidden="true">
                @if (row.member && !row.member.removedAt) {
                  <app-icon name="check" [size]="14" [strokeWidth]="2.6" class="text-success" />
                } @else {
                  <span class="size-2 rounded-full" [class]="row.dot"></span>
                }
              </span>
              <span class="flex min-w-0 grow flex-col">
                <span class="text-body truncate" [class.line-through]="row.member?.removedAt" [class.text-muted-foreground]="row.member?.removedAt">
                  {{ row.name }}
                  @if (row.specialties) {
                    <span class="text-muted-foreground">· {{ row.specialties }}</span>
                  }
                </span>
                <span class="text-caption text-muted-foreground">{{ row.caption }}</span>
              </span>
              @if (row.member; as member) {
                @if (member.role !== 'CREW' && !member.removedAt) {
                  <app-chip>{{ roles[member.role] }}</app-chip>
                }
                @if ($canEdit() && !member.removedAt) {
                  <button app-icon-button variant="ghost" icon="x" [label]="'Quitar a ' + member.name" [attr.aria-label]="'Quitar a ' + member.name" type="button" (click)="openRemove(member)"></button>
                }
              }
            </li>
          }
        </ul>
      </details>
    } @empty {
      @if ($attendance()) {
        <p class="text-body text-muted-foreground">{{ $responders() ? 'Ningún voluntario recibió la alarma todavía.' : 'Nadie en la asistencia todavía.' }}</p>
      }
    }

    <app-form-sheet
      [open]="$addOpen()"
      title="Agregar a la asistencia"
      description="Quién fue y en qué carro. Si ya estaba, se le cambia el rol. Queda en la bitácora."
      (dismiss)="$addOpen.set(false)">
      <form id="attendance-add" class="flex flex-col gap-4" (submit)="$event.preventDefault(); add()">
        <app-field label="Voluntario" for="attendance-search" hint="Busca por nombre.">
          <input app-input id="attendance-search" autocomplete="off" [value]="$query()" (input)="$query.set($any($event.target).value)" />
        </app-field>
        @if (search.value(); as found) {
          <div class="flex flex-col gap-2" role="radiogroup" aria-label="Resultados de la búsqueda">
            @for (person of found; track person.id) {
              <button
                app-button
                type="button"
                role="radio"
                class="justify-between!"
                [variant]="$picked()?.id === person.id ? 'primary' : 'tonal'"
                [attr.aria-checked]="$picked()?.id === person.id"
                (click)="$picked.set(person)">
                <span>{{ person.name }}</span>
              </button>
            } @empty {
              @if ($query().trim().length >= 2) {
                <p class="text-body text-muted-foreground">Nadie con ese nombre.</p>
              }
            }
          </div>
        } @else if (search.error()) {
          <app-notice variant="info">Tu cuenta no puede buscar voluntarios. Pídeselo a la central.</app-notice>
        }
        <app-field label="Carro" for="attendance-vehicle">
          <select app-select id="attendance-vehicle" [value]="$vehicle()" (change)="$vehicle.set($any($event.target).value)">
            @for (vehicle of $attendance()?.vehicles ?? []; track vehicle.dispatchId) {
              <option [value]="vehicle.dispatchId">{{ vehicle.vehicleCode }}{{ vehicle.companyNumber ? ' · ' + vehicle.companyNumber + 'ª' : '' }}</option>
            }
            <option [value]="noVehicle">Sin carro (llegó directo al lugar)</option>
          </select>
        </app-field>
        <app-segmented label="Rol" [options]="roleOptions" [(value)]="$role" />
        @if ($addError(); as error) {
          <app-notice variant="critical">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$addOpen.set(false)">Cancelar</button>
        <button app-button type="submit" form="attendance-add" [disabled]="!$picked()" [loading]="$saving()">Agregar</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet
      [open]="!!$removing()"
      title="Quitar de la asistencia"
      [description]="$removing() ? $removing()!.name + ' queda tachado, con el motivo, y en la bitácora.' : null"
      (dismiss)="$removing.set(null)">
      <form id="attendance-remove" class="flex flex-col gap-4" (submit)="$event.preventDefault(); remove()">
        <app-field label="Motivo" for="attendance-reason" [error]="$removeError()" hint="Por ejemplo: «Se equivocó de carro» o «No fue».">
          <textarea app-input id="attendance-reason" rows="3" maxlength="300" [value]="$reason()" (input)="$reason.set($any($event.target).value)"></textarea>
        </app-field>
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$removing.set(null)">Cancelar</button>
        <button app-button type="submit" form="attendance-remove" variant="destructive" [loading]="$saving()">Quitar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class IncidentAttendanceComponent {
  readonly #api = inject(AttendanceApi);
  readonly #toast = inject(ToastService);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** La central (`dispatch-center:operate`) o un oficial (`incidents:command`), con la emergencia sin firmar. */
  readonly $canEdit = input(false, { alias: 'canEdit' });
  /** Las respuestas a la alarma por compañía (el detalle de la central): se mezclan con la asistencia. */
  readonly $responders = input<readonly ResponderCompany[] | null>(null, { alias: 'responders' });

  protected readonly roles = CREW_ROLE_LABELS;
  protected readonly sources = CREW_SOURCE_LABELS;
  protected readonly noVehicle = NO_VEHICLE;
  protected readonly roleOptions = CREW_ROLES.map((role) => ({ value: role, label: CREW_ROLE_LABELS[role] }));

  protected readonly $attendance = signal<IncidentAttendance | null>(null);
  protected readonly $loadError = signal<{ text: string; forbidden: boolean } | null>(null);

  /**
   * Por compañía, cada voluntario una vez: primero quienes están en la emergencia («En el B-1 · QR del carro · 01:33»),
   * después la respuesta a la alarma de quienes no han llegado y al final los quitados, tachados con su motivo.
   */
  protected readonly $companies = computed<Company[]>(() => {
    const responders = this.$responders() ?? [];
    // Sin la asistencia (sin permiso o sin conexión), la central igual ve las respuestas.
    const attendance = this.$attendance() ?? (this.$loadError() && responders.length ? { vehicles: [], withoutVehicle: [] } : null);
    if (!attendance) return [];
    const members = [
      ...attendance.vehicles.flatMap((vehicle) => vehicle.members.map((member) => ({ member, where: `En el ${vehicle.vehicleCode}` }))),
      ...attendance.withoutVehicle.map((member) => ({ member, where: 'Sin carro' })),
    ].sort((a, b) => a.member.joinedAt.localeCompare(b.member.joinedAt));
    const inAttendance = new Set(members.map(({ member }) => member.firefighterId));

    const numbers = new Set<number | null>([...responders.map((company) => company.companyNumber), ...members.map(({ member }) => member.companyNumber)]);
    return [...numbers]
      .sort((a, b) => (a ?? Infinity) - (b ?? Infinity))
      .map((number) => {
        const responder = responders.find((company) => company.companyNumber === number);
        const own = members.filter(({ member }) => member.companyNumber === number);
        const present = own.filter(({ member }) => !member.removedAt);
        const waiting = (responder?.people ?? []).filter((person) => !inAttendance.has(person.firefighterId));
        const rows: Row[] = [
          ...present.map(({ member, where }) => ({
            key: member.id,
            name: member.name,
            specialties: member.specialties.map((specialty) => specialty.name).join(', '),
            caption: `${where} · ${this.sources[member.source]} · ${this.time(member.joinedAt)}`,
            dot: '',
            member,
          })),
          ...waiting.map((person) => ({
            key: person.firefighterId,
            name: person.name,
            specialties: '',
            caption: responseText(person, this.time),
            dot: responseDot(person.response),
            member: null,
          })),
          ...own
            .filter(({ member }) => member.removedAt)
            .map(({ member, where }) => ({ key: member.id, name: member.name, specialties: '', caption: `${where === 'Sin carro' ? 'Quitado' : where.replace('En el', 'Quitado del')}: ${member.removedReason}`, dot: 'bg-inactive', member })),
        ];
        const count = (response: string | null) => waiting.filter((person) => person.response === response).length;
        // Contrato 63: quien marcó «Llegué al cuartel» ya no «va»: está en el cuartel (informado por la alerta).
        const atStation = waiting.filter((person) => person.response === 'GOING_TO_STATION' && person.arrivedAtStationAt).length;
        const going = count('GOING_TO_STATION') - atStation;
        const notAvailable = count('NOT_AVAILABLE');
        const line = [
          present.length ? `${present.length} en la emergencia` : null,
          atStation ? `${atStation} en el cuartel` : null,
          going ? `${going} ${going === 1 ? 'va' : 'van'}` : null,
          count('GOING_TO_SCENE') ? `${count('GOING_TO_SCENE')} directo` : null,
          notAvailable ? `${notAvailable} no ${notAvailable === 1 ? 'puede' : 'pueden'}` : null,
          count(null) ? `${count(null)} sin respuesta` : null,
          responder?.withoutAccount ? `${responder.withoutAccount} sin cuenta` : null,
        ];
        return {
          key: String(number),
          title: number === null ? 'Otros' : `${number}ª Cía`,
          line: line.filter(Boolean).join(' · ') || 'Sin voluntarios',
          rows,
        };
      });
  });

  constructor() {
    // Con las respuestas (la central), la asistencia se vuelve a pedir cada vez que se actualiza la emergencia.
    effect(() => {
      this.$incidentId();
      this.$responders();
      untracked(() => this.load());
    });
  }

  load() {
    this.#api.attendance(this.$incidentId()).subscribe({
      next: (attendance) => {
        this.$loadError.set(null);
        this.$attendance.set(attendance);
      },
      error: (error) => {
        const { status } = readApiError(error);
        this.$loadError.set(
          status === 403
            ? { text: 'Tu cuenta no puede ver la asistencia de esta emergencia.', forbidden: true }
            : { text: status === 0 ? 'No hay conexión. La asistencia se carga al recuperarla.' : 'No se pudo cargar la asistencia.', forbidden: false },
        );
      },
    });
  }

  // ---------- Agregar ----------
  protected readonly $addOpen = signal(false);
  protected readonly $query = signal('');
  protected readonly $picked = signal<{ id: string; name: string } | null>(null);
  protected readonly $vehicle = signal<string>(NO_VEHICLE);
  protected readonly $role = signal<CrewRole>('CREW');
  protected readonly $addError = signal<string | null>(null);
  protected readonly $saving = signal(false);
  /** El mismo id si se reintenta (mala señal): el backend no lo agrega dos veces. */
  #pendingAdd: string | null = null;

  /** Búsqueda por nombre (desde 2 letras, con una pausa corta). */
  protected readonly search = rxResource({
    params: () => this.$query().trim(),
    stream: ({ params }) =>
      params.length < 2
        ? of(null)
        : timer(250).pipe(
            switchMap(() => this.#api.searchFirefighters(params)),
            map((people) => people.map((person) => ({ id: person.id, name: `${person.name} ${person.fatherLastName ?? ''}`.trim() }))),
          ),
  });

  openAdd() {
    this.$query.set('');
    this.$picked.set(null);
    this.$vehicle.set(this.$attendance()?.vehicles[0]?.dispatchId ?? NO_VEHICLE);
    this.$role.set('CREW');
    this.$addError.set(null);
    this.#pendingAdd = null;
    this.$addOpen.set(true);
  }

  protected add() {
    const person = this.$picked();
    if (!person || this.$saving()) return;
    this.#pendingAdd ??= crypto.randomUUID();
    this.$saving.set(true);
    this.$addError.set(null);
    const dispatchId = this.$vehicle() === NO_VEHICLE ? null : this.$vehicle();
    this.#api.add(this.$incidentId(), { id: this.#pendingAdd, firefighterId: person.id, dispatchId, role: this.$role() }).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$addOpen.set(false);
        this.#toast.show(`${person.name} quedó en la asistencia.`, 'success');
        this.load();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, status } = readApiError(error);
        if (status > 0 && status < 500) this.#pendingAdd = null;
        this.$addError.set(errorText(code, status));
      },
    });
  }

  // ---------- Quitar ----------
  protected readonly $removing = signal<AttendanceMember | null>(null);
  protected readonly $reason = signal('');
  protected readonly $removeError = signal<string | null>(null);
  #pendingRemove: string | null = null;

  openRemove(member: AttendanceMember) {
    this.$reason.set('');
    this.$removeError.set(null);
    this.#pendingRemove = null;
    this.$removing.set(member);
  }

  protected remove() {
    const member = this.$removing();
    const reason = this.$reason().trim();
    if (!member || this.$saving()) return;
    if (reason.length < 3) return this.$removeError.set('Escribe el motivo (al menos 3 letras).');
    this.#pendingRemove ??= crypto.randomUUID();
    this.$saving.set(true);
    this.#api.remove(this.$incidentId(), member.id, this.#pendingRemove, reason).subscribe({
      next: () => {
        this.$saving.set(false);
        this.$removing.set(null);
        this.#toast.show(`${member.name} salió de la asistencia.`, 'success');
        this.load();
      },
      error: (error) => {
        this.$saving.set(false);
        const { code, status } = readApiError(error);
        if (status > 0 && status < 500) this.#pendingRemove = null;
        this.$removeError.set(errorText(code, status));
      },
    });
  }

  protected time(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
}

/** «Va directo · 01:32 · 8 min», «Sin respuesta» o «Con 0-8 (aviso sin sonido)». */
function responseText(person: ResponderPerson, time: (iso: string) => string): string {
  // Contrato 63: la llegada al cuartel informada con un toque; «lejos» si el GPS lo dejó a más de 300 m.
  if (person.response === 'GOING_TO_STATION' && person.arrivedAtStationAt) {
    const far = person.arrivedFar ? ` · lejos${person.arrivedDistanceMeters !== null ? ` (${distanceText(person.arrivedDistanceMeters)})` : ''}` : '';
    return `En el cuartel · ${time(person.arrivedAtStationAt)}${far}`;
  }
  const label =
    person.response === 'GOING_TO_STATION'
      ? 'Va al cuartel'
      : person.response === 'GOING_TO_SCENE'
        ? 'Va directo'
        : person.response === 'NOT_AVAILABLE'
          ? 'No puede'
          : person.silent
            ? 'Con 0-8 (aviso sin sonido)'
            : 'Sin respuesta';
  return [label, person.respondedAt ? time(person.respondedAt) : null, person.etaMinutes !== null ? `${person.etaMinutes} min` : null].filter(Boolean).join(' · ');
}

function distanceText(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km` : `${Math.round(meters)} m`;
}

function responseDot(response: string | null): string {
  if (response === 'GOING_TO_STATION' || response === 'GOING_TO_SCENE') return 'bg-success';
  if (response === 'NOT_AVAILABLE') return 'bg-accent';
  return 'bg-inactive';
}

function errorText(code: string | null, status: number): string {
  if (code === 'INCIDENT_CLOSED') return 'El parte ya está firmado: la asistencia no se puede cambiar.';
  if (status === 403) return 'Tu cuenta no puede cambiar la asistencia.';
  if (status === 404) return 'Ese voluntario o ese carro ya no está en la emergencia. Actualiza la lista.';
  if (status === 0) return 'No hay conexión. Vuelve a intentarlo.';
  return 'No se pudo guardar. Vuelve a intentarlo.';
}
