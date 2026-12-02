import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent, ToastService } from 'src/ui';
import { Certification, Course, COURSE_FILE_MAX, COURSE_FILE_TYPES, courseErrorText } from './courses';
import { CoursesApi } from './courses.api';

const OTHER = '__other__';
/** Para quién: el propio voluntario (queda por validar) o un voluntario que registra el oficial (queda validado). */
export type CourseSheetTarget = Readonly<{ firefighterId: string | null; name?: string }>;

/**
 * «Agregar curso» (contrato 48): el curso del catálogo (o «Otro curso» con nombre e institución), la fecha de
 * aprobación, el vencimiento si es distinto, el resultado, el N° de certificado y el certificado con la cámara o un
 * archivo. El curso queda listo para elegir; Enter guarda.
 */
@Component({
  selector: 'app-course-sheet',
  imports: [ButtonComponent, ChipComponent, FieldComponent, FormSheetComponent, IconComponent, InputComponent, NoticeComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-sheet [open]="!!$target()" [title]="$target()?.firefighterId ? 'Registrar curso' : 'Agregar curso'" [description]="$description()" (dismiss)="dismiss.emit()">
      <form id="course-form" class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <app-field label="Curso" for="course-pick" [error]="$courseError()">
          <select app-select id="course-pick" [value]="$courseId()" (change)="$courseId.set($any($event.target).value)">
            <option value="">Elegir curso…</option>
            @for (course of $catalog(); track course.id) {
              <option [value]="course.id">{{ course.name }}{{ course.code ? ' · ' + course.code : '' }}</option>
            }
            <option [value]="other">Otro curso (no está en la lista)</option>
          </select>
        </app-field>
        @if ($courseId() === other) {
          <div class="grid gap-3 @md:grid-cols-2">
            <app-field label="Nombre del curso" for="course-free-name">
              <input app-input id="course-free-name" autocomplete="off" maxlength="160" [value]="$freeName()" (input)="$freeName.set($any($event.target).value)" />
            </app-field>
            <app-field label="Institución" for="course-free-institution">
              <input app-input id="course-free-institution" autocomplete="off" maxlength="120" [value]="$freeInstitution()" (input)="$freeInstitution.set($any($event.target).value)" />
            </app-field>
          </div>
        }
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Aprobado el" for="course-passed" [error]="$dateError()">
            <input app-input id="course-passed" type="date" [max]="today" [value]="$passedOn()" [invalid]="!!$dateError()" (input)="$passedOn.set($any($event.target).value)" />
          </app-field>
          <app-field label="Vence (opcional)" for="course-expires" [hint]="$expiryHint()">
            <input app-input id="course-expires" type="date" [min]="$passedOn()" [value]="$expiresOn()" (input)="$expiresOn.set($any($event.target).value)" />
          </app-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <app-field label="Resultado (opcional)" for="course-result">
            <input app-input id="course-result" autocomplete="off" maxlength="60" placeholder="Aprobado" [value]="$result()" (input)="$result.set($any($event.target).value)" />
          </app-field>
          <app-field label="N° de certificado (opcional)" for="course-number">
            <input app-input mono id="course-number" autocomplete="off" maxlength="60" enterkeyhint="done" [value]="$number()" (input)="$number.set($any($event.target).value)" />
          </app-field>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button app-button type="button" variant="tonal" (click)="fileInput.click()">
            <app-icon name="camera" [size]="20" />
            {{ $file() ? 'Cambiar certificado' : 'Foto o archivo del certificado' }}
          </button>
          <input #fileInput type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="pick($any($event.target))" />
          @if ($file(); as file) {
            <app-chip><app-icon name="paperclip" [size]="14" />{{ file.name }}</app-chip>
          }
        </div>
        @if ($error(); as error) {
          <app-notice variant="warning">{{ error }}</app-notice>
        }
      </form>
      <ng-container sheetActions>
        <button app-button type="button" variant="outline" (click)="dismiss.emit()">Volver</button>
        <button app-button type="submit" form="course-form" [loading]="$saving()">{{ $target()?.firefighterId ? 'Registrar' : 'Agregar' }}</button>
      </ng-container>
    </app-form-sheet>
  `,
})
export class CourseSheetComponent {
  readonly #api = inject(CoursesApi);
  readonly #toast = inject(ToastService);

  readonly $target = input<CourseSheetTarget | null>(null, { alias: 'target' });
  readonly saved = output<Certification>();
  readonly dismiss = output<void>();

  protected readonly other = OTHER;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly $catalog = signal<readonly Course[]>([]);
  protected readonly $courseId = signal('');
  protected readonly $freeName = signal('');
  protected readonly $freeInstitution = signal('');
  protected readonly $passedOn = signal('');
  protected readonly $expiresOn = signal('');
  protected readonly $result = signal('');
  protected readonly $number = signal('');
  protected readonly $file = signal<File | null>(null);
  protected readonly $courseError = signal<string | null>(null);
  protected readonly $dateError = signal<string | null>(null);
  protected readonly $error = signal<string | null>(null);
  protected readonly $saving = signal(false);

  protected readonly $description = computed(() => {
    const target = this.$target();
    if (!target) return null;
    return target.firefighterId ? `${target.name ?? 'Voluntario'}. Queda validado.` : 'Un oficial de tu compañía lo valida. Mientras tanto queda «por validar».';
  });
  /** «Vigencia: 24 meses», o que no vence. */
  protected readonly $expiryHint = computed(() => {
    const course = this.$catalog().find((c) => c.id === this.$courseId());
    if (!course) return 'Si lo dejas vacío, se calcula con la vigencia del curso.';
    return course.validityMonths ? `Vigencia: ${course.validityMonths} meses. Vacío: se calcula sola.` : 'Este curso no vence.';
  });

  constructor() {
    effect(() => {
      if (!this.$target()) return;
      untracked(() => this.#reset());
    });
  }

  protected pick(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    if (!COURSE_FILE_TYPES.includes(file.type)) return this.$error.set('Solo PDF, JPEG, PNG o WEBP.');
    if (file.size > COURSE_FILE_MAX) return this.$error.set('El archivo pesa más de 10 MB.');
    this.$error.set(null);
    this.$file.set(file);
  }

  protected async save() {
    const target = this.$target();
    if (!target || this.$saving()) return;
    const free = this.$courseId() === OTHER;
    this.$courseError.set(!this.$courseId() ? 'Elige el curso.' : free && !this.$freeName().trim() ? 'Escribe el nombre del curso.' : null);
    this.$dateError.set(this.$passedOn() ? null : 'Elige la fecha.');
    if (this.$courseError() || this.$dateError()) return;
    this.$saving.set(true);
    this.$error.set(null);
    try {
      const file = this.$file();
      const certificateFileId = file ? await this.#api.upload(file) : null;
      const body = {
        ...(free ? { freeName: this.$freeName().trim(), freeInstitution: this.$freeInstitution().trim() || null } : { courseId: this.$courseId() }),
        passedOn: this.$passedOn(),
        expiresOn: this.$expiresOn() || null,
        result: this.$result().trim() || null,
        certificateNumber: this.$number().trim() || null,
        certificateFileId,
      };
      const saved = await firstValueFrom(target.firefighterId ? this.#api.addFor(target.firefighterId, body) : this.#api.addMine(body));
      this.#toast.show(target.firefighterId ? 'Registraste el curso.' : 'Agregaste el curso. Queda por validar.', 'success');
      this.saved.emit(saved);
    } catch (error) {
      const { code, status, details } = readApiError(error);
      this.$error.set(courseErrorText(code, status, details));
    } finally {
      this.$saving.set(false);
    }
  }

  #reset() {
    this.$courseId.set('');
    this.$freeName.set('');
    this.$freeInstitution.set('');
    this.$passedOn.set('');
    this.$expiresOn.set('');
    this.$result.set('');
    this.$number.set('');
    this.$file.set(null);
    this.$courseError.set(null);
    this.$dateError.set(null);
    this.$error.set(null);
    if (!this.$catalog().length) this.#api.catalog().subscribe({ next: (list) => this.$catalog.set(list.filter((c) => !c.archived).sort((a, b) => a.name.localeCompare(b.name))), error: () => undefined });
  }
}
