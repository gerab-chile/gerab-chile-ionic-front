import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { countPdfPages, EditorMaterial, LearningApi, learningErrorText, MATERIAL_TYPES, MaterialVersion, sizeText } from 'src/app/shared/learning';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, SegmentedOption, ToastService, ToggleComponent } from 'src/ui';

type Kind = 'FILE' | 'LINK' | 'TEXT';
interface Upload {
  file: File;
  title: string;
  state: 'waiting' | 'uploading' | 'done' | 'error';
  error?: string;
}
const KINDS: SegmentedOption<Kind>[] = [
  { value: 'FILE', label: 'Archivos' },
  { value: 'LINK', label: 'Enlace' },
  { value: 'TEXT', label: 'Texto' },
];
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,video/mp4';

/** «Manual del ERA.pdf» → «Manual del ERA». */
function titleOf(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

/** El tipo y el tamaño permitidos (el backend vuelve a validar). */
function checkFile(file: File): string | null {
  const max = MATERIAL_TYPES[file.type];
  if (!max) return 'Tipo no permitido (PDF, JPEG, PNG, WEBP o MP4).';
  if (file.size > max) return `Pesa más de ${sizeText(max)}.`;
  return null;
}

/**
 * «Agregar material» a una lección (contrato 49): varios archivos a la vez (PDF, imágenes o videos MP4, con el avance de
 * cada uno), un enlace https o un texto. El título de cada archivo sale de su nombre y se puede cambiar. Las páginas de
 * un PDF se cuentan en el equipo con pdf.js.
 */
@Component({
  selector: 'app-material-add-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SegmentedComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$lessonId()" title="Agregar material" [description]="$lessonTitle()" [autofocus]="false" (dismiss)="dismiss.emit()">
      <form id="material-add-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-segmented label="Tipo de material" [options]="kinds" [(value)]="$kind" />
        @if ($kind() === 'FILE') {
          <button app-button type="button" variant="tonal" class="self-start" (click)="fileInput.click()">
            <app-icon name="upload" [size]="20" />
            Elegir archivos
          </button>
          <input #fileInput type="file" multiple class="sr-only" tabindex="-1" aria-hidden="true" [accept]="accept" (change)="pick($any($event.target))" />
          <span class="text-caption text-muted-foreground">PDF e imágenes hasta 25 MB; videos MP4 hasta 100 MB. Para videos largos, usa un enlace.</span>
          @for (upload of $uploads(); track $index; let i = $index) {
            <div class="border-border flex flex-wrap items-center gap-2 border-t pt-2">
              <input app-input class="min-w-0 grow basis-48" [attr.aria-label]="'Título de ' + upload.file.name" [value]="upload.title" [disabled]="upload.state !== 'waiting'" (input)="setTitle(i, $any($event.target).value)" />
              <span class="text-caption text-muted-foreground">{{ size(upload.file.size) }}</span>
              @switch (upload.state) {
                @case ('uploading') {
                  <app-chip variant="info"><app-icon name="upload" [size]="14" />Subiendo…</app-chip>
                }
                @case ('done') {
                  <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Listo</app-chip>
                }
                @case ('error') {
                  <app-chip variant="critical"><app-icon name="x" [size]="14" />{{ upload.error }}</app-chip>
                }
                @default {
                  <button app-button type="button" variant="text" (click)="remove(i)">Quitar</button>
                }
              }
            </div>
          }
        } @else {
          <app-field label="Título" for="material-title" [error]="$titleError()">
            <input app-input id="material-title" autocomplete="off" maxlength="160" enterkeyhint="next" [value]="$title()" [invalid]="!!$titleError()" (input)="$title.set($any($event.target).value)" />
          </app-field>
          @if ($kind() === 'LINK') {
            <app-field label="Enlace (https)" for="material-url" [error]="$urlError()">
              <input app-input id="material-url" type="url" inputmode="url" autocomplete="off" placeholder="https://" enterkeyhint="done" [value]="$url()" [invalid]="!!$urlError()" (input)="$url.set($any($event.target).value)" />
            </app-field>
          } @else {
            <app-field label="Texto" for="material-text">
              <textarea app-input id="material-text" rows="6" maxlength="4000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
            </app-field>
          }
        }
        @if ($kind() === 'FILE') {
          <div class="min-h-touch text-body flex items-center gap-2">
            <app-toggle ariaLabel="Se puede descargar" [checked]="$downloadable()" (changed)="$downloadable.set($event)" />
            Se puede descargar
          </div>
        }
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">{{ $doneCount() ? 'Cerrar' : 'Volver' }}</button>
        <button app-button type="submit" form="material-add-form" [loading]="$saving()" [disabled]="$kind() === 'FILE' && !$pendingCount()">
          {{ $kind() === 'FILE' ? 'Subir ' + $pendingCount() : 'Agregar' }}
        </button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MaterialAddSheetComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);

  readonly $lessonId = input<string | null>(null, { alias: 'lessonId' });
  readonly $lessonTitle = input<string>('', { alias: 'lessonTitle' });
  readonly added = output<void>();
  readonly dismiss = output<void>();

  protected readonly kinds = KINDS;
  protected readonly accept = ACCEPT;
  protected readonly $kind = signal<Kind>('FILE');
  protected readonly $uploads = signal<Upload[]>([]);
  protected readonly $title = signal('');
  protected readonly $url = signal('');
  protected readonly $text = signal('');
  protected readonly $downloadable = signal(true);
  protected readonly $titleError = signal<string | null>(null);
  protected readonly $urlError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $pendingCount = computed(() => this.$uploads().filter((u) => u.state === 'waiting').length);
  protected readonly $doneCount = computed(() => this.$uploads().filter((u) => u.state === 'done').length);

  constructor() {
    effect(() => {
      if (!this.$lessonId()) return;
      untracked(() => {
        this.$kind.set('FILE');
        this.$uploads.set([]);
        this.$title.set('');
        this.$url.set('');
        this.$text.set('');
        this.$downloadable.set(true);
        this.$titleError.set(null);
        this.$urlError.set(null);
        this.$error.set(null);
      });
    });
  }

  protected pick(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.$uploads.update((list) => [
      ...list,
      ...files.map((file) => {
        const problem = checkFile(file);
        return { file, title: titleOf(file.name), state: problem ? ('error' as const) : ('waiting' as const), error: problem ?? undefined };
      }),
    ]);
  }

  protected setTitle(index: number, title: string) {
    this.$uploads.update((list) => list.map((u, i) => (i === index ? { ...u, title } : u)));
  }

  protected remove(index: number) {
    this.$uploads.update((list) => list.filter((_, i) => i !== index));
  }

  protected async save() {
    const lessonId = this.$lessonId();
    if (!lessonId || this.$saving()) return;
    this.$error.set(null);
    if (this.$kind() !== 'FILE') return this.#saveSimple(lessonId);
    this.$saving.set(true);
    // Uno por uno: el avance de cada archivo se ve y un error no detiene a los demás.
    for (let i = 0; i < this.$uploads().length; i++) {
      const upload = this.$uploads()[i];
      if (upload.state !== 'waiting') continue;
      this.#setState(i, 'uploading');
      try {
        const [fileId, pages] = await Promise.all([this.#api.upload(upload.file), countPdfPages(upload.file)]);
        await firstValueFrom(this.#api.addMaterial(lessonId, { kind: 'FILE', title: upload.title.trim() || titleOf(upload.file.name), fileId, pages, downloadable: this.$downloadable() }));
        this.#setState(i, 'done');
      } catch (error) {
        const { code, status, details } = readApiError(error);
        this.#setState(i, 'error', learningErrorText(code, status, details));
      }
    }
    this.$saving.set(false);
    const done = this.$doneCount();
    if (done) {
      this.#toast.show(`Subiste ${done} ${done === 1 ? 'archivo' : 'archivos'}.`, 'success');
      this.added.emit();
    }
  }

  async #saveSimple(lessonId: string) {
    const title = this.$title().trim();
    const kind = this.$kind();
    this.$titleError.set(title ? null : 'Escribe el título.');
    this.$urlError.set(kind === 'LINK' && !/^https:\/\/\S+$/.test(this.$url().trim()) ? 'El enlace tiene que empezar con https://.' : null);
    if (this.$titleError() || this.$urlError()) return;
    if (kind === 'TEXT' && !this.$text().trim()) return this.$error.set('Escribe el texto.');
    this.$saving.set(true);
    try {
      await firstValueFrom(this.#api.addMaterial(lessonId, kind === 'LINK' ? { kind, title, url: this.$url().trim() } : { kind, title, text: this.$text().trim() }));
      this.#toast.show(`Agregaste «${title}».`, 'success');
      this.added.emit();
      this.dismiss.emit();
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(learningErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  #setState(index: number, state: Upload['state'], error?: string) {
    this.$uploads.update((list) => list.map((u, i) => (i === index ? { ...u, state, error } : u)));
  }

  protected size = sizeText;
}

/**
 * «Subir versión nueva» de un material (contrato 49): el archivo, el enlace o el texto nuevo, la nota («Se actualizó la
 * tabla de presiones») y «Cambio importante»: vuelve a «sin ver» y avisa a quienes ya lo habían visto.
 */
@Component({
  selector: 'app-material-version-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, ToggleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$material()" title="Subir versión nueva" [description]="$material() ? $material()!.title + ' · hoy v' + $material()!.contentVersion : null" (dismiss)="dismiss.emit()">
      <form id="material-version-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @switch ($material()?.kind) {
          @case ('FILE') {
            <div class="flex flex-wrap items-center gap-2">
              <button app-button type="button" variant="tonal" (click)="versionFile.click()">
                <app-icon name="upload" [size]="20" />
                {{ $file() ? 'Cambiar archivo' : 'Elegir archivo' }}
              </button>
              <input #versionFile type="file" class="sr-only" tabindex="-1" aria-hidden="true" [accept]="accept" (change)="pick($any($event.target))" />
              @if ($file(); as file) {
                <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
              }
            </div>
          }
          @case ('LINK') {
            <app-field label="Enlace nuevo (https)" for="version-url">
              <input app-input id="version-url" type="url" inputmode="url" autocomplete="off" [value]="$url()" (input)="$url.set($any($event.target).value)" />
            </app-field>
          }
          @case ('TEXT') {
            <app-field label="Texto nuevo" for="version-text">
              <textarea app-input id="version-text" rows="6" maxlength="4000" [value]="$text()" (input)="$text.set($any($event.target).value)"></textarea>
            </app-field>
          }
        }
        <app-field label="Qué cambió" for="version-note" hint="Por ejemplo: se actualizó la tabla de presiones.">
          <input app-input id="version-note" autocomplete="off" maxlength="200" enterkeyhint="done" [value]="$note()" (input)="$note.set($any($event.target).value)" />
        </app-field>
        <div class="min-h-touch text-body flex items-center gap-2">
          <app-toggle ariaLabel="Cambio importante" [checked]="$major()" (changed)="$major.set($event)" />
          <span class="flex flex-col">
            Cambio importante
            <span class="text-caption text-muted-foreground">Vuelve a «sin ver» y avisa a quienes ya lo habían visto.</span>
          </span>
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="material-version-form" [loading]="$saving()">Subir versión</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MaterialVersionSheetComponent {
  readonly #api = inject(LearningApi);
  readonly #toast = inject(ToastService);

  readonly $material = input<EditorMaterial | null>(null, { alias: 'material' });
  readonly saved = output<void>();
  readonly dismiss = output<void>();

  protected readonly accept = ACCEPT;
  protected readonly $file = signal<File | null>(null);
  protected readonly $url = signal('');
  protected readonly $text = signal('');
  protected readonly $note = signal('');
  protected readonly $major = signal(false);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  constructor() {
    effect(() => {
      const material = this.$material();
      if (!material) return;
      untracked(() => {
        this.$file.set(null);
        this.$url.set(material.url ?? '');
        this.$text.set(material.text ?? '');
        this.$note.set('');
        this.$major.set(false);
        this.$error.set(null);
      });
    });
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const problem = checkFile(file);
    if (problem) return this.$error.set(problem);
    this.$error.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const material = this.$material();
    if (!material || this.$saving()) return;
    const note = this.$note().trim() || null;
    let body: Parameters<LearningApi['addVersion']>[1];
    if (material.kind === 'FILE') {
      const file = this.$file();
      if (!file) return this.$error.set('Elige el archivo nuevo.');
      this.$saving.set(true);
      try {
        const [fileId, pages] = await Promise.all([this.#api.upload(file), countPdfPages(file)]);
        body = { fileId, pages, note, major: this.$major() };
      } catch (error) {
        this.$saving.set(false);
        const { code, status, details } = readApiError(error);
        return this.$error.set(learningErrorText(code, status, details));
      }
    } else if (material.kind === 'LINK') {
      if (!/^https:\/\/\S+$/.test(this.$url().trim())) return this.$error.set('El enlace tiene que empezar con https://.');
      body = { url: this.$url().trim(), note, major: this.$major() };
    } else {
      if (!this.$text().trim()) return this.$error.set('Escribe el texto.');
      body = { text: this.$text().trim(), note, major: this.$major() };
    }
    this.$saving.set(true);
    try {
      const saved = await firstValueFrom(this.#api.addVersion(material.id, body));
      this.#toast.show(`Subiste la versión ${saved.contentVersion} de «${saved.title}».${this.$major() ? ' Les avisamos a quienes ya lo habían visto.' : ''}`, 'success');
      this.saved.emit();
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(learningErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }
}

/** El historial de versiones de un material, la vigente marcada, con «Ver» para abrir cada una. */
@Component({
  selector: 'app-material-history-sheet',
  imports: [ButtonComponent, ChipComponent, FormSheetComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$material()" title="Versiones" [description]="$material()?.title ?? null" [autofocus]="false" (dismiss)="dismiss.emit()">
      <div class="flex flex-col">
        @for (version of $versions() ?? []; track version.number) {
          <div class="border-border flex flex-wrap items-center gap-2 border-b py-2.5 last:border-b-0">
            <b class="text-body font-mono">v{{ version.number }}</b>
            <span class="flex min-w-0 grow basis-48 flex-col">
              <span class="text-caption text-muted-foreground">{{ day(version.createdAt) }}{{ version.createdBy ? ' · ' + version.createdBy : '' }}</span>
              @if (version.note) {
                <span class="text-body">{{ version.note }}</span>
              }
            </span>
            @if (version.current) {
              <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Vigente</app-chip>
            }
            @if (version.major && version.number > 1) {
              <app-chip variant="warning">Importante</app-chip>
            }
            @if (version.file?.url || version.url) {
              <a app-button variant="text" target="_blank" rel="noopener" [href]="version.file?.url ?? version.url">Ver</a>
            }
          </div>
        } @empty {
          <span class="text-body text-muted-foreground">{{ $versions() ? 'Sin versiones.' : 'Cargando…' }}</span>
        }
      </div>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Cerrar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MaterialHistorySheetComponent {
  readonly #api = inject(LearningApi);

  readonly $material = input<EditorMaterial | null>(null, { alias: 'material' });
  readonly dismiss = output<void>();
  protected readonly $versions = signal<readonly MaterialVersion[] | null>(null);

  constructor() {
    effect(() => {
      const material = this.$material();
      if (!material) return;
      untracked(() => {
        this.$versions.set(null);
        this.#api.versions(material.id).subscribe({ next: (list) => this.$versions.set([...list].sort((a, b) => b.number - a.number)), error: () => this.$versions.set([]) });
      });
    });
  }

  protected day = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}
