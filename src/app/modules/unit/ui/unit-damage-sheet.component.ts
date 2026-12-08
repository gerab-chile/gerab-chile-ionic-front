import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { firstValueFrom } from 'rxjs';
import { FilesService } from 'src/app/core/services/files';
import { DAMAGE_KINDS, DAMAGE_PHOTO_MAX_BYTES, DAMAGE_PHOTO_TYPES, DAMAGE_STATUSES, DamageKind, DamageStatus } from 'src/app/shared/after-fire';
import { ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, ToastService } from 'src/ui';
import { GeoPoint, UnitOutbox, UnitStore, VehicleTabletApi } from '../data-access';

/**
 * «Registrar daño» en la tablet del carro (contrato 56): estado y tipo en botones grandes, el punto del GPS del equipo (o
 * el del carro) y una nota. Sale por la cola sin señal (`DAMAGE_RECORDED`); la foto se sube cuando hay señal, después de
 * que el daño llegó.
 */
@Component({
  selector: 'app-unit-damage-sheet',
  imports: [ButtonComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <app-form-sheet [open]="open()" title="Registrar daño" description="Queda en el catastro para SENAPRED y la municipalidad. Funciona sin señal." [autofocus]="false" (dismiss)="dismiss.emit()">
      <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Cómo quedó">
        @for (s of statuses; track s.value) {
          <button type="button" role="radio" class="rounded-field min-h-20 flex flex-col items-center justify-center gap-1 border-2 p-2" [class.border-primary]="$status() === s.value" [class.border-border]="$status() !== s.value" [attr.aria-checked]="$status() === s.value" (click)="$status.set(s.value)">
            <app-icon [name]="s.icon" [size]="28" />
            <span class="text-body-lg font-bold">{{ s.label }}</span>
          </button>
        }
      </div>
      <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Qué es">
        @for (k of kinds; track k.value) {
          <button app-button type="button" size="lg" role="radio" [variant]="$kind() === k.value ? 'primary' : 'tonal'" [attr.aria-checked]="$kind() === k.value" (click)="$kind.set(k.value)"><app-icon [name]="k.icon" [size]="20" />{{ k.label }}</button>
        }
      </div>
      <p class="text-body flex items-center gap-2">
        <app-icon name="map-pin" [size]="20" />
        @if ($point(); as p) {
          <span class="font-mono">{{ p.lat.toFixed(5) }}, {{ p.lng.toFixed(5) }}</span><span class="text-muted-foreground">{{ $fromGps() ? '· GPS de la tablet' : '· posición del carro' }}</span>
        } @else {
          <span class="text-muted-foreground">Buscando la ubicación…</span>
        }
      </p>
      <app-field label="Nota (opcional)" for="unit-damage-note" hint="Dirección o lo que viste.">
        <input app-input id="unit-damage-note" maxlength="500" autocomplete="off" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
      </app-field>
      <label app-button variant="tonal" size="lg" class="self-start">
        <app-icon name="camera" [size]="22" />{{ $photo() ? 'Cambiar la foto' : 'Sacar una foto' }}
        <input type="file" class="sr-only" accept="image/*" capture="environment" (change)="pickPhoto($any($event.target))" />
      </label>
      @if ($photo(); as photo) {
        <p class="text-caption text-muted-foreground">Foto lista: {{ photo.name }}. Se sube cuando haya señal.</p>
      }
      @if ($error(); as error) {
        <app-notice variant="warning">{{ error }}</app-notice>
      }
      <ng-container sheetActions>
        <button app-button variant="outline" size="lg" type="button" (click)="dismiss.emit()">Cancelar</button>
        <button app-button size="lg" type="button" [disabled]="!$status() || !$point()" (click)="save()">Registrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class UnitDamageSheetComponent {
  readonly #store = inject(UnitStore);
  readonly #outbox = inject(UnitOutbox);
  readonly #api = inject(VehicleTabletApi);
  readonly #files = inject(FilesService);
  readonly #toast = inject(ToastService);

  readonly open = input(false);
  /** La posición del carro, si el GPS de la tablet no responde. */
  readonly vehiclePosition = input<GeoPoint | null>(null);
  readonly dismiss = output<void>();

  protected readonly statuses = DAMAGE_STATUSES;
  protected readonly kinds = DAMAGE_KINDS;
  protected readonly $status = signal<DamageStatus | null>(null);
  protected readonly $kind = signal<DamageKind>('HOME');
  protected readonly $note = signal('');
  protected readonly $gps = signal<GeoPoint | null>(null);
  protected readonly $fromGps = computed(() => !!this.$gps());
  protected readonly $point = computed(() => this.$gps() ?? this.vehiclePosition());
  protected readonly $photo = signal<File | null>(null);
  protected readonly $error = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => {
        this.$status.set(null);
        this.$kind.set('HOME');
        this.$note.set('');
        this.$photo.set(null);
        this.$error.set(null);
        this.$gps.set(null);
        void Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 8_000 })
          .then((p) => this.$gps.set({ lat: p.coords.latitude, lng: p.coords.longitude }))
          .catch(() => undefined);
      });
    });
  }

  protected pickPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!DAMAGE_PHOTO_TYPES.includes(file.type)) return this.$error.set('La foto tiene que ser JPEG, PNG o WEBP.');
    if (file.size > DAMAGE_PHOTO_MAX_BYTES) return this.$error.set('La foto pesa más de 10 MB.');
    this.$error.set(null);
    this.$photo.set(file);
  }

  protected save() {
    const status = this.$status();
    const point = this.$point();
    if (!status || !point) return;
    const id = crypto.randomUUID();
    this.#store.event({ type: 'DAMAGE_RECORDED', damage: { id, kind: this.$kind(), status, point: { lat: point.lat, lng: point.lng }, note: this.$note().trim() || null } });
    const photo = this.$photo();
    this.dismiss.emit();
    this.#toast.show(photo ? 'Daño registrado. La foto se sube cuando haya señal.' : 'Daño registrado.', 'success');
    if (photo) void this.#uploadLater(id, photo);
  }

  /** Espera a que el daño salga de la cola y sube la foto; lo reintenta unos minutos. */
  async #uploadLater(damageId: string, photo: File) {
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, attempt ? 15_000 : 3_000));
      if (this.#outbox.$queue().some((item) => JSON.stringify(item).includes(damageId))) continue;
      try {
        const upload = await firstValueFrom(this.#api.damagePhoto(damageId, { contentType: photo.type, sizeBytes: photo.size, name: photo.name.slice(0, 150) }));
        await this.#files.put(upload.uploadUrl, upload.uploadHeaders, photo);
        await firstValueFrom(this.#api.confirmDamagePhoto(damageId, upload.fileId));
        this.#toast.show('Foto del daño subida.', 'success');
        return;
      } catch {
        // Sin señal o el daño aún no llega: se intenta de nuevo.
      }
    }
    this.#toast.show('No se pudo subir la foto del daño. Agrégala desde el celular del oficial.', 'warning');
  }
}
