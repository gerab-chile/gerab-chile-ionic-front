import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, QrCodeComponent, SectionLabelComponent } from 'src/ui';
import { clock, fieldTime, RELIEF_LABELS, reliefState, SearchBoard, SearchPerson, supportPeopleText } from 'src/app/shared/searches';
import { SearchQr } from 'src/app/shared/searches';

/**
 * Control de personal de la búsqueda (contrato 24, `tablet-comando-02`): cuántos hay en terreno, el QR para entrar y
 * salir, y quién está, agrupado por equipo, con su hora de entrada. El puesto registra a mano y marca salidas.
 */
@Component({
  selector: 'app-search-personnel',
  imports: [ButtonComponent, ChipComponent, IconComponent, QrCodeComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="personnel-title">
      <div class="flex items-start gap-3">
        <div class="flex grow flex-col">
          <h2 id="personnel-title"><app-section-label>Personal en terreno</app-section-label></h2>
          <p class="text-caption text-muted-foreground">Entran y salen con el QR de la búsqueda.</p>
        </div>
        <span class="font-display text-alarm-code leading-none font-bold" aria-label="personas en terreno">{{ $board().personnel.inField }}</span>
      </div>
      <!-- Contrato 38: quién debe ser relevado y las horas-hombre hasta ahora. -->
      @let summary = $summary();
      <p class="text-body flex flex-wrap items-center gap-x-3 gap-y-1">
        @if (summary.due) {
          <span class="text-accent inline-flex items-center gap-1.5 font-bold"><app-icon name="clock" [size]="16" />{{ summary.due }} por relevar</span>
        }
        @if (summary.soon) {
          <span class="text-warning inline-flex items-center gap-1.5"><app-icon name="hourglass" [size]="16" />{{ summary.soon }} con relevo pronto</span>
        }
        @if (summary.resting) {
          <span class="text-muted-foreground inline-flex items-center gap-1.5"><app-icon name="coffee" [size]="16" />{{ summary.resting }} en descanso</span>
        }
        @if (supportPeople(); as support) {
          <span class="inline-flex items-center gap-1.5"><app-icon name="handshake" [size]="16" />{{ support }}</span>
        }
        <span class="text-muted-foreground">{{ hours($board().personnel.personHours) }} horas-hombre · relevo cada {{ fieldTime($board().personnel.shiftMinutes) }}</span>
      </p>
      @if ($canCommand()) {
        <div class="grid grid-cols-2 gap-2">
          <button app-button type="button" variant="tonal" (click)="$qrOpen.set(!$qrOpen())" [attr.aria-expanded]="$qrOpen()">
            <app-icon name="qr-code" [size]="20" />
            {{ $qrOpen() ? 'Ocultar QR' : 'Mostrar QR' }}
          </button>
          <button app-button type="button" (click)="$register.emit()">
            <app-icon name="user-plus" [size]="20" />
            Registrar
          </button>
        </div>
        @if ($qrOpen()) {
          @if ($qr(); as qr) {
            <div class="flex flex-col items-center gap-2 py-2">
              <app-qr-code [value]="qr.value" label="QR para entrar y salir de la búsqueda" [size]="220" />
              <p class="text-caption text-muted-foreground text-center">Escanéalo con «Escanear» en el celular, al llegar y al irse.</p>
              <button app-button type="button" variant="text" (click)="$regenerate.emit()">Regenerar QR</button>
            </div>
          } @else {
            <p class="text-body text-muted-foreground" role="status">Cargando el QR…</p>
          }
        }
      }
    </section>

    @for (group of $groups(); track group.key) {
      <section class="flex flex-col gap-2" [attr.aria-label]="group.title">
        <h3><app-section-label>{{ group.title }} · {{ group.people.length }}</app-section-label></h3>
        @for (person of group.people; track person.id) {
          @let relief = reliefOf(person);
          <div class="bg-card rounded-card flex flex-wrap items-start gap-3 border p-3" [class]="relief === 'due' ? 'border-accent border-2' : 'border-border'">
            <span class="mt-2 size-2.5 shrink-0 rounded-full" [class]="person.restingSince ? 'bg-muted-foreground' : 'bg-success'" aria-hidden="true"></span>
            <div class="flex min-w-0 grow flex-col">
              <span class="text-body font-bold">{{ person.name ?? 'Invitado' }}</span>
              <span class="text-caption text-muted-foreground">{{ detail(person) }}</span>
              <span class="text-caption">{{ fieldLine(person) }}</span>
            </div>
            @if (person.isTeamLeader) {
              <app-chip variant="info">Jefe</app-chip>
            }
            @if (relief) {
              <app-chip [variant]="relief === 'due' ? 'critical' : relief === 'soon' ? 'warning' : 'neutral'" dot>{{ reliefLabels[relief] }}</app-chip>
            }
            @if ($canCommand()) {
              <span class="flex gap-1">
                <button app-button type="button" variant="text" [attr.aria-label]="(person.restingSince ? 'Vuelve al terreno ' : 'A descanso ') + (person.name ?? 'el invitado')" (click)="$rest.emit({ person, resting: !person.restingSince })">
                  {{ person.restingSince ? 'Vuelve' : 'Descanso' }}
                </button>
                <button app-button type="button" variant="text" [attr.aria-label]="'Marcar la salida de ' + (person.name ?? 'el invitado')" (click)="$checkOut.emit(person)">Salida</button>
              </span>
            }
          </div>
        }
      </section>
    } @empty {
      <p class="text-body text-muted-foreground">Nadie en terreno todavía.</p>
    }

    @if ($left().length) {
      <details class="group">
        <summary class="min-h-touch flex cursor-pointer list-none items-center gap-2">
          <h3 class="grow"><app-section-label>Salieron · {{ $left().length }}</app-section-label></h3>
          <app-icon name="chevron-down" [size]="18" class="text-muted-foreground transition group-open:rotate-180" />
        </summary>
        <ul class="flex flex-col gap-1.5">
          @for (person of $left(); track person.id) {
            <li class="text-body text-muted-foreground">{{ person.name ?? 'Invitado' }} · {{ clock(person.checkedInAt) }} a {{ clock(person.checkedOutAt) }}</li>
          }
        </ul>
      </details>
    }
  `,
})
export class SearchPersonnelComponent {
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $qr = input<SearchQr | null>(null, { alias: 'qr' });
  readonly $now = input(new Date(), { alias: 'now' });
  readonly $canCommand = input(false, { alias: 'canCommand', transform: booleanAttribute });
  /** Contrato 62: «12 de Cuerpo B» dentro del total. */
  protected readonly supportPeople = computed(() => {
    const text = supportPeopleText(this.$board().personnel);
    return text ? `Incluye ${text}` : null;
  });
  readonly $register = output<void>({ alias: 'register' });
  readonly $regenerate = output<void>({ alias: 'regenerate' });
  readonly $checkOut = output<SearchPerson>({ alias: 'checkOut' });
  /** Contrato 38: una persona sola a descanso o de vuelta (sale de su equipo). */
  readonly $rest = output<Readonly<{ person: SearchPerson; resting: boolean }>>({ alias: 'rest' });
  /** El QR se muestra al pedirlo (lo carga el tablero al abrir). */
  protected readonly $qrOpen = signal(false);

  protected readonly clock = clock;
  protected readonly fieldTime = fieldTime;
  protected readonly reliefLabels = RELIEF_LABELS;

  /** Los conteos con el reloj del tablero: «Relevo pronto» se calcula con `reliefDueAt`. */
  protected readonly $summary = computed(() => {
    const now = this.$now();
    const states = this.$board().personnel.people.filter((person) => !person.checkedOutAt).map((person) => reliefState(person, now));
    return { due: states.filter((state) => state === 'due').length, soon: states.filter((state) => state === 'soon').length, resting: states.filter((state) => state === 'resting').length };
  });

  /** En terreno, por equipo (los sin equipo al final), con el jefe primero. */
  protected readonly $groups = computed(() => {
    const board = this.$board();
    const inField = board.personnel.people.filter((person) => !person.checkedOutAt);
    const groups = board.teams
      .map((team) => ({ key: team.id, title: `Equipo ${team.name}`, people: inField.filter((person) => person.teamId === team.id).sort((a, b) => Number(b.isTeamLeader) - Number(a.isTeamLeader)) }))
      .filter((group) => group.people.length);
    const loose = inField.filter((person) => !person.teamId || !board.teams.some((team) => team.id === person.teamId));
    if (loose.length) groups.push({ key: 'none', title: 'Sin equipo', people: loose });
    return groups;
  });

  protected readonly $left = computed(() => this.$board().personnel.people.filter((person) => !!person.checkedOutAt));

  protected detail(person: SearchPerson): string {
    const origin = person.kind === 'GUEST' ? (person.guest?.organization ?? 'Invitado') : (person.company ?? 'Voluntario');
    const phone = person.guest?.phone ? ` · ${person.guest.phone}` : '';
    const how = person.checkInSource === 'QR' ? 'QR' : 'a mano';
    return `${origin}${phone} · entró ${clock(person.checkedInAt)} (${how})`;
  }

  protected reliefOf(person: SearchPerson) {
    return reliefState(person, this.$now());
  }

  /** «Turno 1 h 10 · en total 3 h 25», o «En descanso desde 15:40 · en total 3 h 25». */
  protected fieldLine(person: SearchPerson): string {
    const total = `en total ${fieldTime(person.totalFieldMinutes)}`;
    if (person.restingSince) return `En descanso desde ${clock(person.restingSince)} · ${total}`;
    const shift = person.shiftStartedAt ? (this.$now().getTime() - Date.parse(person.shiftStartedAt)) / 60_000 : person.fieldMinutes;
    return `Turno ${fieldTime(shift)} · ${total}`;
  }

  /** «12,5». */
  protected hours(value: number): string {
    return value.toLocaleString('es-CL', { maximumFractionDigits: 1 });
  }
}
