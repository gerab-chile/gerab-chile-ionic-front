import { booleanAttribute, ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { clockTime } from 'src/app/modules/dispatch/data-access/dispatch-labels';
import { taskText } from 'src/app/shared/command-board';
import {
  applyPendingMaydays,
  findMayday,
  Mayday,
  MAYDAY_EVENT_TYPES,
  MaydayComponent,
  MaydayEventInput,
  maydayWhere,
  maydayWho,
  PendingMaydayEvent,
  RescueUnit,
  SITUATION_LABELS,
} from 'src/app/shared/mayday';
import { ButtonComponent, HeadingComponent, IconComponent } from 'src/ui';
import { UnitCommandBoard } from '../data-access/unit-command-board';
import { UnitPersonnel } from '../data-access/unit-personnel';
import { UnitStore } from '../data-access/unit.store';

const ACTIVE_STATUSES = new Set(['ALERTED', 'EN_ROUTE', 'ON_SCENE']);
const ACK_KEY = 'gerab-unit-rescue-ack';

/**
 * El MAYDAY en la tablet (contrato 36), en toda tablet despachada: la franja roja, «Bombero en peligro» y la hoja. El
 * puesto de mando además envía al equipo de rescate y cierra. Con `rescue`, el carro enviado ve a pantalla completa
 * «Ir al rescate» con lo que se sabe, hasta tocar «Entendido» (solo en este equipo), también encima de la alarma de
 * salida (`rescueOnly`).
 */
@Component({
  selector: 'app-unit-mayday',
  imports: [ButtonComponent, HeadingComponent, IconComponent, MaydayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (store.$dispatch(); as dispatch) {
      @if (!$rescueOnly()) {
        <app-mayday
          [maydays]="$maydays()"
          [personnel]="personnel.$personnel()"
          [now]="store.$now()"
          [rescueUnits]="$rescueUnits()"
          [canCommand]="dispatch.commandPost"
          [canStartCheck]="dispatch.commandPost && !!personnel.$personnel()"
          [aliases]="store.outbox.$maydayAliases()"
          [button]="$button()"
          [sound]="$sound()"
          [compact]="$compact()"
          (send)="send($event)"
          (startCheck)="startCheck()" />
      }

      @if ($rescue(); as rescue) {
        <div class="bg-primary text-primary-foreground fixed inset-0 z-50 flex flex-col gap-6 overflow-y-auto p-8" role="alertdialog" aria-modal="true" aria-labelledby="unit-rescue-title" aria-describedby="unit-rescue-detail">
          <p class="text-label inline-flex items-center gap-2 font-bold tracking-widest uppercase">
            <app-icon name="siren" [size]="24" [strokeWidth]="2.4" />
            {{ rescue.mayday.drill ? 'Simulacro · ' : '' }}MAYDAY · equipo de rescate {{ store.$state()?.vehicle?.code ?? '' }}
          </p>
          <h1 app-heading level="alarm-title" id="unit-rescue-title">Ir al rescate: {{ rescue.who }}</h1>
          <div id="unit-rescue-detail" class="text-body-lg flex flex-col gap-2">
            @if (rescue.situation) {
              <p class="inline-flex items-center gap-2 font-bold"><app-icon name="triangle-alert" [size]="22" />{{ rescue.situation }}</p>
            }
            @if (rescue.where) {
              <p class="inline-flex items-center gap-2"><app-icon name="map-pin" [size]="22" />{{ rescue.where }}</p>
            }
            @for (line of rescue.people; track $index) {
              <p class="inline-flex items-center gap-2"><app-icon name="gauge" [size]="22" />{{ line }}</p>
            }
            @if (rescue.mayday.note) {
              <p class="inline-flex items-center gap-2"><app-icon name="message-square-text" [size]="22" />{{ rescue.mayday.note }}</p>
            }
            <p class="inline-flex items-center gap-2"><app-icon name="clock" [size]="22" />MAYDAY a las {{ clock(rescue.mayday.declaredAt) }} · enviado a las {{ clock(rescue.sentAt) }}</p>
            <p class="inline-flex items-center gap-2 font-bold"><app-icon name="radio" [size]="22" />Silencio radial: solo tráfico de emergencia.</p>
          </div>
          <button app-button type="button" variant="inverse" size="xl" class="mt-auto" (click)="acknowledge(rescue.key)">
            <app-icon name="check" [size]="24" />
            Entendido
          </button>
        </div>
      }
    }
  `,
})
export class UnitMaydayComponent {
  protected readonly store = inject(UnitStore);
  readonly #board = inject(UnitCommandBoard);
  readonly #tone = inject(AlarmToneService);
  protected readonly personnel = inject(UnitPersonnel);
  private readonly control = viewChild(MaydayComponent);

  readonly $button = input(true, { alias: 'button' });
  readonly $sound = input(true, { alias: 'sound' });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  /** La pantalla «Ir al rescate» (solo en una instancia de la página). */
  readonly $rescueScreen = input(false, { alias: 'rescue', transform: booleanAttribute });
  /** Solo «Ir al rescate», sin la franja ni el botón: encima de la alarma de salida. */
  readonly $rescueOnly = input(false, { alias: 'rescueOnly', transform: booleanAttribute });

  readonly #acknowledged = signal<readonly string[]>(readAcks());

  /** Los MAYDAY activos del estado de la tablet, con lo marcado aquí encima. */
  protected readonly $maydays = computed<readonly Mayday[]>(() => {
    const dispatch = this.store.$dispatch();
    if (!dispatch) return [];
    const askedAt = this.store.$askedAt();
    const outbox = this.store.outbox;
    const pending: PendingMaydayEvent[] = [...outbox.$settled().filter((entry) => entry.at >= askedAt).map((entry) => entry.item), ...outbox.$queue()]
      .filter(({ event }) => event.dispatchId === dispatch.dispatchId && MAYDAY_EVENT_TYPES.has(event.type))
      .map(({ event }) => ({ id: event.id, occurredAt: event.occurredAt, event: event as unknown as MaydayEventInput }));
    const people = this.personnel.$personnel()?.people ?? [];
    const crew = dispatch.crew;
    const units = this.$rescueUnits();
    return applyPendingMaydays(
      dispatch.incident.maydays ?? [],
      pending,
      this.store.$state()?.vehicle.code ?? null,
      (id) => people.find((person) => person.firefighterId === id) ?? (crew.some((member) => member.firefighterId === id) ? { name: crew.find((member) => member.firefighterId === id)!.name, vehicleCode: this.store.$state()?.vehicle.code ?? null } : null),
      (id) => units.find((unit) => unit.dispatchId === id)?.vehicleCode ?? null,
      (id) => this.personnel.$personnel()?.externalUnits?.find((unit) => unit.externalUnitId === id)?.callSign ?? null,
    );
  });

  /** Quienes están en un MAYDAY activo (el control de personal ofrece «Ver MAYDAY»). */
  readonly $inMayday = computed(() => this.$maydays().filter((mayday) => mayday.status === 'ACTIVE').flatMap((mayday) => mayday.people.map((person) => person.firefighterId)));

  /** En el puesto de mando, los carros del tablero que están en camino o en el lugar. */
  protected readonly $rescueUnits = computed<readonly RescueUnit[]>(() => {
    const board = this.#board.$board();
    const own = this.store.$dispatch()?.dispatchId;
    return (board?.units ?? [])
      .filter((unit) => unit.dispatchId !== own && ACTIVE_STATUSES.has(unit.vehicleStatus))
      .map((unit) => ({ dispatchId: unit.dispatchId, vehicleCode: unit.vehicleCode, rapid: unit.task?.kind === 'RAPID_INTERVENTION', task: unit.task ? taskText(unit.task) : null }));
  });

  protected readonly $rescue = computed(() => {
    if (!this.$rescueScreen()) return null;
    const dispatch = this.store.$dispatch();
    const rescue = dispatch?.rescue;
    if (!rescue) return null;
    const key = `${rescue.maydayId}:${rescue.sentAt}`;
    if (this.#acknowledged().includes(key)) return null;
    const mayday = findMayday(this.$maydays(), rescue.maydayId, this.store.outbox.$maydayAliases());
    if (!mayday || mayday.status !== 'ACTIVE') return null;
    const where = maydayWhere(mayday);
    return {
      key,
      sentAt: rescue.sentAt,
      mayday,
      who: maydayWho(mayday),
      situation: mayday.situation ? SITUATION_LABELS[mayday.situation] : null,
      where: where ? where[0]!.toUpperCase() + where.slice(1) : null,
      people: mayday.people.map((person) => `${person.name}${person.vehicleCode ? ' (' + person.vehicleCode + ')' : ''}${person.located ? ' · ubicado' : ''}`),
    };
  });

  constructor() {
    // «Ir al rescate» suena al aparecer (una vez por envío). Sobre la alarma de salida (`sound` apagado) ya suena el tono
    // de la emergencia, y no se corta.
    let last: string | null = null;
    effect(() => {
      const key = this.$rescue()?.key ?? null;
      if (key && key !== last && untracked(this.$sound)) void this.#tone.play('TRIPLE', { repeat: false });
      last = key;
    });
  }

  /** Declara un MAYDAY con esas personas (desde el control de personal) y abre la hoja. */
  declare(firefighterIds: readonly string[] = []) {
    this.control()?.declare(firefighterIds);
  }

  protected send(event: MaydayEventInput) {
    this.store.event(event);
  }

  protected startCheck() {
    const ids = this.personnel.$personnel()?.people.filter((person) => person.inZone).map((person) => person.firefighterId) ?? [];
    if (ids.length) this.personnel.send({ type: 'ACCOUNTABILITY_STARTED', checkId: crypto.randomUUID(), expectedFirefighterIds: ids });
  }

  protected acknowledge(key: string) {
    this.#acknowledged.update((keys) => [...keys.slice(-19), key]);
    try {
      localStorage.setItem(ACK_KEY, JSON.stringify(this.#acknowledged()));
    } catch {
      // Sin almacenamiento: vale para esta sesión.
    }
  }

  protected clock(iso: string): string {
    return clockTime(iso);
  }
}

function readAcks(): readonly string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ACK_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}
