import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, merge, Subject, tap } from 'rxjs';
import { RealtimeService } from 'src/app/core/services/realtime';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, QrCodeComponent, SectionLabelComponent, ToastService, ToggleComponent } from 'src/ui';
import { FAMILY_LINK_STATUS, FAMILY_MESSAGE_MAX, familyClock, FamilyLink, familyLinkErrorText, familyViewsText, MAX_ACTIVE_FAMILY_LINKS } from './family-links';
import { FamilyLinksApi } from './family-links.api';

type Draft = Readonly<{ link: FamilyLink | null; label: string; phone: string; showName: boolean }>;

/**
 * «Familia» en el tablero de la búsqueda (T-121 · contrato 62): enlaces para la familia con el estado mínimo de la
 * búsqueda (buscando, en pausa o terminó), sin mapa, sectores, indicios ni nombres de voluntarios, y nunca el
 * resultado de un hallazgo. Crear deja el enlace listo para copiar, compartir o mostrar como QR. El mensaje del mando es
 * uno para todos los enlaces. Lo usan la central y quien dirige la búsqueda.
 */
@Component({
  selector: 'app-search-family-links',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, QrCodeComponent, SectionLabelComponent, ToggleComponent],
  providers: [FamilyLinksApi],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section class="bg-card border-border rounded-card flex flex-col gap-3 border p-4" aria-labelledby="family-links-title">
      <div class="flex items-start gap-2">
        <app-icon name="heart" [size]="20" class="text-muted-foreground mt-0.5 shrink-0" />
        <div class="flex grow flex-col">
          <h2 id="family-links-title"><app-section-label>Familia · {{ $activeCount() }} {{ $activeCount() === 1 ? 'enlace activo' : 'enlaces activos' }}</app-section-label></h2>
          <p class="text-caption text-muted-foreground">Ven si se está buscando, en pausa o si terminó, y tu mensaje. Nunca el mapa, los indicios ni el resultado.</p>
        </div>
      </div>

      @if ($editable()) {
        <form class="flex flex-col gap-2" novalidate (submit)="$event.preventDefault(); saveMessage()">
          <app-field label="Mensaje del mando (opcional)" for="family-message" [hint]="$messageHint()">
            <textarea app-input id="family-message" rows="2" [attr.maxlength]="messageMax" enterkeyhint="send" placeholder="Por ejemplo: seguimos de noche con drones. Próxima actualización a las 08:00." [value]="$message()" (input)="$message.set($any($event.target).value)"></textarea>
          </app-field>
          <div class="flex flex-wrap gap-2">
            <button app-button type="submit" variant="tonal" [loading]="$busy() === 'message'" [disabled]="!$messageChanged()"><app-icon name="message-square-text" [size]="18" />Guardar mensaje</button>
            @if ($saved()?.message) {
              <button app-button type="button" variant="text" [disabled]="!!$busy()" (click)="clearMessage()">Quitar mensaje</button>
            }
          </div>
        </form>
      }

      @for (link of $links(); track link.id) {
        @let status = statusMeta[link.status];
        <article class="border-border flex flex-col gap-1.5 border-t pt-2" [class.text-muted-foreground]="link.status !== 'ACTIVE'">
          <div class="flex flex-wrap items-center gap-2">
            <b class="text-body min-w-0 grow">{{ link.label || 'Familia' }}</b>
            <app-chip [variant]="status.variant">{{ status.label }}</app-chip>
          </div>
          <span class="text-caption">Contacto <span class="font-mono">{{ link.contactPhone }}</span> · {{ link.showName ? 'con el nombre' : 'sin el nombre' }} · {{ views(link) }}{{ link.createdBy ? ' · ' + link.createdBy : '' }}</span>
          @if (link.status === 'ACTIVE' && link.url) {
            <div class="flex flex-wrap gap-1">
              <button app-button type="button" variant="text" [attr.aria-label]="'Copiar el enlace de ' + (link.label || 'la familia')" (click)="copy(link)"><app-icon name="copy" [size]="18" />Copiar</button>
              @if (canShare) {
                <button app-button type="button" variant="text" [attr.aria-label]="'Compartir el enlace de ' + (link.label || 'la familia')" (click)="share(link)"><app-icon name="share-2" [size]="18" />Compartir</button>
              }
              <button app-button type="button" variant="text" [attr.aria-pressed]="$qrFor() === link.id" (click)="$qrFor.set($qrFor() === link.id ? null : link.id)"><app-icon name="qr-code" [size]="18" />QR</button>
              @if ($editable()) {
                <button app-button type="button" variant="text" [attr.aria-label]="'Editar el enlace de ' + (link.label || 'la familia')" (click)="openEdit(link)"><app-icon name="pencil" [size]="18" />Editar</button>
                @if ($confirmRevoke() === link.id) {
                  <button app-button type="button" variant="destructive" [loading]="$busy() === link.id" (click)="revoke(link)">Sí, revocar</button>
                  <button app-button type="button" variant="text" (click)="$confirmRevoke.set(null)">No</button>
                } @else {
                  <button app-button type="button" variant="text" [attr.aria-label]="'Revocar el enlace de ' + (link.label || 'la familia')" (click)="$confirmRevoke.set(link.id)"><app-icon name="link-2-off" [size]="18" />Revocar</button>
                }
              }
            </div>
            @if ($qrFor() === link.id) {
              <app-qr-code class="self-center" [value]="link.url" [label]="'Código QR del enlace de ' + (link.label || 'la familia')" [size]="220" />
            }
          }
        </article>
      }

      @if ($editable()) {
        <button app-button type="button" variant="outline" class="self-start" [disabled]="$activeCount() >= maxActive" (click)="openCreate()">
          <app-icon name="link" [size]="18" />Crear enlace para la familia
        </button>
        @if ($activeCount() >= maxActive) {
          <p class="text-caption text-muted-foreground">Hay {{ maxActive }} enlaces activos, el máximo. Revoca uno para crear otro.</p>
        }
      }
    </section>

    <app-form-sheet [open]="!!$draft()" [title]="$draft()?.link ? 'Editar enlace para la familia' : 'Enlace para la familia'" description="Una página con el estado de la búsqueda, sin mapa ni detalles. Vence 24 horas después del cierre." (dismiss)="close()">
      @if ($created(); as link) {
        <div class="flex flex-col gap-3" role="status">
          <p class="text-body"><b>Enlace para {{ link.label || 'la familia' }}</b> · vence 24 h después del cierre</p>
          <p class="text-caption bg-muted rounded-field font-mono break-all select-all px-3 py-2">{{ link.url }}</p>
          <div class="flex flex-wrap gap-2">
            <button app-button type="button" (click)="copy(link)"><app-icon name="copy" [size]="20" />Copiar</button>
            @if (canShare) {
              <button app-button type="button" variant="tonal" (click)="share(link)"><app-icon name="share-2" [size]="20" />Compartir</button>
            }
            <button app-button type="button" variant="tonal" [attr.aria-pressed]="$qrFor() === link.id" (click)="$qrFor.set($qrFor() === link.id ? null : link.id)"><app-icon name="qr-code" [size]="20" />{{ $qrFor() === link.id ? 'Ocultar código QR' : 'Mostrar código QR' }}</button>
          </div>
          @if ($qrFor() === link.id && link.url) {
            <app-qr-code class="self-center" [value]="link.url" [label]="'Código QR del enlace de ' + (link.label || 'la familia')" [size]="240" />
          }
        </div>
      } @else if ($draft(); as draft) {
        <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
          <app-field label="Para quién (solo lo ven ustedes)" for="family-label" hint="Por ejemplo: hija, María.">
            <input app-input id="family-label" maxlength="80" autocomplete="off" enterkeyhint="next" [value]="draft.label" (input)="patch({ label: $any($event.target).value })" />
          </app-field>
          <app-field label="Teléfono para la familia" for="family-phone" hint="El que verá la familia para comunicarse con el cuerpo.">
            <input app-input mono id="family-phone" type="tel" inputmode="tel" autocomplete="off" maxlength="20" enterkeyhint="send" placeholder="+56 9 1234 5678" [value]="draft.phone" (input)="patch({ phone: $any($event.target).value })" />
          </app-field>
          <div class="flex items-center justify-between gap-3">
            <span class="flex flex-col">
              <span class="text-body">Mostrar el nombre de la persona</span>
              <span class="text-caption text-muted-foreground">Sin él dice «la persona buscada». Si el enlace se reenvía, cualquiera lo verá.</span>
            </span>
            <app-toggle ariaLabel="Mostrar el nombre de la persona" [checked]="draft.showName" (changed)="patch({ showName: $event })" />
          </div>
          @if ($problem(); as problem) {
            <app-notice variant="critical">{{ problem }}</app-notice>
          }
        </form>
      }
      <ng-container sheetActions>
        @if ($created()) {
          <button app-button type="button" (click)="close()">Listo</button>
        } @else {
          <button app-button type="button" variant="outline" (click)="close()">Cancelar</button>
          <button app-button type="button" [loading]="$busy() === 'save'" [disabled]="!$draftValid()" (click)="save()"><app-icon name="link" [size]="18" />{{ $draft()?.link ? 'Guardar' : 'Crear enlace' }}</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class SearchFamilyLinksComponent {
  readonly #api = inject(FamilyLinksApi);
  readonly #toast = inject(ToastService);
  readonly #reload = new Subject<void>();

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  /** Con la búsqueda cerrada o sin poder dirigir, solo se leen y se copian. */
  readonly $editable = input(true, { alias: 'editable' });

  protected readonly statusMeta = FAMILY_LINK_STATUS;
  protected readonly maxActive = MAX_ACTIVE_FAMILY_LINKS;
  protected readonly messageMax = FAMILY_MESSAGE_MAX;
  protected readonly canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  protected readonly $links = signal<readonly FamilyLink[]>([]);
  protected readonly $activeCount = computed(() => this.$links().filter((link) => link.status === 'ACTIVE').length);
  protected readonly $draft = signal<Draft | null>(null);
  protected readonly $draftValid = computed(() => (this.$draft()?.phone.replace(/\D/g, '').length ?? 0) >= 8);
  protected readonly $created = signal<FamilyLink | null>(null);
  protected readonly $problem = signal<string | null>(null);
  protected readonly $busy = signal<string | null>(null);
  protected readonly $qrFor = signal<string | null>(null);
  protected readonly $confirmRevoke = signal<string | null>(null);
  /** El mensaje escrito y el último guardado desde esta pantalla (el backend no tiene una ruta para leerlo). */
  protected readonly $message = signal('');
  protected readonly $saved = signal<Readonly<{ message: string | null; at: string | null; by: string | null }> | null>(null);
  protected readonly $messageChanged = computed(() => this.$message().trim() !== (this.$saved()?.message ?? '') && this.$message().trim().length > 0);
  protected readonly $messageHint = computed(() => {
    const saved = this.$saved();
    if (saved?.message) return `Lo ven todos los enlaces. Guardado ${familyClock(saved.at)}${saved.by ? ' por ' + saved.by : ''}.`;
    return 'Lo ven todos los enlaces. Guardar uno nuevo reemplaza el anterior.';
  });

  readonly #id = signal<string | null>(null);
  /** Un id por intento de crear: si se reintenta sin señal, no se crean dos enlaces. */
  #createId: string | null = null;

  constructor() {
    const realtime = inject(RealtimeService);
    const ticks = realtime.watch({ rooms: () => [this.#id() ? `incident:${this.#id()}` : ''], types: ['family-link.updated'], pollMs: 60_000 });
    merge(ticks, this.#reload)
      .pipe(
        exhaustMap(() => {
          const id = this.#id();
          if (!id) return EMPTY;
          return this.#api.list(id).pipe(
            tap((links) => this.$links.set(links)),
            // Sin permiso o sin señal: queda lo último.
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
    effect(() => {
      const id = this.$incidentId();
      untracked(() => {
        this.#id.set(id);
        this.$links.set([]);
        this.$saved.set(null);
        this.$message.set('');
        this.#reload.next();
      });
    });
  }

  protected views(link: FamilyLink) {
    return familyViewsText(link);
  }

  protected patch(patch: Partial<Draft>) {
    this.$draft.update((draft) => draft && { ...draft, ...patch });
  }

  protected openCreate() {
    this.#createId = null;
    this.$created.set(null);
    this.$problem.set(null);
    // El teléfono del último enlace, para no escribirlo de nuevo.
    const phone = this.$links()[0]?.contactPhone ?? '';
    this.$draft.set({ link: null, label: '', phone, showName: false });
    setTimeout(() => document.getElementById('family-label')?.focus());
  }

  protected openEdit(link: FamilyLink) {
    this.$created.set(null);
    this.$problem.set(null);
    this.$draft.set({ link, label: link.label ?? '', phone: link.contactPhone, showName: link.showName });
  }

  protected close() {
    this.$draft.set(null);
    this.$created.set(null);
    this.$problem.set(null);
  }

  protected save() {
    const draft = this.$draft();
    const incidentId = this.#id();
    if (!draft || !incidentId || !this.$draftValid() || this.$busy()) return;
    this.$busy.set('save');
    this.$problem.set(null);
    const label = draft.label.trim() || null;
    const contactPhone = draft.phone.trim();
    if (draft.link) {
      const linkId = draft.link.id;
      this.#api.update(incidentId, linkId, { label, contactPhone, showName: draft.showName }).subscribe({
        next: (link) => {
          this.$busy.set(null);
          this.$links.update((list) => list.map((item) => (item.id === link.id ? link : item)));
          this.close();
          this.#toast.show('Enlace actualizado.', 'success');
        },
        error: (error: unknown) => this.#failed(error, 'No se pudo guardar. Inténtalo de nuevo.'),
      });
      return;
    }
    this.#createId ??= crypto.randomUUID();
    this.#api.create(incidentId, { id: this.#createId, label, contactPhone, showName: draft.showName }).subscribe({
      next: (link) => {
        this.#createId = null;
        this.$busy.set(null);
        this.$links.update((list) => [link, ...list.filter((item) => item.id !== link.id)]);
        this.$created.set(link);
      },
      error: (error: unknown) => {
        const { status } = readApiError(error);
        if (status !== 0 && status !== -1) this.#createId = null;
        this.#failed(error, 'No se pudo crear el enlace. Inténtalo de nuevo.');
      },
    });
  }

  protected revoke(link: FamilyLink) {
    const incidentId = this.#id();
    if (!incidentId) return;
    this.$busy.set(link.id);
    this.#api.revoke(incidentId, link.id).subscribe({
      next: (next) => {
        this.$busy.set(null);
        this.$confirmRevoke.set(null);
        this.$links.update((list) => list.map((item) => (item.id === next.id ? next : item)));
        this.#toast.show('Enlace revocado: ya no se puede abrir.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(familyLinkErrorText(error, 'No se pudo revocar. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  protected saveMessage() {
    const message = this.$message().trim();
    if (!message || !this.$messageChanged()) return;
    this.#setMessage(message);
  }

  protected clearMessage() {
    this.#setMessage(null);
  }

  #setMessage(message: string | null) {
    const incidentId = this.#id();
    if (!incidentId || this.$busy()) return;
    this.$busy.set('message');
    this.#api.setMessage(incidentId, message).subscribe({
      next: (saved) => {
        this.$busy.set(null);
        this.$saved.set(saved);
        this.$message.set(saved.message ?? '');
        this.#toast.show(saved.message ? 'Mensaje guardado: la familia lo ve al actualizar.' : 'Mensaje quitado.', 'success');
      },
      error: (error: unknown) => {
        this.$busy.set(null);
        this.#toast.show(familyLinkErrorText(error, 'No se pudo guardar el mensaje. Inténtalo de nuevo.'), 'error');
      },
    });
  }

  protected async copy(link: FamilyLink) {
    if (!link.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      this.#toast.show('Enlace copiado.', 'success');
    } catch {
      this.#toast.show('No pudimos copiar. Mantén presionado el enlace para copiarlo.', 'warning');
    }
  }

  protected async share(link: FamilyLink) {
    if (!link.url) return;
    try {
      await navigator.share({ title: 'Búsqueda en curso', text: 'Estado de la búsqueda, informado por bomberos. Se actualiza solo.', url: link.url });
    } catch {
      // Cerró el menú de compartir: no es un error.
    }
  }

  #failed(error: unknown, fallback: string) {
    this.$busy.set(null);
    this.$problem.set(familyLinkErrorText(error, fallback));
    this.#reload.next();
  }
}
