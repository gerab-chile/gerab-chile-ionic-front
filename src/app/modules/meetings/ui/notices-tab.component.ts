import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, EMPTY, from, switchMap } from 'rxjs';
import { WhoamiService } from 'src/app/core/services/whoami';
import { readApiError } from 'src/app/core/utils';
import {
  Audience,
  companiesText,
  fillTemplate,
  MeetingChannel,
  meetingErrorText,
  MeetingsApi,
  MessageTemplate,
  Notice,
  NOTICE_ATTACHMENT_MAX_BYTES,
  NOTICE_ATTACHMENT_TYPES,
  NoticeReader,
  templateValues,
} from 'src/app/shared/meetings';
import {
  ButtonComponent,
  ChipComponent,
  ChoiceChipComponent,
  EmptyStateComponent,
  FieldComponent,
  IconComponent,
  InputComponent,
  ListSkeletonComponent,
  NoticeComponent,
  SectionLabelComponent,
  SelectComponent,
  ToastService,
} from 'src/ui';
import { AttendanceScopeInfo } from 'src/app/modules/service-record/data-access';
import { AudiencePanelComponent, SpecialtyOption } from './audience-panel.component';

/**
 * Comunicados (contrato 45): un mensaje de la oficialidad a un segmento, con un adjunto opcional (PDF o imagen de hasta
 * 10 MB) y «38 de 52 lo leyeron». Al tocar uno se ve quién lo leyó y quién falta.
 */
