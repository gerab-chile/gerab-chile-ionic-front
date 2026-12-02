import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent, ChipComponent, IconComponent, NoticeComponent, ProgressBarComponent, SectionLabelComponent } from 'src/ui';
import { dueText, EXAM_BLOCK_TEXT, ExamBlock, examMeta, materialIcon, materialMeta, PROGRESS_TAG, StudyCourse, StudyMaterial } from './learning';
import { MaterialViewerComponent } from './material-viewer.component';

/**
 * Un curso para estudiar (contrato 49): el nombre, el avance («3 de 5 lecciones · 60 %»), la fecha límite si está
 * asignado, «Ya tienes este curso» si tiene la certificación, «Continuar» (el primer material sin ver) y las lecciones
 * con su material y su marca de visto. Tocar un material lo abre a pantalla completa. `preview`: el editor mirando
 * como voluntario.
 */
@Component({
  selector: 'app-study-course',
  imports: [ButtonComponent, ChipComponent, IconComponent, MaterialViewerComponent, NoticeComponent, ProgressBarComponent, SectionLabelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3.5' },
  template: `
    @let course = $course();
    <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="study-title">
      <div class="flex flex-wrap items-start gap-2">
        <div class="flex min-w-0 grow flex-col gap-0.5">
          <h1 id="study-title" class="font-display text-screen-title font-bold">{{ course.name }}</h1>
          <span class="text-caption text-muted-foreground">{{ institution() }}</span>
        </div>
        <app-chip [variant]="tag().tone"><app-icon [name]="tag().icon" [size]="14" />{{ tag().label }}</app-chip>
      </div>
      @if (course.description) {
        <p class="text-body">{{ course.description }}</p>
      }
      <app-progress-bar [value]="course.progress.percent" [tone]="course.progress.state === 'COMPLETED' ? 'success' : 'primary'" [label]="'Avance ' + course.progress.percent + ' %'" />
      <span class="text-body">{{ course.progress.lessonsDone }} de {{ course.progress.lessons }} lecciones · {{ course.progress.percent }} %</span>
      @if (course.assignment; as assignment) {
        <span class="text-caption inline-flex items-center gap-1.5" [class]="assignment.overdue ? 'text-accent' : 'text-muted-foreground'">
          <app-icon [name]="assignment.overdue ? 'triangle-alert' : 'calendar-days'" [size]="16" />
          Asignado{{ assignment.assignedBy ? ' por ' + assignment.assignedBy : '' }}{{ assignment.dueOn ? (assignment.overdue ? ' · venció el ' : ' · hasta el ') + due(assignment.dueOn) : '' }}
        </span>
      }
      @if (course.certification) {
        <app-notice variant="success">Ya tienes este curso registrado. Puedes repasar el material cuando quieras.</app-notice>
      }
      @if ($next(); as next) {
        <button app-button type="button" class="self-start" [variant]="course.exam?.available ? 'tonal' : 'primary'" (click)="open(next)">
          <app-icon name="play" [size]="20" />
          {{ course.progress.materialsSeen ? 'Continuar' : 'Empezar' }}
        </button>
      }
    </section>

    @if (course.exam; as exam) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-2 border p-4" aria-labelledby="exam-title">
        <div class="flex flex-wrap items-center gap-2">
          <app-icon name="list-checks" [size]="20" class="text-muted-foreground" />
          <h2 id="exam-title" class="font-display text-card-title grow font-bold">Evaluación</h2>
          @if (exam.best !== null) {
            <app-chip [variant]="exam.best >= exam.passPercent ? 'success' : 'neutral'">Mejor: {{ exam.best }} %</app-chip>
          }
        </div>
        <span class="text-body">{{ examMeta(exam) }}</span>
        <span class="text-caption text-muted-foreground">Al aprobar, el curso queda registrado en «Mis certificaciones».</span>
        @if (exam.blockedBy; as blocked) {
          <span class="text-caption inline-flex items-center gap-1.5" [class]="blocked === 'ALREADY_PASSED' ? 'text-success' : 'text-muted-foreground'">
            <app-icon [name]="blocked === 'ALREADY_PASSED' ? 'circle-check' : blocked === 'NO_ATTEMPTS_LEFT' ? 'ban' : 'lock'" [size]="16" />
            {{ blockText(blocked) }}
          </span>
        }
        @if (!$preview() && (exam.openAttemptId || (exam.available && !exam.blockedBy))) {
          <button app-button type="button" class="self-start" [loading]="$starting()" (click)="exam.openAttemptId ? continueExam.emit(exam.openAttemptId) : startExam.emit()">
            <app-icon name="play" [size]="20" />
            {{ exam.openAttemptId ? 'Continuar la evaluación' : exam.attemptsUsed ? 'Rendir de nuevo' : 'Rendir' }}
          </button>
        }
      </section>
    }

    @for (lesson of course.lessons; track lesson.id; let i = $index) {
      <section class="bg-card border-border rounded-card material:border-0 material:shadow-xs flex flex-col gap-1 border p-4" [attr.aria-label]="'Lección ' + (i + 1)">
        <div class="flex items-center gap-2">
          <app-section-label class="grow">{{ i + 1 }}. {{ lesson.title }}</app-section-label>
          @if (lesson.done) {
            <app-chip variant="success"><app-icon name="circle-check" [size]="14" />Completa</app-chip>
          }
        </div>
        @if (lesson.description) {
          <p class="text-caption text-muted-foreground">{{ lesson.description }}</p>
        }
        @for (material of lesson.materials; track material.id) {
          <button type="button" class="border-border min-h-touch hover:bg-muted -mx-2 flex items-center gap-3 rounded-lg border-t px-2 py-2 text-left" (click)="open(material)">
            <app-icon [name]="icon(material)" [size]="20" class="text-muted-foreground" />
            <span class="flex min-w-0 grow flex-col">
              <span class="text-body">{{ material.title }}</span>
              <span class="text-caption text-muted-foreground">{{ meta(material) }}{{ material.contentVersion > 1 ? ' · v' + material.contentVersion : '' }}</span>
            </span>
            @if (material.outdated) {
              <app-chip variant="warning"><app-icon name="circle-alert" [size]="14" />Cambió</app-chip>
            } @else if (material.seen) {
              <app-chip variant="success"><app-icon name="check" [size]="14" />Visto</app-chip>
            }
            <app-icon name="chevron-right" [size]="18" class="text-muted-foreground" />
          </button>
        } @empty {
          <span class="text-caption text-muted-foreground">Sin material todavía.</span>
        }
      </section>
    } @empty {
      <span class="text-body text-muted-foreground">Este curso todavía no tiene lecciones.</span>
    }

    <app-material-viewer [material]="$open()" [preview]="$preview()" (seen)="seen.emit($event)" (closed)="$open.set(null)" />
  `,
})
export class StudyCourseComponent {
  readonly $course = input.required<StudyCourse>({ alias: 'course' });
  readonly $preview = input(false, { alias: 'preview', transform: booleanAttribute });
  /** Se está creando el intento. */
  readonly $starting = input(false, { alias: 'starting' });
  /** Se marcó visto un material: el padre recarga el avance. */
  readonly seen = output<StudyMaterial>();
  /** «Rendir»: el padre crea el intento. */
  readonly startExam = output<void>();
  /** «Continuar la evaluación» con el intento abierto. */
  readonly continueExam = output<string>();

  protected readonly $open = signal<StudyMaterial | null>(null);
  /** El primer material sin ver (o que cambió), para «Continuar». */
  protected readonly $next = computed(() => {
    for (const lesson of this.$course().lessons) for (const material of lesson.materials) if (!material.seen || material.outdated) return material;
    return null;
  });

  protected open(material: StudyMaterial) {
    this.$open.set(material);
  }

  protected tag = () => PROGRESS_TAG[this.$course().progress.state];
  protected institution = () => {
    const course = this.$course();
    return course.institution === 'ANB' ? 'Academia Nacional de Bomberos' : course.institution === 'TENANT' ? 'Curso del cuerpo' : (course.institutionName ?? 'Otra institución');
  };
  protected due = dueText;
  protected examMeta = examMeta;
  protected blockText = (block: ExamBlock) => EXAM_BLOCK_TEXT[block];
  protected icon = materialIcon;
  protected meta = materialMeta;
}
