import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, forkJoin, Observable, of, switchMap } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { findAllIncidentTypes, findAllRadioCodes } from 'src/app/core/api/operations/functions';
import { CommonCodeKind, IncidentTypeNodeResponseDto, MutualAidTenantResponseDto } from 'src/app/core/api/operations/models';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { AGREEMENT_STATUS, CommonCode, MutualAidAgreement, MutualAidApi, mutualAidErrorText, MutualAidSettings, MutualAidSide } from 'src/app/shared/mutual-aid';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  ConfirmService,
  FieldComponent,
  FormSheetComponent,
  HeadingComponent,
  IconComponent,
  InputComponent,
  NoticeComponent,
  SectionLabelComponent,
  ToastService,
  ToggleComponent,
} from 'src/ui';

/** Los cargos que pueden recibir el pedido además de la central. */
const NOTIFY_ROLES = [
  { code: 'COMMANDER', label: 'Comandante' },
  { code: 'SECOND_COMMANDER', label: 'Segundo comandante' },
  { code: 'THIRD_COMMANDER', label: 'Tercer comandante' },
  { code: 'CAPTAIN', label: 'Capitán' },
] as const;

type SideDraft = Readonly<{ mode: 'invite' | 'accept' | 'edit'; agreement: MutualAidAgreement | null; tenant: MutualAidTenantResponseDto | null; centralPhone: string; radioChannel: string; sharePositions: boolean }>;
type OwnCode = Readonly<{ kind: CommonCodeKind; id: string; code: string; name: string; commonCode: string | null }>;
type Option = Readonly<{ id: string; label: string }>;

/**
 * Administración › «Apoyo entre cuerpos» (contrato 61, T-066; `tenant-settings:manage`):
 * - los convenios con otros cuerpos de GERAB (invitar, aceptar, mi lado, suspender, reanudar y terminar);
 * - la clave de la emergencia de apoyo y los cargos que reciben el pedido;
 * - las equivalencias: las claves y claves radiales propias (sin código común de la plantilla) se asocian a uno, para
 *   que el otro cuerpo las vea en su numeración.
 */