@Component({
  selector: 'app-notices-tab',
  imports: [AudiencePanelComponent, ButtonComponent, ChipComponent, ChoiceChipComponent, EmptyStateComponent, FieldComponent, IconComponent, InputComponent, ListSkeletonComponent, NoticeComponent, SectionLabelComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid items-start gap-5 @5xl:grid-cols-[2fr_3fr]' },
  template: `
    <div class="flex flex-col gap-3">
      <button app-button type="button" size="lg" (click)="compose()">
        <app-icon name="plus" [size]="20" />
        Nuevo comunicado
      </button>
      @if ($notices(); as notices) {
        @for (notice of notices; track notice.id) {
          <button
            type="button"
            class="bg-card border-border rounded-card flex flex-col gap-1 border p-4 text-left"
            [class.outline-accent]="$selectedId() === notice.id"
            [class.outline-2]="$selectedId() === notice.id"
            [attr.aria-pressed]="$selectedId() === notice.id"
            (click)="select(notice)">
            <b class="text-body">{{ notice.title }}</b>
            <span class="text-caption text-muted-foreground">{{ day(notice.sentAt) }}{{ notice.attachment ? ' · con adjunto' : '' }}</span>
            <span class="text-caption">{{ notice.readCount }} de {{ notice.invited }} lo leyeron</span>
          </button>
        } @empty {
          <app-empty-state icon="megaphone" title="Sin comunicados" description="Avisa algo a la compañía o al cuerpo con «Nuevo comunicado»." />
        }
      } @else {
        <app-list-skeleton rows="3" label="Cargando los comunicados…" />
      }
    </div>

    @if ($composing()) {
      <div class="grid items-start gap-5 @3xl:grid-cols-2">
        <form id="notice-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
          @if ($templates().length) {
            <app-field label="Usar una plantilla (opcional)" for="notice-template">
              <select app-select id="notice-template" (change)="useTemplate($any($event.target).value)">
                <option value="">Sin plantilla</option>
                @for (template of $templates(); track template.id) {
                  <option [value]="template.id">{{ template.name }}</option>
                }
              </select>
            </app-field>
          }
          <app-field label="Título" for="notice-title" [error]="$titleError()">
            <input app-input id="notice-title" autocomplete="off" maxlength="160" enterkeyhint="next" [value]="$title()" [invalid]="!!$titleError()" (input)="$title.set($any($event.target).value)" />
          </app-field>
          <app-field label="Mensaje" for="notice-body" [error]="$bodyError()">
            <textarea app-input id="notice-body" rows="7" maxlength="4000" [value]="$body()" [invalid]="!!$bodyError()" (input)="$body.set($any($event.target).value)"></textarea>
          </app-field>
          <div class="flex flex-wrap items-center gap-2">
            <button app-button type="button" variant="tonal" (click)="fileInput.click()">
              <app-icon name="paperclip" [size]="20" />
              {{ $file() ? 'Cambiar adjunto' : 'Adjuntar PDF o imagen' }}
            </button>
            <input #fileInput id="notice-file" type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
            @if ($file(); as file) {
              <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
              <button app-button type="button" variant="text" (click)="$file.set(null)">Quitar</button>
            }
          </div>
          @if ($fileError(); as error) {
            <span class="text-caption text-warning">{{ error }}</span>
          }
        </form>
        <div class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-3 border p-4">
          <app-audience-panel
            [(audience)]="$audience"
            [companies]="$scope()?.companies ?? []"
            [specialties]="$specialties()"
            [tenantWide]="$scope()?.tenantWide ?? false"
            [showLeave]="false"
            (previewed)="$total.set($event?.total ?? null)" />
          <app-section-label>Canales</app-section-label>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Canales">
            <button app-choice-chip selected disabled>App (siempre)</button>
            <button app-choice-chip [selected]="$email()" (click)="$email.set(!$email())">Correo</button>
          </div>
          @if ($error(); as error) {
            <app-notice variant="warning">{{ error }}</app-notice>
          }
          <div class="border-border flex flex-col-reverse gap-2 border-t pt-3 @md:flex-row @md:justify-end">
            <button app-button type="button" variant="outline" (click)="$composing.set(false)">Volver</button>
            <button app-button type="submit" form="notice-form" [loading]="$sending()">
              <app-icon name="send" [size]="20" />
              Enviar a {{ $total() ?? '…' }} {{ $total() === 1 ? 'persona' : 'personas' }}
            </button>
          </div>
        </div>
      </div>
    } @else if ($selected(); as notice) {
      <div class="flex flex-col gap-3">
        <span class="font-display text-card-title font-bold">{{ notice.title }}</span>
        <p class="text-body whitespace-pre-line">{{ notice.body }}</p>
        <span class="text-body">{{ notice.readCount }} de {{ notice.invited }} lo leyeron</span>
        <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col border px-4 py-1" aria-label="Lecturas">
          @for (reader of $readers() ?? []; track reader.firefighterId) {
            <div class="border-border flex items-center gap-3 border-b py-2.5 last:border-b-0">
              <span class="text-body grow">{{ reader.name }} · {{ reader.companyNumber }}ª</span>
              @if (reader.readAt) {
                <app-chip variant="success"><app-icon name="check" [size]="14" />Leído {{ day(reader.readAt) }}</app-chip>
              } @else {
                <app-chip variant="warning"><app-icon name="hourglass" [size]="14" />Sin leer</app-chip>
              }
            </div>
          } @empty {
            <span class="text-body text-muted-foreground py-3">{{ $readers() ? 'Sin destinatarios.' : 'Cargando…' }}</span>
          }
        </section>
      </div>
    } @else {
      <app-empty-state class="hidden @5xl:flex" icon="megaphone" title="Elige un comunicado" description="O escribe uno nuevo." />
    }
  `,
})
export class NoticesTabComponent {
  readonly #api = inject(MeetingsApi);
  readonly #toast = inject(ToastService);
  readonly #whoami = inject(WhoamiService);

  readonly $scope = input<AttendanceScopeInfo | null>(null, { alias: 'scope' });
  readonly $specialties = input<readonly SpecialtyOption[]>([], { alias: 'specialties' });
  readonly $templates = input<readonly MessageTemplate[]>([], { alias: 'templates' });
  readonly $refresh = input(0, { alias: 'refresh' });
  /** `?notice=` desde un enlace. */
  readonly $initial = input<string | null>(null, { alias: 'initial' });

  protected readonly $notices = signal<readonly Notice[] | null>(null);
  protected readonly $selectedId = signal<string | null>(null);
  protected readonly $selected = computed(() => this.$notices()?.find((n) => n.id === this.$selectedId()) ?? null);
  protected readonly $readers = signal<readonly NoticeReader[] | null>(null);
  readonly #reload = signal(0);

  protected readonly $composing = signal(false);
  protected readonly $title = signal('');
  protected readonly $body = signal('');
  protected readonly $file = signal<File | null>(null);
  protected readonly $fileError = signal<string | null>(null);
  protected readonly $audience = signal<Audience>({ scope: 'COMPANIES', companyIds: [], membership: ['ACTIVE'] });
  protected readonly $email = signal(false);
  protected readonly $total = signal<number | null>(null);
  protected readonly $titleError = signal<string | null>(null);
  protected readonly $bodyError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $sending = signal(false);
  #id = crypto.randomUUID();

  constructor() {
    effect(() => {
      const initial = this.$initial();
      if (initial) untracked(() => this.$selectedId.set(initial));
    });
    combineLatest([toObservable(this.$refresh), toObservable(this.#reload)])
      .pipe(
        switchMap(() => this.#api.notices().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(),
      )
      .subscribe((notices) => this.$notices.set([...notices].sort((a, b) => b.sentAt.localeCompare(a.sentAt))));
    combineLatest([toObservable(this.$selectedId), toObservable(this.$refresh)])
      .pipe(
        switchMap(([id]) => {
          this.$readers.set(null);
          return id ? this.#api.readers(id).pipe(catchError(() => EMPTY)) : EMPTY;
        }),
        takeUntilDestroyed(),
      )
      .subscribe((readers) => this.$readers.set(readers));
  }

  protected select(notice: Notice) {
    this.$composing.set(false);
    this.$selectedId.set(notice.id);
  }

  protected compose() {
    this.#id = crypto.randomUUID();
    const scope = this.$scope();
    this.$title.set('');
    this.$body.set('');
    this.$file.set(null);
    this.$fileError.set(null);
    this.$email.set(false);
    this.$audience.set({ scope: 'COMPANIES', companyIds: scope?.companies.length === 1 ? [scope.companies[0].id] : [], membership: ['ACTIVE'] });
    this.$titleError.set(null);
    this.$bodyError.set(null);
    this.$error.set(null);
    this.$composing.set(true);
    setTimeout(() => document.getElementById('notice-title')?.focus());
  }

  protected useTemplate(id: string) {
    const template = this.$templates().find((t) => t.id === id);
    if (!template) return;
    const scope = this.$scope();
    const whoami = this.#whoami.$whoami();
    if (template.audience) this.$audience.set({ ...template.audience });
    if (template.channels) this.$email.set(template.channels.includes('EMAIL'));
    const numbers = (this.$audience().companyIds ?? []).map((cid) => scope?.companies.find((c) => c.id === cid)?.number).filter((n): n is number => !!n);
    const values = templateValues({ companies: companiesText(numbers) || (whoami?.user.tenantName ?? ""), tenantName: whoami?.user.tenantName ?? '', convoker: whoami?.roles[0]?.name ?? '' });
    this.$title.set(fillTemplate(template.title, values));
    this.$body.set(fillTemplate(template.body ?? '', values));
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!NOTICE_ATTACHMENT_TYPES.includes(file.type)) return this.$fileError.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > NOTICE_ATTACHMENT_MAX_BYTES) return this.$fileError.set('El archivo pesa más de 10 MB.');
    this.$fileError.set(null);
    this.$file.set(file);
  }

  protected send() {
    const title = this.$title().trim();
    const body = this.$body().trim();
    this.$titleError.set(title ? null : 'Escribe el título.');
    this.$bodyError.set(body ? null : 'Escribe el mensaje.');
    if (this.$titleError() || this.$bodyError() || this.$sending()) return;
    if ((title + body).includes('{{')) return this.$error.set('Quedan variables sin llenar ({{ }}). Edita el texto.');
    if (!this.$total()) return this.$error.set('No hay destinatarios: elige al menos una compañía o cambia los filtros.');
    const file = this.$file();
    const channels: MeetingChannel[] = this.$email() ? ['APP', 'EMAIL'] : ['APP'];
    this.$sending.set(true);
    this.$error.set(null);
    from(file ? this.#api.uploadAttachment(file) : Promise.resolve(null))
      .pipe(switchMap((attachmentFileId) => this.#api.sendNotice({ id: this.#id, title, body, audience: this.$audience(), channels, attachmentFileId })))
      .subscribe({
        next: (notice) => {
          this.$sending.set(false);
          this.$composing.set(false);
          this.#toast.show(`Enviaste el comunicado a ${notice.invited} ${notice.invited === 1 ? 'persona' : 'personas'}.`, 'success');
          this.#reload.update((n) => n + 1);
          this.$selectedId.set(notice.id);
        },
        error: (error) => {
          this.$sending.set(false);
          const { code, status, details } = readApiError(error);
          this.$error.set(meetingErrorText(code, status, details));
        },
      });
  }

  protected day(iso: string) {
    return new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }
}
