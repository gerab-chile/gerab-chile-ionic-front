import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, SectionLabelComponent, ToastService } from 'src/ui';
import { Certification, courseName, dayText, expiryText, institutionText, PersonCourses, STATUS_TAG, VALIDATION_TAG } from './courses';
import { CoursesApi } from './courses.api';

const ORDER: Record<string, number> = { EXPIRED: 0, EXPIRING: 1, VALID: 2, NO_EXPIRY: 3 };

/**
 * Los cursos de una persona (contrato 48): arriba los requeridos que faltan; después cada curso con la institución, la
 * fecha, «Vence en 45 días» o «Vencido hace 3 meses» y su estado con texto e ícono, «Ver certificado» y, si está por
 * validar, su marca. En «Mis cursos» (`self`) se puede retirar uno por validar; el oficial (`officer`) valida, rechaza
 * o anula.
 */
@Component({
  selector: 'app-person-courses',
  imports: [ButtonComponent, ChipComponent, EmptyStateComponent, IconComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    @let courses = $courses();
    @if (courses.missingRequired.length) {
      <section class="bg-warning-muted rounded-card flex flex-col gap-1.5 p-4" aria-labelledby="missing-courses">
        <span id="missing-courses" class="text-body inline-flex items-center gap-2 font-bold"><app-icon name="circle-alert" [size]="18" class="text-warning" />{{ $self() ? 'Te faltan' : 'Le faltan' }} {{ courses.missingRequired.length }} {{ courses.missingRequired.length === 1 ? 'curso requerido' : 'cursos requeridos' }}</span>
        @for (missing of courses.missingRequired; track missing.courseId) {
          <span class="text-body">{{ missing.name }} · <span class="text-muted-foreground">{{ missing.reason }}{{ missing.status === 'EXPIRED' ? ' · vencido' : missing.status === 'PENDING_VALIDATION' ? ' · por validar' : '' }}</span></span>
        }
      </section>
    }

    <div class="flex items-center gap-2">
      <app-section-label class="grow">{{ $self() ? 'Mis cursos' : 'Cursos' }} · {{ $items().length }}</app-section-label>
      @if ($canAdd()) {
        <button app-button type="button" variant="tonal" (click)="add.emit()">
          <app-icon name="plus" [size]="20" />
          {{ $self() ? 'Agregar curso' : 'Registrar curso' }}
        </button>
      }
    </div>

    @for (c of $items(); track c.id) {
      <article class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" [class.opacity-60]="c.superseded || c.voided" [attr.aria-label]="name(c)">
        <div class="flex flex-wrap items-start gap-2">
          <div class="flex min-w-0 grow basis-52 flex-col gap-0.5">
            <b class="text-body">{{ name(c) }}</b>
            <span class="text-caption text-muted-foreground">
              {{ institution(c) }}{{ institution(c) ? ' · ' : '' }}aprobado el {{ day(c.passedOn) }}{{ c.result ? ' · ' + c.result : '' }}{{ c.certificateNumber ? ' · N° ' + c.certificateNumber : '' }}
            </span>
            @if (c.source === 'LEARNING') {
              <span class="text-caption text-success inline-flex items-center gap-1"><app-icon name="award" [size]="14" />Aprobado en la evaluación de la app</span>
            }
            <span class="text-caption">{{ c.voided ? 'Anulado' + (c.voidReason ? ': ' + c.voidReason : '') : c.superseded ? 'Reemplazado por una renovación' : expiry(c) }}</span>
            @if (c.enables.length) {
              <span class="text-caption text-muted-foreground">Habilita: {{ enables(c) }}</span>
            }
            @if (c.validation === 'REJECTED' && c.rejectionReason) {
              <span class="text-caption text-accent">Rechazado: {{ c.rejectionReason }}</span>
            }
          </div>
          @if (c.validation !== 'VALIDATED') {
            <app-chip [variant]="validation(c).tone"><app-icon [name]="validation(c).icon" [size]="14" />{{ validation(c).label }}</app-chip>
          } @else if (!c.voided) {
            <app-chip [variant]="status(c).tone"><app-icon [name]="status(c).icon" [size]="14" />{{ status(c).label }}</app-chip>
          }
        </div>
        <div class="flex flex-wrap gap-2">
          @if (c.file) {
            <button app-button type="button" variant="text" (click)="openFile(c)">
              <app-icon name="paperclip" [size]="18" />
              Ver certificado
            </button>
          }
          @if ($self() && c.validation === 'PENDING') {
            <button app-button type="button" variant="text" [loading]="$busy() === c.id" (click)="withdraw.emit(c)">Retirar</button>
          }
          @if ($officer() && !c.voided) {
            @if (c.validation === 'PENDING') {
              <button app-button type="button" variant="success" [loading]="$busy() === c.id" (click)="validate.emit(c)">
                <app-icon name="check" [size]="18" />
                Validar
              </button>
              <button app-button type="button" variant="outline" (click)="reject.emit(c)">Rechazar</button>
            } @else {
              <button app-button type="button" variant="text" (click)="voided.emit(c)">Anular</button>
            }
          }
        </div>
      </article>
    } @empty {
      <app-empty-state icon="graduation-cap" [title]="$self() ? 'Sin cursos registrados' : 'Sin cursos'" [description]="$self() ? 'Agrega tus cursos con su certificado: un oficial los valida.' : 'Registra los cursos del voluntario.'" />
    }
  `,
})
export class PersonCoursesComponent {
  readonly #api = inject(CoursesApi);
  readonly #toast = inject(ToastService);

  readonly $courses = input.required<PersonCourses>({ alias: 'courses' });
  readonly $self = input(false, { alias: 'self', transform: booleanAttribute });
  readonly $officer = input(false, { alias: 'officer', transform: booleanAttribute });
  readonly $busy = input<string | null>(null, { alias: 'busy' });
  readonly add = output<void>();
  readonly withdraw = output<Certification>();
  readonly validate = output<Certification>();
  readonly reject = output<Certification>();
  readonly voided = output<Certification>();

  protected readonly $canAdd = computed(() => this.$self() || this.$officer());
  /** Por validar primero, después los vencidos y por vencer; los reemplazados y anulados al final. */
  protected readonly $items = computed(() =>
    [...this.$courses().items].sort(
      (a, b) =>
        Number(a.voided || a.superseded) - Number(b.voided || b.superseded) ||
        Number(b.validation === 'PENDING') - Number(a.validation === 'PENDING') ||
        (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) ||
        b.passedOn.localeCompare(a.passedOn),
    ),
  );

  protected async openFile(c: Certification) {
    const url = await this.#api.fileUrl(c).catch(() => null);
    if (url) window.open(url, '_blank', 'noopener');
    else this.#toast.show('No pudimos abrir el certificado.', 'error');
  }

  protected name = courseName;
  protected institution = institutionText;
  protected day = dayText;
  protected expiry = expiryText;
  protected status = (c: Certification) => STATUS_TAG[c.status];
  protected validation = (c: Certification) => VALIDATION_TAG[c.validation];
  protected enables = (c: Certification) => c.enables.map((e) => e.name).join(', ');
}
