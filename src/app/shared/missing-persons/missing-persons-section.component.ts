import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { AccessService, PERMISSIONS } from 'src/app/core/permissions';
import { readApiError } from 'src/app/core/utils';
import {
  ButtonComponent,
  ConfirmService,
  FormSheetComponent,
  IconComponent,
  MissingPersonCardComponent,
  NoticeComponent,
  SectionLabelComponent,
  SignedImageComponent,
  ToastService,
} from 'src/ui';
import { draftFromMissingPerson, emptyMissingPersonDraft, MissingPersonDraft, missingPersonDraftProblem, missingPersonDraftToInput } from './missing-person-draft';
import { MissingPersonFormComponent } from './missing-person-form.component';
import { MissingPerson, missingPersonName, MISSING_PERSONS_MAX, toMissingPersonCard } from './missing-persons';
import { MissingPersonsApi } from './missing-persons.api';

/**
 * «Personas buscadas» de una emergencia (contrato 23), en el detalle de la central y en el panel del oficial: las fichas
 * y, para quien puede escribir (`editable`), agregar, editar y quitar. Cada cambio avisa con `changed` para volver a
 * pedir el detalle (el tiempo real también avisa a los demás). Un cambio ajeno entre medio (`STALE_MISSING_PERSON`) se
 * dice y se recarga, sin pisarlo.
 */
