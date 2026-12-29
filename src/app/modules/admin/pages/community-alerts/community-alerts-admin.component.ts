import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { readApiError } from 'src/app/core/utils';
import {
  COMMUNITY_ALERT_LIMITS,
  CommunityAlertDestinationChannel,
  CommunityAlertSettings,
  CommunityAlertSettingsApi,
  DESTINATION_CHANNEL_LABELS,
} from 'src/app/shared/community-alerts';
import { ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, ToastService } from 'src/ui';

type Row = { id: string; name: string; channel: CommunityAlertDestinationChannel; address: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Administración › «Avisos a la comunidad» (T-151 · contrato 72): los destinos a los que la central y el mando mandan
 * el aviso con un toque (juntas de vecinos, municipio, Carabineros, redes del cuerpo). Cada botón abre WhatsApp o el
 * correo con el texto listo: GERAB no envía nada solo. Hasta 30 destinos.
 */
@Component({
  selector: 'app-community-alerts-admin',
  imports: [ButtonComponent, FieldComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent],
  providers: [CommunityAlertSettingsApi],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-3xl flex-col gap-3.5' },
  template: `
    <h1 app-heading>Avisos a la comunidad</h1>
    @if ($settings(); as settings) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="community-destinations">
        <app-section-label id="community-destinations">Destinos del cuerpo</app-section-label>
        <p class="text-body text-muted-foreground">
          Al publicar un aviso para los vecinos de una zona, la central y el mando lo envían con un toque a estos destinos. Cada botón abre WhatsApp o el correo con el texto listo; nada se envía solo.
        </p>
        @for (row of $rows(); track row.id; let i = $index) {
          <div class="border-border flex flex-col gap-2 border-t pt-3" role="group" [attr.aria-label]="'Destino ' + (i + 1)">
            <div class="grid gap-2 md:grid-cols-[minmax(0,1fr)_9rem]">
              <app-field label="Nombre" [for]="'destination-name-' + i">
                <input app-input [id]="'destination-name-' + i" [attr.maxlength]="limits.destinationName" autocomplete="off" enterkeyhint="next" placeholder="Por ejemplo: Junta de vecinos Villa Los Robles" [value]="row.name" (input)="patch(i, { name: $any($event.target).value })" />
              </app-field>
              <app-field label="Por" [for]="'destination-channel-' + i">
                <select app-select [id]="'destination-channel-' + i" (change)="patch(i, { channel: $any($event.target).value })">
                  @for (channel of channels; track channel) {
                    <option [value]="channel" [selected]="row.channel === channel">{{ channelLabels[channel] }}</option>
                  }
                </select>
              </app-field>
            </div>
            <div class="flex items-end gap-2">
              <app-field class="min-w-0 grow" [label]="row.channel === 'EMAIL' ? 'Correo' : 'Celular'" [for]="'destination-address-' + i" [hint]="row.channel === 'EMAIL' ? null : 'Un celular de Chile: +56 9 1234 5678.'">
                <input
                  app-input
                  [mono]="row.channel === 'WHATSAPP'"
                  [id]="'destination-address-' + i"
                  [attr.type]="row.channel === 'EMAIL' ? 'email' : 'tel'"
                  [attr.inputmode]="row.channel === 'EMAIL' ? 'email' : 'tel'"
                  autocomplete="off"
                  enterkeyhint="done"
                  [placeholder]="row.channel === 'EMAIL' ? 'nombre@municipio.cl' : '+56 9 1234 5678'"
                  [value]="row.address"
                  (input)="patch(i, { address: $any($event.target).value })"
                  (keydown.enter)="save(settings)" />
              </app-field>
              <button app-button type="button" variant="text" class="text-destructive" [attr.aria-label]="'Quitar ' + (row.name || 'el destino ' + (i + 1))" (click)="remove(i)"><app-icon name="trash-2" [size]="20" /></button>
            </div>
          </div>
        } @empty {
          <p class="text-body text-muted-foreground">Todavía no hay destinos. Sin ellos, el aviso igual se copia o se comparte desde el menú del teléfono.</p>
        }
        @if ($rows().length < limits.destinations) {
          <button app-button type="button" variant="text" class="self-start" (click)="add()"><app-icon name="plus" [size]="20" />Agregar destino</button>
        }
        @if (settings.updatedAt) {
          <p class="text-caption text-muted-foreground">Último cambio: {{ day(settings.updatedAt) }}{{ settings.updatedBy?.name ? ' · ' + settings.updatedBy?.name : '' }}</p>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy()" (click)="save(settings)"><app-icon name="save" [size]="20" />Guardar</button>
      </section>
    } @else if ($loadError()) {
      <app-notice variant="warning">No se pudieron cargar los destinos de los avisos.</app-notice>
    } @else {
      <p class="text-body text-muted-foreground" role="status">Cargando…</p>
    }
  `,
})
export class CommunityAlertsAdminComponent {
  readonly #api = inject(CommunityAlertSettingsApi);
  readonly #toast = inject(ToastService);

  protected readonly limits = COMMUNITY_ALERT_LIMITS;
  protected readonly channels: readonly CommunityAlertDestinationChannel[] = ['WHATSAPP', 'EMAIL'];
  protected readonly channelLabels = DESTINATION_CHANNEL_LABELS;

  protected readonly $settings = signal<CommunityAlertSettings | null>(null);
  protected readonly $rows = signal<Row[]>([]);
  protected readonly $loadError = signal(false);
  protected readonly $busy = signal(false);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    this.#load();
  }

  protected patch(index: number, change: Partial<Row>) {
    this.$rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
    this.$error.set(null);
  }

  protected add() {
    const index = this.$rows().length;
    this.$rows.update((rows) => [...rows, { id: crypto.randomUUID(), name: '', channel: 'WHATSAPP', address: '' }]);
    setTimeout(() => document.getElementById(`destination-name-${index}`)?.focus());
  }

  protected remove(index: number) {
    this.$rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected day(iso: string): string {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  protected save(current: CommunityAlertSettings) {
    if (this.$busy()) return;
    const destinations = [];
    for (const [index, row] of this.$rows().entries()) {
      const name = row.name.trim();
      const address = row.channel === 'WHATSAPP' ? chileanMobile(row.address) : row.address.trim();
      if (!name) return this.#invalid(`Falta el nombre del destino ${index + 1}.`, `destination-name-${index}`);
      if (!address || (row.channel === 'EMAIL' && !EMAIL.test(address))) {
        return this.#invalid(row.channel === 'EMAIL' ? `Revisa el correo de ${name}.` : `Revisa el celular de ${name}: +56 9 y 8 números.`, `destination-address-${index}`);
      }
      destinations.push({ id: row.id, name, channel: row.channel, address });
    }
    this.$error.set(null);
    this.$busy.set(true);
    this.#api.save({ version: current.version, destinations }).subscribe({
      next: (saved) => {
        this.$busy.set(false);
        this.#apply(saved);
        this.#toast.show('Destinos guardados.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(false);
        const { code, status, details } = readApiError(error);
        if (code === 'STALE_COMMUNITY_ALERT_SETTINGS') {
          this.#toast.show('Alguien cambió los destinos recién. Cargamos lo vigente: revisa y vuelve a guardar.', 'warning');
          const fresh = details['current'] as CommunityAlertSettings | undefined;
          return fresh ? this.#apply(fresh) : this.#load();
        }
        this.$error.set(status === 400 ? 'Revisa los destinos: algún celular o correo no es válido.' : status === 403 ? 'Para cambiar los destinos hace falta el permiso para configurar el cuerpo.' : status === 0 ? 'No hay conexión. Intenta de nuevo.' : 'No se pudo guardar.');
      },
    });
  }

  #invalid(message: string, field: string) {
    this.$error.set(message);
    document.getElementById(field)?.focus();
  }

  #load() {
    this.#api.get().subscribe({ next: (settings) => this.#apply(settings), error: () => this.$loadError.set(true) });
  }

  #apply(settings: CommunityAlertSettings) {
    this.$settings.set(settings);
    this.$rows.set(settings.destinations.map((d) => ({ id: d.id, name: d.name, channel: d.channel, address: d.address })));
  }
}

/** «9 1234 5678», «+56 9 1234 5678» o «56912345678» → «+56912345678»; si no es un celular de Chile, vacío. */
function chileanMobile(value: string): string {
  const digits = value.replace(/\D/g, '');
  const local = digits.startsWith('56') ? digits.slice(2) : digits;
  return /^9\d{8}$/.test(local) ? `+56${local}` : '';
}
