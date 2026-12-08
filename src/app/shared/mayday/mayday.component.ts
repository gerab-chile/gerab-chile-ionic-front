import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { AlarmToneService } from 'src/app/core/services/alarm-tone/alarm-tone.service';
import { openEntryOf, Personnel } from 'src/app/shared/personnel';
import { ButtonComponent, IconComponent, MaydayBannerComponent } from 'src/ui';
import { activeMaydays, findMayday, Mayday, maydayDetail, maydayElapsed, MaydayEventInput, maydayTitle } from './mayday';
import { MaydaySheetComponent, RescueUnit } from './mayday-sheet.component';

const SIREN_MS = 6_000;

/**
 * El MAYDAY en una pantalla de la emergencia (contrato 36): la franja roja de cada MAYDAY activo, el botón «Bombero en
 * peligro» (`button`) y la hoja de seguimiento. La sirena suena una vez por cada MAYDAY nuevo que llega a este equipo
 * (no el que se declara aquí ni los que ya estaban al abrir).
 *
 * «Bombero en peligro» declara en el acto (con la persona y su último acceso si viene del control de personal, con
 * `declare(...)`) y abre la hoja para completar. Lo que se toca sale por `send`, que la pantalla envía por su cola.
 */
@Component({
  selector: 'app-mayday',
  imports: [ButtonComponent, IconComponent, MaydayBannerComponent, MaydaySheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex shrink-0 flex-col gap-2' },
  template: `
    <!-- Con más de un MAYDAY, cada franja va en una línea y «Silencio radial» una sola vez: el resto de la pantalla sigue a la vista. -->
    @let several = $active().length > 1;
    @if (several && !$compact()) {
      <p class="text-body-lg text-accent inline-flex items-center gap-2 font-bold" role="status">
        <app-icon name="radio" [size]="20" />{{ $active().length }} MAYDAY activos · silencio radial: solo tráfico de emergencia
      </p>
    }
    @for (mayday of $active(); track mayday.id) {
      <app-mayday-banner [title]="title(mayday)" [detail]="detail(mayday)" [elapsed]="elapsed(mayday)" [drill]="mayday.drill" [compact]="$compact() || several" (open)="open(mayday.id)" />
    }
    @if ($button() && $editable()) {
      <button app-button type="button" variant="destructive" size="lg" class="sm:self-start" (click)="declare()">
        <app-icon name="siren" [size]="22" [strokeWidth]="2.2" />
        Bombero en peligro
      </button>
    }
    <app-mayday-sheet
      [mayday]="$opened()"
      [personnel]="$personnel()"
      [now]="$now()"
      [rescueUnits]="$rescueUnits()"
      [canCommand]="$canCommand()"
      [canStartCheck]="$canStartCheck()"
      [editable]="$editable()"
      (send)="$send.emit($event)"
      (startCheck)="$startCheck.emit()"
      (dismiss)="$openId.set(null)" />
  `,
})
export class MaydayComponent {
  readonly #tone = inject(AlarmToneService);

  /** Los MAYDAY de la emergencia, con lo marcado en este equipo encima. */
  readonly $maydays = input.required<readonly Mayday[]>({ alias: 'maydays' });
  readonly $personnel = input<Personnel | null>(null, { alias: 'personnel' });
  readonly $now = input.required<Date>({ alias: 'now' });
  /** Contrato 57: firefighterId → «Ubicación: en vivo · hace 40 s». */
  readonly $lastSeen = input<Readonly<Record<string, string>>>({}, { alias: 'lastSeen' });
  readonly $rescueUnits = input<readonly RescueUnit[]>([], { alias: 'rescueUnits' });
  readonly $canCommand = input(false, { alias: 'canCommand' });
  readonly $canStartCheck = input(false, { alias: 'canStartCheck' });
  readonly $editable = input(true, { alias: 'editable' });
  readonly $button = input(true, { alias: 'button' });
  readonly $compact = input(false, { alias: 'compact' });
  readonly $sound = input(true, { alias: 'sound' });
  /** MAYDAY declarados aquí que se sumaron a otro activo (`ALREADY_IN_MAYDAY`). */
  readonly $aliases = input<Readonly<Record<string, string>>>({}, { alias: 'aliases' });
  readonly $send = output<MaydayEventInput>({ alias: 'send' });
  readonly $startCheck = output<void>({ alias: 'startCheck' });

  /** Las personas que están en un MAYDAY activo (para «Ver MAYDAY» en el control de personal). */
  readonly $inMayday = computed(() => this.$active().flatMap((mayday) => mayday.people.map((person) => person.firefighterId)));

  protected readonly $openId = signal<string | null>(null);
  readonly #openPeople = signal<readonly string[]>([]);
  protected readonly $active = computed(() => activeMaydays(this.$maydays()));
  protected readonly $opened = computed(() => {
    const id = this.$openId();
    return id ? findMayday(this.$maydays(), id, this.$aliases(), this.#openPeople()) : null;
  });

  /** Los MAYDAY que ya sonaron (o que se declararon aquí). */
  readonly #heard = new Set<string>();

  constructor() {
    const heard = this.#heard;
    let first = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const ids = this.$active().map((mayday) => mayday.id);
      const fresh = ids.filter((id) => !heard.has(id));
      ids.forEach((id) => heard.add(id));
      if (fresh.length && !first && this.$sound()) {
        void this.#tone.play('SIREN', { repeat: true });
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (this.#tone.$playing() === 'SIREN') this.#tone.stop();
        }, SIREN_MS);
      }
      first = false;
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  /** Declara un MAYDAY ahora mismo y abre la hoja. Con personas del control, lleva su último acceso. */
  declare(firefighterIds: readonly string[] = []) {
    // Quien ya está en un MAYDAY activo: se abre ese, no se declara otro.
    const existing = firefighterIds.length ? this.$active().find((mayday) => firefighterIds.every((ffId) => mayday.people.some((person) => person.firefighterId === ffId))) : undefined;
    if (existing) return this.open(existing.id);
    const id = crypto.randomUUID();
    const personnel = this.$personnel();
    let access: string | null = null;
    if (personnel) {
      for (const firefighterId of firefighterIds) {
        access ??= openEntryOf(personnel, firefighterId)?.access ?? personnel.people.find((person) => person.firefighterId === firefighterId)?.lastSeen?.access ?? null;
      }
    }
    // Lo declarado aquí no hace sonar la sirena en este mismo equipo.
    this.#heard.add(id);
    this.$send.emit({ type: 'MAYDAY_DECLARED', mayday: { id, ...(firefighterIds.length ? { firefighterIds: [...firefighterIds] } : {}), ...(access ? { access } : {}) } });
    this.#openPeople.set(firefighterIds);
    this.$openId.set(id);
  }

  open(maydayId: string) {
    this.#openPeople.set([]);
    this.$openId.set(maydayId);
  }

  protected title(mayday: Mayday): string {
    return maydayTitle(mayday);
  }

  protected detail(mayday: Mayday): string | null {
    // Contrato 57: la última posición de quien está en peligro, si comparte su ubicación.
    const seen = mayday.people.map((person) => this.$lastSeen()[person.firefighterId]).find(Boolean);
    return [maydayDetail(mayday), seen].filter(Boolean).join(' · ') || null;
  }

  protected elapsed(mayday: Mayday): string {
    return maydayElapsed(mayday, this.$now());
  }
}
