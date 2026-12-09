import { booleanAttribute, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Geolocation } from '@capacitor/geolocation';
import { catchError, EMPTY, exhaustMap, finalize, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { WhoamiService } from 'src/app/core/services/whoami';
import { saveFile } from 'src/app/modules/dispatch/data-access';
import { PointPickerSheetComponent } from 'src/app/shared/incident-location';
import { NoteSheetComponent, NoteSheetRequest, printSheet } from 'src/app/shared/service-record';
import {
  ButtonComponent,
  ChipComponent,
  FieldComponent,
  FormSheetComponent,
  IconComponent,
  InputComponent,
  MapPoint,
  NoticeComponent,
  PrintFieldComponent,
  PrintSectionComponent,
  PrintTableComponent,
  PrintTdComponent,
  PrintThComponent,
  PrintTrComponent,
  SectionLabelComponent,
  SegmentedComponent,
  ToastService,
  TplPrintDocumentComponent,
} from 'src/ui';
import { afterFireErrorText, clock, Damage, DAMAGE_KIND_LABELS, DAMAGE_KINDS, DAMAGE_STATUS_LABELS, DAMAGE_STATUSES, DamageKind, Damages, DamageStatus, errorCode } from './after-fire';
import { AfterFireApi, DAMAGE_PHOTO_MAX_BYTES, DAMAGE_PHOTO_TYPES } from './after-fire.api';

interface Draft {
  id: string | null;
  version: number;
  kind: DamageKind;
  status: DamageStatus | null;
  habitable: 'yes' | 'no' | 'unknown';
  people: string;
  address: string;
  note: string;
  point: MapPoint | null;
}

/**
 * «Daños» de un incendio forestal (contrato 56): el conteo («12 viviendas protegidas · 3 con daño · 1 destruida»), la
 * lista con foto y estado (ícono y texto, nunca solo color) y «Registrar daño» con GPS o tocando el mapa. Quien tiene el
 * mando corrige y anula con motivo; la central y Informes solo leen (`editable`). La lista sale impresa para SENAPRED y
 * la municipalidad, y en CSV. Se actualiza con `damage.updated` de la sala de la emergencia.
 */
@Component({
  selector: 'app-damages',
  imports: [
    ButtonComponent,
    ChipComponent,
    FieldComponent,
    FormSheetComponent,
    IconComponent,
    InputComponent,
    NoteSheetComponent,
    NoticeComponent,
    PointPickerSheetComponent,
    PrintFieldComponent,
    PrintSectionComponent,
    PrintTableComponent,
    PrintTdComponent,
    PrintThComponent,
    PrintTrComponent,
    SectionLabelComponent,
    SegmentedComponent,
    TplPrintDocumentComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let data = $damages();
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="grow"><app-section-label>Catastro de daños</app-section-label></h2>
      @if (editable()) {
        <button app-button type="button" (click)="startNew()"><app-icon name="plus" [size]="20" />Registrar daño</button>
      }
    </div>
    @if ($error()) {
      <app-notice variant="warning">{{ $error() }}</app-notice>
    }
    @if (data) {
      <p class="text-body-lg font-bold">{{ data.summaryText || 'Sin daños registrados.' }}</p>
      @if (data.summary.uninhabitable || data.summary.people) {
        <p class="text-body text-muted-foreground">
          {{ data.summary.uninhabitable }} no {{ data.summary.uninhabitable === 1 ? 'habitable' : 'habitables' }} · {{ data.summary.people }} personas afectadas
        </p>
      }
      @if ($active().length) {
        <div class="flex flex-wrap gap-2">
          <button app-button type="button" variant="tonal" (click)="print()"><app-icon name="printer" [size]="18" />Lista para SENAPRED</button>
          <button app-button type="button" variant="text" [loading]="$busy() === 'csv'" (click)="exportCsv()"><app-icon name="download" [size]="18" />CSV</button>
        </div>
      }
      <ul class="flex flex-col gap-2" aria-label="Daños registrados">
        @for (damage of data.items; track damage.id) {
          @let status = statusOf(damage.status);
          <li class="bg-card border-border rounded-card flex flex-col gap-2 border p-3" [class.opacity-60]="damage.voided">
            <div class="flex flex-wrap items-center gap-2">
              <app-icon [name]="kindIcon(damage.kind)" [size]="20" />
              <span class="text-body-lg grow font-bold">{{ kinds[damage.kind] }}{{ damage.address ? ' · ' + damage.address : '' }}</span>
              @if (damage.voided) {
                <app-chip><app-icon name="ban" [size]="14" />Anulado</app-chip>
              } @else {
                <app-chip [variant]="status.chip"><app-icon [name]="status.icon" [size]="14" />{{ status.label }}</app-chip>
              }
            </div>
            <p class="text-body text-muted-foreground">{{ detail(damage) }}</p>
            @if (damage.note) {
              <p class="text-body">{{ damage.note }}</p>
            }
            @if (damage.photos.length) {
              <div class="flex flex-wrap gap-2">
                @for (photo of damage.photos; track photo.fileId) {
                  @if (photo.url) {
                    <a [href]="photo.url" target="_blank" rel="noopener" class="rounded-tile block size-20 overflow-hidden" [attr.aria-label]="'Foto de ' + kinds[damage.kind]">
                      <img [src]="photo.url" alt="" class="size-full object-cover" />
                    </a>
                  }
                }
              </div>
            }
            @if (editable() && !damage.voided) {
              <div class="flex flex-wrap gap-2">
                <label app-button variant="tonal" [attr.aria-disabled]="$busy() === 'photo:' + damage.id || damage.photos.length >= 5">
                  <app-icon name="camera" [size]="18" />{{ $busy() === 'photo:' + damage.id ? 'Subiendo…' : 'Agregar foto' }}
                  <input type="file" class="sr-only" accept="image/*" capture="environment" [disabled]="!!$busy() || damage.photos.length >= 5" (change)="addPhoto(damage, $any($event.target))" />
                </label>
                <button app-button type="button" variant="text" (click)="edit(damage)">Corregir</button>
                <button app-button type="button" variant="text" (click)="$voiding.set(damage)">Anular</button>
              </div>
            }
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Registra cada construcción que viste: protegida, con daño o destruida. Con foto y GPS, SENAPRED y la municipalidad no tienen que volver a preguntar.</li>
        }
      </ul>
    } @else if (!$error()) {
      <p class="text-body text-muted-foreground" role="status">Cargando los daños…</p>
    }

    <app-form-sheet [open]="!!$draft()" [title]="$draft()?.id ? 'Corregir daño' : 'Registrar daño'" [autofocus]="false" (dismiss)="$draft.set(null)">
      @if ($draft(); as draft) {
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Cómo quedó">
          <span class="text-body font-bold">Cómo quedó</span>
          <div class="grid grid-cols-3 gap-2">
            @for (status of statuses; track status.value) {
              <button
                type="button"
                role="radio"
                class="rounded-field min-h-touch flex flex-col items-center gap-1 border-2 p-2 text-center"
                [class.border-primary]="draft.status === status.value"
                [class.border-border]="draft.status !== status.value"
                [attr.aria-checked]="draft.status === status.value"
                (click)="patch({ status: status.value })">
                <app-icon [name]="status.icon" [size]="24" />
                <span class="text-body font-bold">{{ status.label }}</span>
              </button>
            }
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <span class="text-body font-bold">Qué es</span>
          <div class="flex flex-wrap gap-2">
            @for (kind of kindList; track kind.value) {
              <button app-button type="button" [variant]="draft.kind === kind.value ? 'primary' : 'tonal'" [attr.aria-pressed]="draft.kind === kind.value" (click)="patch({ kind: kind.value })">
                <app-icon [name]="kind.icon" [size]="18" />{{ kind.label }}
              </button>
            }
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <span class="text-body font-bold">Dónde</span>
          @if (draft.point) {
            <p class="text-body flex items-center gap-2"><app-icon name="map-pin" [size]="18" /><span class="font-mono">{{ draft.point.lat.toFixed(5) }}, {{ draft.point.lng.toFixed(5) }}</span></p>
          } @else {
            <p class="text-body text-muted-foreground">Falta el punto: usa tu ubicación o márcalo en el mapa.</p>
          }
          <div class="flex flex-wrap gap-2">
            <button app-button type="button" variant="tonal" [loading]="$locating()" (click)="locate()"><app-icon name="locate-fixed" [size]="18" />Estoy en el lugar</button>
            <button app-button type="button" variant="tonal" (click)="$picking.set(true)"><app-icon name="map-pin" [size]="18" />Marcar en el mapa</button>
          </div>
        </div>
        <app-field label="Dirección (opcional)" for="damage-address" hint="Por ejemplo: Camino Los Robles 1450.">
          <input app-input id="damage-address" maxlength="200" autocomplete="off" enterkeyhint="next" [value]="draft.address" (input)="patch({ address: $any($event.target).value })" />
        </app-field>
        <span class="text-body font-bold">¿Habitable?</span>
        <app-segmented label="¿Habitable?" [options]="habitableOptions" [value]="draft.habitable" (valueChange)="patch({ habitable: $event })" />
        <app-field label="Personas que vivían ahí (opcional)" for="damage-people">
          <input app-input mono id="damage-people" type="number" inputmode="numeric" min="0" class="w-28" [value]="draft.people" (input)="patch({ people: $any($event.target).value })" />
        </app-field>
        <app-field label="Nota (opcional)" for="damage-note" hint="Por ejemplo: se quemó el techo; la familia está en el albergue.">
          <input app-input id="damage-note" maxlength="500" autocomplete="off" enterkeyhint="done" [value]="draft.note" (input)="patch({ note: $any($event.target).value })" />
        </app-field>
        @if ($sheetError(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button variant="outline" type="button" (click)="$draft.set(null)">Cancelar</button>
        <button app-button type="button" [loading]="$busy() === 'save'" [disabled]="!$draft()?.status || !$draft()?.point" (click)="save()">{{ $draft()?.id ? 'Guardar' : 'Registrar' }}</button>
      </ng-container>
    </app-form-sheet>

    <app-point-picker-sheet [open]="$picking()" [point]="$draft()?.point ?? null" [near]="near()" label="Dónde está la construcción" (picked)="picked($event)" (dismiss)="$picking.set(false)" />
    <app-note-sheet [request]="$voidRequest()" [busy]="$busy() === 'void'" (send)="voidDamage($event)" (dismiss)="$voiding.set(null)" />

    <!-- La lista impresa para SENAPRED y la municipalidad. -->
    <div #sheet class="hidden">
      @if (data) {
        <app-tpl-print-document [tenantName]="$tenantName()" [crestUrl]="$crestUrl()" docType="Catastro de daños" [code]="incidentCode()" [title]="'Catastro de daños · ' + (title() || 'Incendio forestal')" [subtitle]="data.summaryText">
          <div printMeta class="grid grid-cols-4 gap-2">
            <app-print-field label="Protegidas" mono>{{ data.summary.protected }}</app-print-field>
            <app-print-field label="Con daño" mono>{{ data.summary.affected }}</app-print-field>
            <app-print-field label="Destruidas" mono>{{ data.summary.destroyed }}</app-print-field>
            <app-print-field label="No habitables" mono>{{ data.summary.uninhabitable }}</app-print-field>
          </div>
          <app-print-section label="Construcciones">
            <table app-print-table>
              <thead>
                <tr app-print-tr>
                  <th app-print-th>N°</th>
                  <th app-print-th>Tipo</th>
                  <th app-print-th>Estado</th>
                  <th app-print-th>Habitable</th>
                  <th app-print-th>Personas</th>
                  <th app-print-th>Dirección y coordenadas</th>
                  <th app-print-th>Nota</th>
                </tr>
              </thead>
              <tbody>
                @for (damage of $active(); track damage.id; let i = $index) {
                  <tr app-print-tr>
                    <td app-print-td>{{ i + 1 }}</td>
                    <td app-print-td>{{ kinds[damage.kind] }}</td>
                    <td app-print-td>{{ statusLabels[damage.status] }}</td>
                    <td app-print-td>{{ damage.habitable === null ? '—' : damage.habitable ? 'Sí' : 'No' }}</td>
                    <td app-print-td>{{ damage.people ?? '—' }}</td>
                    <td app-print-td>{{ damage.address || '' }} {{ damage.point.lat.toFixed(5) }}, {{ damage.point.lng.toFixed(5) }}</td>
                    <td app-print-td>{{ damage.note || '' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </app-print-section>
          @if ($withPhotos().length) {
            <app-print-section label="Fotos">
              <div class="grid grid-cols-3 gap-3">
                @for (item of $withPhotos(); track item.url) {
                  <figure class="flex flex-col gap-1">
                    <img [src]="item.url" alt="" class="aspect-4/3 w-full object-cover" />
                    <figcaption class="text-caption">N° {{ item.index }} · {{ item.label }}</figcaption>
                  </figure>
                }
              </div>
            </app-print-section>
          }
        </app-tpl-print-document>
      }
    </div>
  `,
})
export class DamagesComponent {
  readonly #api = inject(AfterFireApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);
  readonly #realtime = inject(RealtimeService);

  readonly incidentId = input.required<string>();
  readonly editable = input(false, { transform: booleanAttribute });
  /** El punto de la emergencia: centro del mapa al marcar. */
  readonly near = input<MapPoint | null>(null);
  /** «N° 245» o «S-12», para el impreso. */
  readonly incidentCode = input<string | null>(null);
  readonly title = input<string | null>(null);

  protected readonly kinds = DAMAGE_KIND_LABELS;
  protected readonly kindList = DAMAGE_KINDS;
  protected readonly statuses = DAMAGE_STATUSES;
  protected readonly statusLabels = DAMAGE_STATUS_LABELS;
  protected readonly habitableOptions = [
    { value: 'unknown' as const, label: 'No se sabe' },
    { value: 'yes' as const, label: 'Sí' },
    { value: 'no' as const, label: 'No' },
  ];
  protected readonly $damages = signal<Damages | null>(null);
  protected readonly $active = computed(() => (this.$damages()?.items ?? []).filter((d) => !d.voided));
  protected readonly $withPhotos = computed(() =>
    this.$active().flatMap((damage, i) => damage.photos.filter((p) => p.url).map((p) => ({ url: p.url!, index: i + 1, label: `${DAMAGE_KIND_LABELS[damage.kind]} · ${DAMAGE_STATUS_LABELS[damage.status]}` }))),
  );
  protected readonly $error = signal<string | null>(null);
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $sheetError = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $locating = signal(false);
  protected readonly $picking = signal(false);
  protected readonly $voiding = signal<Damage | null>(null);
  protected readonly $voidRequest = computed<NoteSheetRequest | null>(() => {
    const damage = this.$voiding();
    return damage ? { title: 'Anular el registro', description: `${DAMAGE_KIND_LABELS[damage.kind]} · ${DAMAGE_STATUS_LABELS[damage.status]}`, label: 'Motivo', hint: 'Por ejemplo: quedó repetido.', required: true, confirm: 'Anular', variant: 'primary' } : null;
  });
  protected readonly $tenantName = computed(() => this.#whoami.$whoami()?.user.tenantName ?? '');
  protected readonly $crestUrl = computed(() => this.#whoami.$whoami()?.user.tenantLogoUrl ?? null);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  /** La sala de la emergencia: se llena cuando llega el input (no se puede leer en el constructor). */
  readonly #room = signal('');

  constructor() {
    this.#realtime
      .watch({ rooms: () => [this.#room()], types: ['damage.updated'], pollMs: 60_000 })
      .pipe(
        exhaustMap(() => (this.#room() ? this.#load() : EMPTY)),
        takeUntilDestroyed(),
      )
      .subscribe();
    effect(() => {
      this.#room.set(`incident:${this.incidentId()}`);
      untracked(() => this.reload());
    });
  }

  reload() {
    this.#load().subscribe();
  }

  #load() {
    return this.#api.damages(this.incidentId()).pipe(
      catchError((error: unknown) => {
        this.$error.set(errorCode(error) === 'WILDFIRE_NOT_ACTIVE' ? 'Esta emergencia no tiene modo forestal: no lleva catastro de daños.' : this.$damages() ? null : 'No pudimos cargar los daños.');
        return EMPTY;
      }),
      tap((damages) => {
        this.$damages.set(damages);
        this.$error.set(null);
      }),
    );
  }

  protected statusOf(status: DamageStatus) {
    return DAMAGE_STATUSES.find((s) => s.value === status)!;
  }

  protected kindIcon(kind: DamageKind): string {
    return DAMAGE_KINDS.find((k) => k.value === kind)?.icon ?? 'house';
  }

  protected detail(damage: Damage): string {
    return [
      damage.habitable === null ? null : damage.habitable ? 'Habitable' : 'No habitable',
      damage.people !== null ? `${damage.people} ${damage.people === 1 ? 'persona' : 'personas'}` : null,
      damage.interfaceZone ? `Zona ${damage.interfaceZone.name}` : null,
      `${damage.source === 'VEHICLE_TABLET' ? 'Tablet · ' : ''}${damage.recordedBy} · ${clock(damage.occurredAt)}`,
      damage.voided && damage.voidReason ? `Anulado: ${damage.voidReason}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected startNew() {
    this.$sheetError.set(null);
    this.$draft.set({ id: null, version: 0, kind: 'HOME', status: null, habitable: 'unknown', people: '', address: '', note: '', point: null });
    this.locate();
  }

  protected edit(damage: Damage) {
    this.$sheetError.set(null);
    this.$draft.set({
      id: damage.id,
      version: damage.version,
      kind: damage.kind,
      status: damage.status,
      habitable: damage.habitable === null ? 'unknown' : damage.habitable ? 'yes' : 'no',
      people: damage.people?.toString() ?? '',
      address: damage.address ?? '',
      note: damage.note ?? '',
      point: { ...damage.point },
    });
  }

  protected patch(change: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...change });
    this.$sheetError.set(null);
  }

  protected async locate() {
    this.$locating.set(true);
    try {
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10_000 });
      this.patch({ point: { lat: position.coords.latitude, lng: position.coords.longitude } });
    } catch {
      if (this.$draft() && !this.$draft()!.point) this.$sheetError.set('No pudimos usar tu ubicación. Márcalo en el mapa.');
    } finally {
      this.$locating.set(false);
    }
  }

  protected picked(point: MapPoint) {
    this.$picking.set(false);
    this.patch({ point });
  }

  protected save() {
    const draft = this.$draft();
    if (!draft?.status || !draft.point || this.$busy()) return;
    const people = draft.people.trim() === '' ? null : Math.max(0, Math.round(Number(draft.people)));
    const body = {
      kind: draft.kind,
      status: draft.status,
      point: { lat: draft.point.lat, lng: draft.point.lng },
      address: draft.address.trim() || null,
      note: draft.note.trim() || null,
      habitable: draft.habitable === 'unknown' ? null : draft.habitable === 'yes',
      people,
    };
    this.$busy.set('save');
    const call = draft.id
      ? this.#api.updateDamage(this.incidentId(), draft.id, { ...body, version: draft.version })
      : this.#api.createDamage(this.incidentId(), { id: crypto.randomUUID(), ...body, occurredAt: new Date().toISOString() });
    call.pipe(finalize(() => this.$busy.set(null))).subscribe({
      next: () => {
        this.$draft.set(null);
        this.#toast.show(draft.id ? 'Daño corregido.' : 'Daño registrado. Agrega una foto si puedes.', 'success');
        this.reload();
      },
      error: (error: unknown) => {
        this.$sheetError.set(afterFireErrorText(error));
        if (errorCode(error) === 'STALE_UPDATE') this.reload();
      },
    });
  }

  protected voidDamage(reason: string | null) {
    const damage = this.$voiding();
    if (!damage || !reason?.trim()) return;
    this.$busy.set('void');
    this.#api
      .voidDamage(this.incidentId(), damage.id, reason.trim())
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({
        next: () => {
          this.$voiding.set(null);
          this.#toast.show('Registro anulado.', 'success');
          this.reload();
        },
        error: (error: unknown) => this.#toast.show(afterFireErrorText(error), 'error'),
      });
  }

  protected async addPhoto(damage: Damage, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!DAMAGE_PHOTO_TYPES.includes(file.type)) return this.#toast.show('Sube una foto JPEG, PNG o WEBP.', 'warning');
    if (file.size > DAMAGE_PHOTO_MAX_BYTES) return this.#toast.show('La foto pesa más de 10 MB.', 'warning');
    this.$busy.set(`photo:${damage.id}`);
    try {
      await this.#api.uploadPhoto(this.incidentId(), damage.id, file);
      this.#toast.show('Foto agregada.', 'success');
      this.reload();
    } catch (error) {
      this.#toast.show(afterFireErrorText(error, 'No pudimos subir la foto. Inténtalo de nuevo.'), 'error');
    } finally {
      this.$busy.set(null);
    }
  }

  protected exportCsv() {
    this.$busy.set('csv');
    this.#api
      .exportDamages(this.incidentId(), `danos-${this.incidentCode() ?? this.incidentId()}.csv`)
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: (file) => saveFile(file), error: (error: unknown) => this.#toast.show(afterFireErrorText(error, 'No se pudo descargar el CSV.'), 'error') });
  }

  protected print() {
    printSheet(this.sheet()?.nativeElement.firstElementChild, `Catastro de daños ${this.incidentCode() ?? ''}`, { footer: true, landscape: true });
  }
}
