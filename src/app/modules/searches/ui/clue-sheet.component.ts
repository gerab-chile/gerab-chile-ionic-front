import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { finalize } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { CLUE_STATUS_LABELS, CLUE_TYPE_LABELS, CLUE_TYPES, clock, SearchBoard, SearchClue, SearchClueStatus, SearchClueType, SearchesApi, searchErrorText, SearchFieldOutbox } from 'src/app/shared/searches';
import { ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, SignedImageComponent, ToastService } from 'src/ui';
import { FilesService } from 'src/app/core/services/files';

/**
 * Detalle de un indicio en el tablero (contrato 25): las fotos (con su huella sha256), dónde y cuándo se encontró, la
 * revisión del puesto (verificar, descartar o reabrir, con nota), la corrección de lo que se puede corregir (tipo,
 * descripción, «se movió») y la cadena de custodia, a la que solo se le agregan entregas.
 */
@Component({
  selector: 'app-clue-sheet',
  imports: [ButtonComponent, CheckboxComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SectionLabelComponent, SelectComponent, SignedImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @let clue = $clue();
    <app-form-sheet [open]="!!clue" [title]="clue ? 'Indicio: ' + types[clue.type].toLowerCase() : 'Indicio'" [description]="$where()" (dismiss)="$dismiss.emit()">
      @if (clue) {
        @if (clue.files.length) {
          <div class="flex gap-2 overflow-x-auto">
            @for (file of clue.files; track file.id) {
              @if (file.url || file.fileId) {
                <button type="button" class="shrink-0" [attr.aria-label]="'Abrir la foto de las ' + clock(file.takenAt)" (click)="openFile(file)">
                  <app-signed-image class="rounded-tile border-border size-28 border" alt="Foto del indicio" [src]="file.url" [expiresAt]="file.urlExpiresAt" [fileId]="file.fileId" />
                </button>
              }
            }
          </div>
          <p class="text-caption text-muted-foreground">Huella de cada foto (sha256): {{ hashes(clue) }}</p>
        }

        @if (!$editing()) {
          <p class="text-body-lg">{{ clue.description }}</p>
          @if (clue.moved) {
            <p class="text-body text-warning flex items-center gap-1.5"><app-icon name="triangle-alert" [size]="16" />Se sacó del lugar{{ clue.movedNote ? ': ' + clue.movedNote : '' }}</p>
          }
          <p class="text-body text-muted-foreground">Estado: {{ statuses[clue.status] }}{{ clue.statusNote ? ' · ' + clue.statusNote : '' }}{{ clue.statusChangedBy ? ' (' + clue.statusChangedBy + ')' : '' }}</p>
          <!-- Contrato 65: salió de una foto o un video del dron. -->
          @if (clue.aerialMediaId) {
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-body text-muted-foreground flex grow items-center gap-1.5"><app-icon name="drone" [size]="16" />Salió del material aéreo del dron.</span>
              @if ($canOpenAerial()) {
                <button app-button type="button" variant="text" (click)="openAerial.emit(clue.aerialMediaId)">Ver la foto o el video</button>
              }
            </div>
          }
        } @else {
          <app-field label="Qué es" for="clue-edit-type">
            <select app-select id="clue-edit-type" (change)="$type.set($any($event.target).value)">
              @for (type of typeList; track type) {
                <option [value]="type" [selected]="$type() === type">{{ types[type] }}</option>
              }
            </select>
          </app-field>
          <app-field label="Descripción" for="clue-edit-description">
            <textarea app-input id="clue-edit-description" rows="3" class="py-3" maxlength="1000" [value]="$description()" (input)="$description.set($any($event.target).value)"></textarea>
          </app-field>
          <app-checkbox [checked]="$moved()" (checkedChange)="$moved.set($event)">Se sacó del lugar</app-checkbox>
          @if ($moved()) {
            <input app-input aria-label="Por qué se movió" maxlength="300" [value]="$movedNote()" (input)="$movedNote.set($any($event.target).value)" />
          }
          <p class="text-caption text-muted-foreground">El lugar y la hora no se corrigen: son la prueba. Lo anterior queda en el historial.</p>
        }

        @if ($canCommand() && !$editing()) {
          <section class="flex flex-col gap-2" aria-labelledby="clue-review">
            <app-section-label id="clue-review">Revisión</app-section-label>
            <input app-input aria-label="Nota de la revisión (opcional)" placeholder="Nota (opcional)" maxlength="300" [value]="$reviewNote()" (input)="$reviewNote.set($any($event.target).value)" />
            <div class="flex flex-wrap gap-2">
              @if (clue.status !== 'VERIFIED') {
                <button app-button type="button" variant="success" [loading]="$busy() === 'VERIFIED'" (click)="review('VERIFIED')">Verificar</button>
              }
              @if (clue.status !== 'DISCARDED') {
                <button app-button type="button" variant="tonal" [loading]="$busy() === 'DISCARDED'" (click)="review('DISCARDED')">Descartar</button>
              }
              @if (clue.status !== 'REPORTED') {
                <button app-button type="button" variant="text" [loading]="$busy() === 'REPORTED'" (click)="review('REPORTED')">Reabrir</button>
              }
            </div>
            <!-- Contrato 64: los círculos de «Dónde buscar» parten desde aquí. -->
            @if (clue.status === 'VERIFIED' && $canStart()) {
              <button app-button type="button" variant="tonal" class="self-start" (click)="startFrom.emit(clue.id)">
                <app-icon name="circle-dot" [size]="18" />
                Partir desde este indicio
              </button>
            }
          </section>
        }

        @if (!$editing()) {
          <section class="flex flex-col gap-2" aria-labelledby="clue-custody">
            <app-section-label id="clue-custody">Cadena de custodia</app-section-label>
            <ol class="flex flex-col gap-1">
              <li class="text-body">{{ clock(clue.foundAt) }} · Lo encontró {{ clue.foundBy.name ?? 'el puesto' }}</li>
              @for (entry of clue.custody; track entry.id) {
                <li class="text-body">{{ clock(entry.at) }} · {{ entry.from ?? 'Sin dato' }} → <b>{{ entry.to }}</b>{{ entry.note ? ' · ' + entry.note : '' }}</li>
              }
            </ol>
            <div class="flex flex-col gap-2 md:flex-row">
              <input app-input class="grow" aria-label="A quién se entrega" placeholder="A quién se entrega: Cabo Soto, Carabineros de Lanco" maxlength="160" [value]="$to()" (input)="$to.set($any($event.target).value)" />
              <button app-button type="button" variant="tonal" [disabled]="!$to().trim()" [loading]="$busy() === 'custody'" (click)="handOver()">Registrar entrega</button>
            </div>
          </section>

          @if (clue.revisions.length) {
            <details class="text-body text-muted-foreground">
              <summary class="min-h-touch flex cursor-pointer items-center">Historial · {{ clue.revisions.length }} {{ clue.revisions.length === 1 ? 'corrección' : 'correcciones' }}</summary>
              <ul class="flex flex-col gap-1">
                @for (revision of clue.revisions; track revision.version) {
                  <li>v{{ revision.version }} · {{ clock(revision.changedAt) }}{{ revision.changedBy ? ' · ' + revision.changedBy : '' }}: {{ types[revision.type] }} · {{ revision.description }}</li>
                }
              </ul>
            </details>
          }
        }

        @if ($problem()) {
          <app-notice variant="critical">{{ $problem() }}</app-notice>
        }
      }
      <ng-container sheetActions>
        @if ($editing()) {
          <button app-button type="button" variant="outline" (click)="$editing.set(false)">Cancelar</button>
          <button app-button type="button" [loading]="$busy() === 'edit'" (click)="saveEdit()">Guardar</button>
        } @else {
          <input #photoInput type="file" class="sr-only" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" (change)="addPhoto(photoInput)" />
          <button app-button type="button" variant="text" class="mr-auto" (click)="photoInput.click()">
            <app-icon name="camera" [size]="18" />
            Foto
          </button>
          @if ($canCommand()) {
            <button app-button type="button" variant="outline" (click)="startEdit()">Corregir</button>
          }
          <button app-button type="button" (click)="$dismiss.emit()">Listo</button>
        }
      </ng-container>
    </app-form-sheet>
  `,
})
export class ClueSheetComponent {
  readonly #api = inject(SearchesApi);
  readonly #outbox = inject(SearchFieldOutbox);
  readonly #toast = inject(ToastService);
  readonly #files = inject(FilesService);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $board = input.required<SearchBoard>({ alias: 'board' });
  readonly $clue = input<SearchClue | null>(null, { alias: 'clue' });
  readonly $canCommand = input(false, { alias: 'canCommand' });
  /** Contrato 64: el tablero tiene «Dónde buscar» (no en la búsqueda de apoyo). */
  readonly $canStart = input(false, { alias: 'canStart' });
  /** «Partir desde este indicio»: abre el punto de partida con este indicio elegido. */
  readonly startFrom = output<string>();
  /** Contrato 65: abrir la pieza del dron de la que salió el indicio. */
  readonly $canOpenAerial = input(false, { alias: 'canOpenAerial' });
  readonly openAerial = output<string>();
  readonly $dismiss = output<void>({ alias: 'dismiss' });
  readonly $changed = output<void>({ alias: 'changed' });

  protected readonly types = CLUE_TYPE_LABELS;
  protected readonly typeList = CLUE_TYPES;
  protected readonly statuses = CLUE_STATUS_LABELS;
  protected readonly clock = clock;
  protected readonly $editing = signal(false);
  protected readonly $type = signal<SearchClueType>('OTHER');
  protected readonly $description = signal('');
  protected readonly $moved = signal(false);
  protected readonly $movedNote = signal('');
  protected readonly $reviewNote = signal('');
  protected readonly $to = signal('');
  protected readonly $busy = signal<SearchClueStatus | 'custody' | 'edit' | null>(null);
  protected readonly $problem = signal<string | null>(null);

  protected readonly $where = computed(() => {
    const clue = this.$clue();
    if (!clue) return null;
    const sector = this.$board().sectors.find((item) => item.id === clue.sectorId);
    const team = this.$board().teams.find((item) => item.id === clue.teamId);
    return `${clock(clue.foundAt)} · ${sector ? 'sector ' + sector.code : 'fuera de los sectores'}${team ? ' · ' + team.name : ''}${clue.accuracyM ? ' · GPS ± ' + clue.accuracyM + ' m' : ''}`;
  });

  constructor() {
    effect(() => {
      this.$clue()?.id;
      untracked(() => {
        this.$editing.set(false);
        this.$reviewNote.set('');
        this.$to.set('');
        this.$problem.set(null);
      });
    });
  }

  /** Abre la foto en grande con una URL vigente (la de la lista puede haber vencido). */
  protected openFile(file: SearchClue['files'][number]) {
    const target = window.open('', '_blank');
    void this.#files.freshUrl(file.url, file.urlExpiresAt, file.fileId).then((url) => {
      if (url && target) target.location.href = url;
      else {
        target?.close();
        this.#toast.show('La foto ya no está disponible.', 'warning');
      }
    });
  }

  protected hashes(clue: SearchClue): string {
    return clue.files.map((file) => file.sha256.slice(0, 12) + '…').join(', ');
  }

  protected startEdit() {
    const clue = this.$clue();
    if (!clue) return;
    this.$type.set(clue.type);
    this.$description.set(clue.description);
    this.$moved.set(clue.moved);
    this.$movedNote.set(clue.movedNote ?? '');
    this.$editing.set(true);
  }

  protected saveEdit() {
    const clue = this.$clue();
    if (!clue) return;
    if (!this.$description().trim()) return this.$problem.set('La descripción no puede quedar vacía.');
    this.$busy.set('edit');
    this.#api
      .saveClue(this.$incidentId(), clue.id, {
        type: this.$type(),
        description: this.$description().trim(),
        moved: this.$moved(),
        movedNote: this.$moved() ? this.$movedNote().trim() || null : null,
        location: clue.location,
        accuracyM: clue.accuracyM,
        foundAt: clue.foundAt,
        version: clue.version,
      })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => this.#done('Indicio corregido. Lo anterior quedó en el historial.'), error: (error) => this.#fail(error) });
  }

  protected review(status: SearchClueStatus) {
    const clue = this.$clue();
    if (!clue) return;
    this.$busy.set(status);
    this.#api
      .review(this.$incidentId(), clue.id, { id: crypto.randomUUID(), status, note: this.$reviewNote().trim() || null })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => this.#done(`Indicio ${status === 'REPORTED' ? 'reabierto' : CLUE_STATUS_LABELS[status].toLowerCase()}.`), error: (error) => this.#fail(error) });
  }

  protected handOver() {
    const clue = this.$clue();
    const to = this.$to().trim();
    if (!clue || !to) return;
    this.$busy.set('custody');
    this.#api
      .custody(this.$incidentId(), clue.id, { id: crypto.randomUUID(), at: new Date().toISOString(), to })
      .pipe(finalize(() => this.$busy.set(null)))
      .subscribe({ next: () => (this.$to.set(''), this.#done(`Entrega a ${to} registrada.`)), error: (error) => this.#fail(error) });
  }

  protected async addPhoto(input: HTMLInputElement) {
    const clue = this.$clue();
    const file = input.files?.[0];
    input.value = '';
    if (!clue || !file) return;
    await this.#outbox.photo(this.$incidentId(), clue.id, file);
    this.#toast.show('Foto en camino. Aparece al terminar de subir.');
    setTimeout(() => this.$changed.emit(), 3000);
  }

  #done(message: string) {
    this.#toast.show(message);
    this.$editing.set(false);
    this.$problem.set(null);
    this.$changed.emit();
  }

  #fail(error: unknown) {
    const { code, details } = readApiError(error);
    this.$problem.set(searchErrorText(code, details));
    if (code === 'STALE_SEARCH_CLUE') this.$changed.emit();
  }
}