@Component({
  selector: 'app-mutual-aid-admin',
  imports: [ButtonComponent, ChipComponent, ChoiceChipComponent, FieldComponent, FormSheetComponent, HeadingComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-3.5 @5xl:grid-cols-[1fr_1fr]' },
  template: `
    <h1 app-heading class="col-span-full">Apoyo entre cuerpos</h1>

    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs col-span-full flex flex-col gap-3 border p-4" aria-labelledby="ma-agreements">
      <div class="flex flex-wrap items-center gap-2">
        <app-section-label id="ma-agreements" class="grow">Convenios · {{ $agreements()?.length ?? 0 }}</app-section-label>
        <button app-button type="button" variant="tonal" (click)="openInvite()"><app-icon name="plus" [size]="18" />Invitar a un cuerpo</button>
      </div>
      <p class="text-body text-muted-foreground">
        Solo se puede pedir apoyo a un cuerpo con convenio activo. El pedido le llega como alarma a su central, con la clave en su numeración; sus carros aparecen solos en tu emergencia
        como unidades externas.
      </p>
      @if ($agreements(); as agreements) {
        <ul class="flex flex-col gap-2">
          @for (agreement of agreements; track agreement.id) {
            @let status = statusMeta[agreement.status];
            <li class="border-border rounded-card flex flex-col gap-2 border p-3" [class.text-muted-foreground]="agreement.status === 'ENDED'">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-body-lg grow font-bold">{{ agreement.tenant.name }}</span>
                <app-chip [variant]="status.variant"><app-icon [name]="status.icon" [size]="14" />{{ pendingLabel(agreement) ?? status.label }}</app-chip>
              </div>
              @if (agreement.theirs; as theirs) {
                <span class="text-body">Su central: <a class="text-accent font-mono underline" [href]="'tel:' + theirs.centralPhone">{{ theirs.centralPhone }}</a>{{ sideExtra(theirs, 'theirs') }}</span>
              }
              @if (agreement.mine; as mine) {
                <span class="text-caption text-muted-foreground">Tu lado: <span class="font-mono">{{ mine.centralPhone }}</span>{{ sideExtra(mine, 'mine') }}</span>
              }
              @if (agreement.status !== 'ENDED') {
                <div class="flex flex-wrap gap-2">
                  @if (agreement.status === 'PENDING' && !agreement.invitedByMe) {
                    <button app-button type="button" variant="primary" (click)="openAccept(agreement)"><app-icon name="handshake" [size]="18" />Aceptar convenio</button>
                  }
                  @if (agreement.mine) {
                    <button app-button type="button" variant="text" (click)="openEdit(agreement)">Editar mi lado</button>
                  }
                  @if (agreement.status === 'ACTIVE') {
                    <button app-button type="button" variant="text" [loading]="$busy() === 'suspend:' + agreement.id" (click)="suspend(agreement)">Suspender</button>
                  }
                  @if (agreement.mine?.status === 'SUSPENDED') {
                    <button app-button type="button" variant="text" [loading]="$busy() === 'resume:' + agreement.id" (click)="resume(agreement)">Reanudar</button>
                  }
                  <button app-button type="button" variant="text" [loading]="$busy() === 'end:' + agreement.id" (click)="end(agreement)">{{ agreement.status === 'PENDING' ? 'Retirar' : 'Terminar' }}</button>
                </div>
              }
            </li>
          } @empty {
            <li class="text-body text-muted-foreground">Todavía no hay convenios. Invita a un cuerpo vecino de GERAB.</li>
          }
        </ul>
      } @else if ($loadError()) {
        <app-notice variant="warning">No se pudieron cargar los convenios. Revisa tu conexión y vuelve a entrar.</app-notice>
      } @else {
        <p class="text-body text-muted-foreground" role="status">Cargando…</p>
      }
    </section>

    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="ma-settings">
      <app-section-label id="ma-settings">Cuando otro cuerpo te pide apoyo</app-section-label>
      @if ($settings(); as settings) {
        <p class="text-body text-muted-foreground">Al aceptar se crea una emergencia propia con esta clave, con su alarma, el despacho de tus carros y su parte.</p>
        <app-field label="Clave de la emergencia de apoyo" for="ma-type-search" [hint]="'Elegida: ' + $supportLabel()">
          <input app-input id="ma-type-search" type="search" enterkeyhint="search" placeholder="Buscar: 10-11" [value]="$typeQuery()" (input)="$typeQuery.set($any($event.target).value)" />
        </app-field>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Clave de la emergencia de apoyo">
          <button app-choice-chip [selected]="$supportTypeId() === null" (click)="$supportTypeId.set(null)">La de la plantilla (10-11-1)</button>
          @for (type of $shownTypes(); track type.id) {
            <button app-choice-chip [selected]="$supportTypeId() === type.id" (click)="$supportTypeId.set(type.id)">{{ type.label }}</button>
          }
        </div>
        <!-- Contrato 62: en una búsqueda se crea una búsqueda de apoyo, con una clave de búsqueda. -->
        <span class="text-label text-muted-foreground">Clave de la búsqueda de apoyo (cuando piden personas para buscar)</span>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Clave de la búsqueda de apoyo">
          <button app-choice-chip [selected]="$supportSearchTypeId() === null" (click)="$supportSearchTypeId.set(null)">Automática (la que traduce la suya, o la 10-8-15)</button>
          @for (type of $searchTypes(); track type.id) {
            <button app-choice-chip [selected]="$supportSearchTypeId() === type.id" (click)="$supportSearchTypeId.set(type.id)">{{ type.label }}</button>
          } @empty {
            <span class="text-caption text-muted-foreground">No hay claves de búsqueda de personas en tu plantilla.</span>
          }
        </div>
        <span class="text-label text-muted-foreground">Reciben el pedido, además de la central</span>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Cargos que reciben el pedido">
          @for (role of roles; track role.code) {
            <button app-choice-chip [selected]="$roleCodes().has(role.code)" (click)="toggleRole(role.code)">{{ role.label }}</button>
          }
        </div>
        @if (settings.updatedAt) {
          <p class="text-caption text-muted-foreground">Guardado {{ updated(settings.updatedAt) }}{{ settings.updatedBy ? ' por ' + settings.updatedBy : '' }}.</p>
        }
        <button app-button type="button" variant="tonal" class="self-start" [loading]="$busy() === 'settings'" (click)="saveSettings(settings)"><app-icon name="save" [size]="18" />Guardar</button>
      } @else {
        <p class="text-body text-muted-foreground" role="status">Cargando…</p>
      }
    </section>

    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4" aria-labelledby="ma-codes">
      <app-section-label id="ma-codes">Equivalencias de claves · {{ $withoutCount() }} sin equivalencia</app-section-label>
      <p class="text-body text-muted-foreground">Las claves de la plantilla RM ya tienen su código común. Las que creó el cuerpo se asocian a uno; si no, el otro cuerpo verá la clave madre o el nombre.</p>
      <ul class="flex flex-col">
        @for (own of $ownCodes(); track own.kind + own.id) {
          <li class="border-border flex flex-wrap items-center gap-2 border-t py-2">
            <div class="flex min-w-0 grow flex-col">
              <span class="text-body"><span class="font-mono font-bold">{{ own.code }}</span> {{ own.name }}</span>
              <span class="text-caption text-muted-foreground">{{ own.kind === 'RADIO_CODE' ? 'Clave radial' : 'Clave' }} · {{ own.commonCode ? 'Equivale a ' + commonLabel(own) : 'Sin equivalencia' }}</span>
            </div>
            <button app-button type="button" [variant]="own.commonCode ? 'text' : 'tonal'" (click)="openCode(own)">{{ own.commonCode ? 'Cambiar' : 'Asociar' }}</button>
          </li>
        } @empty {
          <li class="text-body text-muted-foreground">Todas las claves vienen de la plantilla: no hay nada que asociar.</li>
        }
      </ul>
    </section>

    <app-form-sheet [open]="!!$side()" [title]="sideTitle()" [description]="sideDescription()" (dismiss)="$side.set(null)">
      @if ($side(); as side) {
        @if (side.mode === 'invite') {
          <app-field label="Cuerpo" for="ma-tenant" hint="Escribe 3 letras o más del nombre.">
            <input app-input id="ma-tenant" type="search" enterkeyhint="search" autocomplete="off" [value]="$tenantQuery()" (input)="$tenantQuery.set($any($event.target).value)" />
          </app-field>
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Cuerpo a invitar">
            @for (tenant of $tenants(); track tenant.id) {
              <button app-choice-chip [selected]="side.tenant?.id === tenant.id" (click)="patchSide({ tenant })">{{ tenant.name }}</button>
            }
          </div>
        }
        <app-field label="Teléfono de tu central" for="ma-phone" hint="Lo ve el otro cuerpo para llamar si no responden.">
          <input app-input mono id="ma-phone" type="tel" inputmode="tel" autocomplete="tel" enterkeyhint="next" placeholder="+56 63 221 1111" [value]="side.centralPhone" (input)="patchSide({ centralPhone: $any($event.target).value })" />
        </app-field>
        <app-field label="Canal común (opcional)" for="ma-channel">
          <input app-input id="ma-channel" enterkeyhint="done" placeholder="Canal 3 · común" [value]="side.radioChannel" (input)="patchSide({ radioChannel: $any($event.target).value })" />
        </app-field>
        <div class="flex items-center justify-between gap-3">
          <span class="text-body">Compartir dónde está mi gente durante el apoyo</span>
          <app-toggle ariaLabel="Compartir dónde está mi gente" [checked]="side.sharePositions" (changed)="patchSide({ sharePositions: $event })" />
        </div>
        <p class="text-caption text-muted-foreground">La ubicación de los carros se comparte siempre; la de las personas, solo con esto encendido.</p>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      }
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="$side.set(null)">Cancelar</button>
        <button app-button type="button" variant="primary" [disabled]="!$sideValid()" [loading]="$busy() === 'side'" (click)="saveSide()">{{ sideAction() }}</button>
      </ng-container>
    </app-form-sheet>

    <app-form-sheet [open]="!!$code()" [title]="'Equivalencia de ' + ($code()?.code ?? '')" [description]="$code()?.name ?? null" (dismiss)="$code.set(null)">
      @if ($code(); as own) {
        <app-field label="Buscar en la plantilla RM" for="ma-common">
          <input app-input id="ma-common" type="search" enterkeyhint="search" placeholder="Código o nombre" [value]="$commonQuery()" (input)="$commonQuery.set($any($event.target).value)" />
        </app-field>
        <ul class="flex flex-col" role="radiogroup" aria-label="Código común">
          @for (common of $shownCommon(); track common.code) {
            <li>
              <button type="button" role="radio" [attr.aria-checked]="own.commonCode === common.code" class="border-border active:bg-muted flex min-h-12 w-full items-center gap-2 border-t px-1 py-2 text-left" (click)="setCode(own, common.code)">
                <span class="text-body grow"><span class="font-mono font-bold">{{ common.code }}</span> {{ common.name }}</span>
                @if (own.commonCode === common.code) {
                  <app-icon name="check" [size]="18" class="text-success" />
                }
              </button>
            </li>
          } @empty {
            <li class="text-body text-muted-foreground">Ningún código coincide.</li>
          }
        </ul>
      }
      <ng-container sheetActions>
        @if ($code()?.commonCode) {
          <button app-button type="button" variant="outline" [loading]="$busy() === 'code'" (click)="setCode($code()!, null)">Quitar equivalencia</button>
        }
        <button app-button type="button" variant="outline" (click)="$code.set(null)">Cerrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MutualAidAdminComponent {
  readonly #api = inject(MutualAidApi);
  readonly #operations = inject(OperationsApi);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  protected readonly statusMeta = AGREEMENT_STATUS;
  protected readonly roles = NOTIFY_ROLES;
  protected readonly $agreements = signal<readonly MutualAidAgreement[] | null>(null);
  protected readonly $loadError = signal(false);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);

  // ---------- Convenio ----------
  protected readonly $side = signal<SideDraft | null>(null);
  protected readonly $tenantQuery = signal('');
  protected readonly $tenants = signal<readonly MutualAidTenantResponseDto[]>([]);
  protected readonly $sideValid = computed(() => {
    const side = this.$side();
    return !!side && side.centralPhone.trim().length >= 6 && (side.mode !== 'invite' || !!side.tenant);
  });
  #inviteId: string | null = null;

  // ---------- Ajustes ----------
  protected readonly $settings = signal<MutualAidSettings | null>(null);
  protected readonly $supportTypeId = signal<string | null>(null);
  protected readonly $roleCodes = signal<ReadonlySet<string>>(new Set());
  protected readonly $typeQuery = signal('');
  protected readonly $supportSearchTypeId = signal<string | null>(null);
  readonly #types = signal<readonly IncidentTypeNodeResponseDto[]>([]);
  /** Con texto, las que coinciden; sin texto, la familia 10-11; la elegida siempre. */
  protected readonly $shownTypes = computed<Option[]>(() => {
    const query = normalize(this.$typeQuery());
    const selected = this.$supportTypeId();
    return this.#types()
      .filter((type) => type.id === selected || (query ? normalize(`${type.code} ${type.name}`).includes(query) : /^10-11/.test(type.code)))
      .slice(0, 12)
      .map((type) => ({ id: type.id, label: `${type.code} · ${type.name}` }));
  });
  /** Contrato 62: solo las claves de búsqueda de personas. */
  protected readonly $searchTypes = computed<Option[]>(() =>
    this.#types()
      .filter((type) => type.isSearch)
      .slice(0, 12)
      .map((type) => ({ id: type.id, label: `${type.code} · ${type.name}` })),
  );
  protected readonly $supportLabel = computed(() => {
    const id = this.$supportTypeId() ?? this.$settings()?.effectiveSupportIncidentTypeId;
    const type = this.#types().find((item) => item.id === id);
    return type ? `${type.code} · ${type.name}` : 'la 10-11-1 de la plantilla';
  });

  // ---------- Equivalencias ----------
  protected readonly $ownCodes = signal<readonly OwnCode[]>([]);
  protected readonly $withoutCount = computed(() => this.$ownCodes().filter((own) => !own.commonCode).length);
  readonly #common = signal<Readonly<Record<CommonCodeKind, readonly CommonCode[]>>>({ INCIDENT_TYPE: [], RADIO_CODE: [] });
  protected readonly $code = signal<OwnCode | null>(null);
  protected readonly $commonQuery = signal('');
  protected readonly $shownCommon = computed(() => {
    const own = this.$code();
    if (!own) return [];
    const query = normalize(this.$commonQuery());
    return this.#common()[own.kind].filter((common) => !query || normalize(`${common.code} ${common.name}`).includes(query)).slice(0, 40);
  });

  constructor() {
    this.#loadAgreements();
    this.#loadSettings();
    this.#loadCodes();
    // El otro cuerpo acepta, suspende o termina: se ve al tiro.
    const realtime = inject(RealtimeService);
    realtime
      .watch({ rooms: () => [realtime.tenantRoom()], types: ['mutual-aid.updated'], pollMs: 120_000 })
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#loadAgreements());
    toObservable(this.$tenantQuery)
      .pipe(
        debounceTime(300),
        switchMap((query) => (query.trim().length >= 3 ? this.#api.tenants(query.trim()).pipe(catchError(() => of([]))) : of([]))),
        takeUntilDestroyed(),
      )
      .subscribe((tenants) => this.$tenants.set(tenants));
  }

  // ---------- Convenios ----------
  protected pendingLabel(agreement: MutualAidAgreement): string | null {
    if (agreement.status !== 'PENDING') return null;
    return agreement.invitedByMe ? 'Esperando que acepten' : 'Te invitaron';
  }

  protected sideExtra(side: MutualAidSide, whose: 'mine' | 'theirs'): string {
    const parts = [side.radioChannel, side.sharePositions ? (whose === 'mine' ? 'compartes dónde está tu gente' : 'comparte dónde está su gente') : null, side.status === 'SUSPENDED' ? 'suspendido por ese lado' : null];
    const text = parts.filter(Boolean).join(' · ');
    return text ? ` · ${text}` : '';
  }

  protected openInvite() {
    this.#inviteId = null;
    this.$error.set(null);
    this.$tenantQuery.set('');
    this.$side.set({ mode: 'invite', agreement: null, tenant: null, ...this.#lastSide() });
  }

  protected openAccept(agreement: MutualAidAgreement) {
    this.$error.set(null);
    this.$side.set({ mode: 'accept', agreement, tenant: agreement.tenant, ...this.#lastSide() });
  }

  protected openEdit(agreement: MutualAidAgreement) {
    const mine = agreement.mine!;
    this.$error.set(null);
    this.$side.set({ mode: 'edit', agreement, tenant: agreement.tenant, centralPhone: mine.centralPhone, radioChannel: mine.radioChannel ?? '', sharePositions: mine.sharePositions });
  }

  protected patchSide(patch: Partial<SideDraft>) {
    this.$side.update((side) => side && { ...side, ...patch });
  }

  protected sideTitle() {
    const side = this.$side();
    if (side?.mode === 'invite') return 'Invitar a un cuerpo';
    return side?.mode === 'accept' ? `Aceptar el convenio con ${side.tenant?.name}` : `Tu lado del convenio con ${side?.tenant?.name ?? ''}`;
  }

  protected sideDescription() {
    return this.$side()?.mode === 'invite' ? 'El otro cuerpo lo acepta desde su Administración. Desde entonces se pueden pedir apoyo los dos.' : null;
  }

  protected sideAction() {
    const mode = this.$side()?.mode;
    return mode === 'invite' ? 'Invitar' : mode === 'accept' ? 'Aceptar' : 'Guardar';
  }

  protected saveSide() {
    const side = this.$side();
    if (!side || !this.$sideValid() || this.$busy()) return;
    const body = { centralPhone: side.centralPhone.trim(), radioChannel: side.radioChannel.trim() || null, sharePositions: side.sharePositions };
    this.$busy.set('side');
    this.$error.set(null);
    this.#inviteId ??= crypto.randomUUID();
    let call: Observable<MutualAidAgreement>;
    if (side.mode === 'invite') call = this.#api.invite({ id: this.#inviteId, tenantId: side.tenant!.id, ...body });
    else if (side.mode === 'accept') call = this.#api.accept(side.agreement!.id, body);
    else call = this.#api.updateSide(side.agreement!.id, { ...body, version: side.agreement!.mine!.version });
    call.subscribe({
      next: (agreement) => {
        this.#inviteId = null;
        this.$busy.set(null);
        this.$side.set(null);
        this.#upsert(agreement);
        this.#toast.show(side.mode === 'invite' ? `Invitamos a ${agreement.tenant.name}. Falta que acepten.` : side.mode === 'accept' ? `Convenio con ${agreement.tenant.name} activo.` : 'Guardado.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        const { status, code } = readApiError(error);
        if (status !== 0 && status !== -1) this.#inviteId = null;
        this.$error.set(mutualAidErrorText(error, 'No se pudo guardar. Inténtalo de nuevo.'));
        if (code === 'STALE_UPDATE' || code === 'AGREEMENT_NOT_PENDING') this.#loadAgreements();
      },
    });
  }

  protected async suspend(agreement: MutualAidAgreement) {
    const confirmed = await this.#confirm.ask({
      title: `Suspender el convenio con ${agreement.tenant.name}`,
      message: 'Ninguno de los dos podrá pedir apoyo nuevo. Los apoyos en curso siguen hasta que terminen.',
      confirmText: 'Suspender',
    });
    if (confirmed) this.#act(`suspend:${agreement.id}`, this.#api.suspend(agreement.id), 'Convenio suspendido.');
  }

  protected resume(agreement: MutualAidAgreement) {
    this.#act(`resume:${agreement.id}`, this.#api.resume(agreement.id), 'Convenio reanudado.');
  }

  protected async end(agreement: MutualAidAgreement) {
    const pending = agreement.status === 'PENDING';
    const confirmed = await this.#confirm.ask({
      title: `${pending ? 'Retirar la invitación a' : 'Terminar el convenio con'} ${agreement.tenant.name}`,
      message: 'No se puede deshacer: para volver a pedirse apoyo hay que invitar de nuevo.',
      confirmText: pending ? 'Retirar' : 'Terminar',
      destructive: true,
    });
    if (confirmed) this.#act(`end:${agreement.id}`, this.#api.end(agreement.id), pending ? 'Invitación retirada.' : 'Convenio terminado.');
  }

  #act(key: string, call: Observable<MutualAidAgreement>, text: string) {
    this.$busy.set(key);
    call.subscribe({
      next: (agreement) => {
        this.$busy.set(null);
        this.#upsert(agreement);
        this.#toast.show(text, 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(mutualAidErrorText(error, 'No se pudo guardar. Inténtalo de nuevo.'), 'error');
        this.#loadAgreements();
      },
    });
  }

  /** El teléfono y el canal del último convenio, para no escribirlos de nuevo. */
  #lastSide(): Pick<SideDraft, 'centralPhone' | 'radioChannel' | 'sharePositions'> {
    const mine = this.$agreements()?.find((agreement) => agreement.mine)?.mine;
    return { centralPhone: mine?.centralPhone ?? '', radioChannel: mine?.radioChannel ?? '', sharePositions: false };
  }

  #upsert(agreement: MutualAidAgreement) {
    this.$agreements.update((list) => [agreement, ...(list ?? []).filter((item) => item.id !== agreement.id)]);
  }

  #loadAgreements() {
    this.#api.agreements().subscribe({
      next: (agreements) => {
        this.$agreements.set(agreements);
        this.$loadError.set(false);
      },
      error: () => this.$loadError.set(true),
    });
  }

  // ---------- Ajustes ----------
  protected toggleRole(code: string) {
    this.$roleCodes.update((codes) => {
      const next = new Set(codes);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  protected saveSettings(settings: MutualAidSettings) {
    this.$busy.set('settings');
    this.#api.saveSettings({ supportIncidentTypeId: this.$supportTypeId(), supportSearchIncidentTypeId: this.$supportSearchTypeId(), notifyRoleCodes: [...this.$roleCodes()], version: settings.version }).subscribe({
      next: (saved) => {
        this.$busy.set(null);
        this.#applySettings(saved);
        this.#toast.show('Guardado.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(mutualAidErrorText(error, 'No se pudo guardar. Inténtalo de nuevo.'), 'error');
        if (readApiError(error).code === 'STALE_MUTUAL_AID_SETTINGS') this.#loadSettings();
      },
    });
  }

  protected updated(iso: string) {
    return new Date(iso).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  #loadSettings() {
    this.#api.settings().subscribe({ next: (settings) => this.#applySettings(settings), error: () => undefined });
  }

  #applySettings(settings: MutualAidSettings) {
    this.$settings.set(settings);
    this.$supportTypeId.set(settings.supportIncidentTypeId);
    this.$supportSearchTypeId.set(settings.supportSearchIncidentTypeId);
    this.$roleCodes.set(new Set(settings.notifyRoleCodes));
  }

  // ---------- Equivalencias ----------
  protected commonLabel(own: OwnCode): string {
    const common = this.#common()[own.kind].find((item) => item.code === own.commonCode);
    return common ? `${common.code} · ${common.name}` : (own.commonCode ?? '');
  }

  protected openCode(own: OwnCode) {
    this.$commonQuery.set('');
    this.$code.set(own);
  }

  protected setCode(own: OwnCode, commonCode: string | null) {
    if (this.$busy()) return;
    this.$busy.set('code');
    this.#api.setCommonCode(own.kind, own.id, commonCode).subscribe({
      next: (result) => {
        this.$busy.set(null);
        this.$code.set(null);
        this.$ownCodes.update((list) => list.map((item) => (item.kind === own.kind && item.id === own.id ? { ...item, commonCode: result.commonCode } : item)));
        this.#toast.show(commonCode ? `${own.code} equivale a ${commonCode}.` : `${own.code} quedó sin equivalencia.`, 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(mutualAidErrorText(error, 'No se pudo guardar. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  #loadCodes() {
    forkJoin({
      types: this.#operations.invoke(findAllIncidentTypes).pipe(catchError(() => of([]))),
      radio: this.#operations.invoke(findAllRadioCodes).pipe(catchError(() => of([]))),
      commonTypes: this.#api.commonCodes('INCIDENT_TYPE').pipe(catchError(() => of([]))),
      commonRadio: this.#api.commonCodes('RADIO_CODE').pipe(catchError(() => of([]))),
    }).subscribe(({ types, radio, commonTypes, commonRadio }) => {
      const flat = flatten(types);
      this.#types.set(flat);
      this.#common.set({ INCIDENT_TYPE: commonTypes, RADIO_CODE: commonRadio });
      this.$ownCodes.set([
        ...flat.filter((type) => !type.standardCode).map((type) => ({ kind: 'INCIDENT_TYPE' as const, id: type.id, code: type.code, name: type.name, commonCode: type.commonCode })),
        ...radio.filter((code) => !code.standardCode).map((code) => ({ kind: 'RADIO_CODE' as const, id: code.id, code: code.code, name: code.name, commonCode: code.commonCode })),
      ]);
    });
  }
}

function flatten(nodes: readonly IncidentTypeNodeResponseDto[]): IncidentTypeNodeResponseDto[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