@Component({
  selector: 'app-missing-persons-section',
  imports: [ButtonComponent, FormSheetComponent, IconComponent, MissingPersonCardComponent, MissingPersonFormComponent, NoticeComponent, SectionLabelComponent, SignedImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3 empty:hidden' },
  template: `
    @if ($persons().length || ($search() && $editable())) {
      <div class="flex items-center gap-2">
        <h2 class="grow"><app-section-label>{{ $persons().length === 1 ? 'Persona buscada' : 'Personas buscadas' }}</app-section-label></h2>
        @if ($editable() && $persons().length && $persons().length < max) {
          <button app-button type="button" variant="text" (click)="openNew()">
            <app-icon name="plus" [size]="18" />
            Agregar persona
          </button>
        }
      </div>
      @for (person of $persons(); track person.id) {
        <app-missing-person-card [person]="card(person)" [compact]="$compact()">
          @if ($editable() && !person.purgedAt) {
            <button cardActions app-button type="button" variant="tonal" [attr.aria-label]="'Editar la ficha de ' + name(person)" (click)="openEdit(person)">
              <app-icon name="pencil" [size]="16" />
              Editar
            </button>
          }
        </app-missing-person-card>
      } @empty {
        <app-notice variant="warning">
          Esta clave es una búsqueda de personas y la emergencia no tiene ficha. Agrégala para que los equipos sepan a quién buscan.
        </app-notice>
        <button app-button type="button" class="self-start" (click)="openNew()">
          <app-icon name="user-search" [size]="20" />
          Agregar la ficha
        </button>
      }
    }

    <app-form-sheet [open]="$open()" [title]="$editing() ? 'Ficha de ' + name($editing()!) : 'Persona buscada'" description="Lo que ven todos los que buscan. Se puede corregir a medida que llega información." (dismiss)="close()">
      @if ($open()) {
        @if ($editing(); as editing) {
          <div class="flex flex-wrap items-center gap-3">
            @if (editing.photo; as photo) {
              <app-signed-image class="rounded-tile border-border size-20 shrink-0 border" [alt]="'Foto de ' + name(editing)" [src]="photo.url" [expiresAt]="photo.urlExpiresAt" [fileId]="photo.fileId" />
            } @else {
              <span class="bg-muted text-muted-foreground rounded-tile flex size-20 shrink-0 items-center justify-center" aria-hidden="true"><app-icon name="camera" [size]="24" /></span>
            }
            <span class="flex min-w-40 grow basis-0 flex-col">
              <span class="text-body font-bold">{{ editing.photo ? 'Foto de la persona' : 'Sin foto' }}</span>
              <span class="text-caption text-muted-foreground">JPEG o PNG de hasta 5 MB. La ven los equipos en terreno; no va en el aviso al celular.</span>
            </span>
            <span class="flex flex-wrap gap-2">
              @if (editing.photo) {
                <button app-button type="button" variant="text" [disabled]="$photoBusy()" (click)="removePhoto()">Quitar foto</button>
              }
              <button app-button type="button" variant="tonal" [loading]="$photoBusy()" (click)="photoInput.click()">
                <app-icon name="camera" [size]="18" />
                {{ editing.photo ? 'Cambiar foto' : 'Agregar foto' }}
              </button>
            </span>
            <input #photoInput type="file" class="sr-only" accept="image/jpeg,image/png" tabindex="-1" aria-hidden="true" (change)="photoPicked(photoInput)" />
          </div>
        } @else {
          <p class="text-caption text-muted-foreground">La foto se agrega después de guardar la ficha.</p>
        }
        <app-missing-person-form prefix="mp-sheet" [sensitive]="$canSeeSensitive()" [draft]="$draft()" (draftChange)="$draft.set($event)" />
        @if ($editing()?.sensitiveHidden) {
          <app-notice variant="info">Hay datos médicos y de contacto que no puedes ver. Al guardar se conservan.</app-notice>
        }
        @if ($problem()) {
          <app-notice variant="critical">{{ $problem() }}</app-notice>
        }
      }
      <ng-container sheetActions>
        @if ($editing()) {
          <button app-button type="button" variant="text" class="mr-auto" [disabled]="$saving()" (click)="remove()">Quitar ficha</button>
        }
        <button app-button type="button" variant="outline" (click)="close()">Cancelar</button>
        <button app-button type="button" [loading]="$saving()" (click)="save()">Guardar</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class MissingPersonsSectionComponent {
  readonly #api = inject(MissingPersonsApi);
  readonly #access = inject(AccessService);
  readonly #toast = inject(ToastService);
  readonly #confirm = inject(ConfirmService);

  readonly $incidentId = input.required<string>({ alias: 'incidentId' });
  readonly $persons = input<readonly MissingPerson[]>([], { alias: 'persons' });
  /** La clave es búsqueda: sin fichas, se pide agregar una. */
  readonly $search = input(false, { alias: 'search', transform: booleanAttribute });
  readonly $editable = input(false, { alias: 'editable', transform: booleanAttribute });
  readonly $compact = input(false, { alias: 'compact', transform: booleanAttribute });
  readonly $changed = output<void>({ alias: 'changed' });

  protected readonly max = MISSING_PERSONS_MAX;
  protected readonly $open = signal(false);
  protected readonly $editing = signal<MissingPerson | null>(null);
  protected readonly $draft = signal<MissingPersonDraft>(emptyMissingPersonDraft());
  protected readonly $problem = signal<string | null>(null);
  protected readonly $saving = signal(false);
  protected readonly $photoBusy = signal(false);
  protected readonly $canSeeSensitive = computed(() => {
    const editing = this.$editing();
    if (editing) return !!editing.sensitive || (!editing.sensitiveHidden && this.#access.can(PERMISSIONS.SEARCHES.SEE_SENSITIVE));
    return this.#access.can(PERMISSIONS.SEARCHES.SEE_SENSITIVE);
  });

  protected card = toMissingPersonCard;
  protected name = missingPersonName;

  protected openNew() {
    this.$editing.set(null);
    this.$draft.set(emptyMissingPersonDraft());
    this.$problem.set(null);
    this.$open.set(true);
  }

  protected openEdit(person: MissingPerson) {
    this.$editing.set(person);
    this.$draft.set(draftFromMissingPerson(person));
    this.$problem.set(null);
    this.$open.set(true);
  }

  protected close() {
    this.$open.set(false);
    this.$editing.set(null);
  }

  protected save() {
    const draft = this.$draft();
    const problem = missingPersonDraftProblem(draft);
    this.$problem.set(problem);
    if (problem) return;
    const editing = this.$editing();
    const input = missingPersonDraftToInput(draft, {
      withSensitive: this.$canSeeSensitive(),
      hadSensitive: !!editing?.sensitive,
      location: editing?.lastSeen.location ?? null,
      version: editing?.version,
    });
    this.$saving.set(true);
    this.#api
      .save(this.$incidentId(), editing?.id ?? crypto.randomUUID(), input)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.#toast.show(editing ? `Ficha de ${missingPersonName(saved)} actualizada.` : `Ficha de ${missingPersonName(saved)} agregada. Los equipos ya la ven.`);
          this.close();
          this.$changed.emit();
        },
        error: (error) => {
          const { code } = readApiError(error);
          if (code === 'STALE_MISSING_PERSON') {
            this.$problem.set('Alguien cambió esta ficha mientras la editabas. Cargamos la versión nueva: revisa y vuelve a guardar.');
            this.$changed.emit();
            this.close();
            this.#toast.show('Alguien cambió la ficha recién. Ábrela de nuevo para ver la versión nueva.', 'warning');
            return;
          }
          this.$problem.set(missingPersonError(code));
        },
      });
  }

  /** La foto se sube aparte de «Guardar»: queda al tiro y la ficha vuelve con su versión nueva. */
  protected async photoPicked(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const person = this.$editing();
    if (!file || !person) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) return this.$problem.set('La foto tiene que ser JPEG o PNG.');
    if (file.size > PHOTO_MAX_BYTES) return this.$problem.set('La foto pesa más de 5 MB. Achícala e inténtalo de nuevo.');
    this.$problem.set(null);
    this.$photoBusy.set(true);
    try {
      this.$editing.set(await this.#api.uploadPhoto(this.$incidentId(), person.id, file));
      this.#toast.show('Foto guardada. Los equipos ya la ven.');
      this.$changed.emit();
    } catch (error) {
      this.$problem.set(missingPersonError(readApiError(error).code));
    } finally {
      this.$photoBusy.set(false);
    }
  }

  protected async removePhoto() {
    const person = this.$editing();
    if (!person) return;
    const accepted = await this.#confirm.ask({ title: 'Quitar la foto', message: `Se borra la foto de ${missingPersonName(person)}.`, confirmText: 'Quitar foto', destructive: true });
    if (!accepted) return;
    this.$photoBusy.set(true);
    this.#api
      .removePhoto(this.$incidentId(), person.id)
      .pipe(finalize(() => this.$photoBusy.set(false)))
      .subscribe({
        next: (saved) => {
          this.$editing.set(saved);
          this.$changed.emit();
        },
        error: (error) => this.$problem.set(missingPersonError(readApiError(error).code)),
      });
  }

  protected async remove() {
    const person = this.$editing();
    if (!person) return;
    const accepted = await this.#confirm.ask({
      title: 'Quitar la ficha',
      message: `Se borran ahora los datos de ${missingPersonName(person)}. Úsalo solo si la ficha se cargó por error.`,
      confirmText: 'Quitar ficha',
      destructive: true,
    });
    if (!accepted) return;
    this.$saving.set(true);
    this.#api
      .remove(this.$incidentId(), person.id)
      .pipe(finalize(() => this.$saving.set(false)))
      .subscribe({
        next: () => {
          this.#toast.show('Ficha quitada.');
          this.close();
          this.$changed.emit();
        },
        error: (error) => this.$problem.set(missingPersonError(readApiError(error).code)),
      });
  }
}

const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Los errores del contrato 23 (y de la foto, contrato 29) en palabras. */
export function missingPersonError(code: string | null): string {
  switch (code) {
    case 'INCIDENT_CLOSED':
      return 'La emergencia ya está cerrada: la ficha no se puede cambiar.';
    case 'MISSING_PERSON_IDENTITY':
      return 'Escribe el nombre o, si no se sabe, una descripción de la persona.';
    case 'MISSING_PERSON_PURGED':
      return 'Los datos de esta ficha ya se borraron por el plazo del cuerpo.';
    case 'FILE_TYPE_NOT_ALLOWED':
      return 'La foto tiene que ser JPEG o PNG.';
    case 'FILE_TOO_LARGE':
      return 'La foto pesa más de 5 MB. Achícala e inténtalo de nuevo.';
    case 'FILE_NOT_UPLOADED':
    case 'UPLOAD_FAILED':
      return 'La foto no alcanzó a subirse. Inténtalo de nuevo.';
    case 'MISSING_PERSONS_LIMIT':
      return `Una emergencia tiene hasta ${MISSING_PERSONS_MAX} fichas.`;
    case 'PERMISSION_DENIED':
      return 'No tienes permiso para los datos médicos y de contacto.';
    case 'VALIDATION_ERROR':
      return 'Revisa los datos: la edad va de 0 a 120 y el teléfono como +56 9 1234 5678.';
    default:
      return 'No pudimos guardar la ficha. Revisa la conexión e inténtalo de nuevo.';
  }
}
