import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UI } from '../ui/classes';

type Area = Readonly<{
  name: string;
  title: string;
  text: string;
  points: readonly string[];
  icon: readonly string[];
}>;

/**
 * La administración del cuerpo y de cada compañía: lo que hoy vive en cuadernos y planillas. Bloque claro que sigue a
 * los módulos de la emergencia, antes de las claves (noche).
 */
@Component({
  selector: 'lnd-management',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    <section id="administracion" [class]="ui.section + ' pt-0 sm:pt-0 lg:pt-0'" aria-labelledby="adm-title">
      <div [class]="ui.wrap">
        <div [class]="ui.head">
          <span [class]="ui.eyebrow" data-reveal>Administración del cuerpo</span>
          <h2 id="adm-title" [class]="ui.h2" data-split>Y todo lo que pasa entre emergencias.</h2>
          <p [class]="ui.lead" data-reveal style="--d: 0.1s">
            La asistencia, las citaciones, los cargos, los cursos, el equipo y la tesorería. Lo que hoy se lleva en
            cuadernos y planillas, se calcula solo con lo que ya registra la emergencia.
          </p>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-stagger>
          @for (area of areas; track area.name) {
          <article class="lnd-spot p-6.5 transform-3d bg-card border-border hover:border-primary/35 group flex flex-col gap-3 rounded-2xl border transition duration-500 hover:shadow-2xl" data-reveal data-tilt>
            <span class="text-micro text-primary font-mono tracking-wider">{{ area.name }}</span>
            <span class="size-13 bg-night text-alarm group-hover:bg-primary group-hover:text-primary-foreground grid place-items-center rounded-xl transition duration-500 group-hover:-rotate-6">
              <svg class="size-6.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                @for (d of area.icon; track d) {
                <path [attr.d]="d" />
                }
              </svg>
            </span>
            <h3 [class]="ui.h3">{{ area.title }}</h3>
            <p class="text-body text-muted-foreground">{{ area.text }}</p>
            <ul class="text-caption text-muted-foreground mt-auto grid list-none gap-1.5 p-0">
              @for (point of area.points; track point) {
              <li class="flex gap-2"><span class="text-primary" aria-hidden="true">—</span>{{ point }}</li>
              }
            </ul>
          </article>
          }
        </div>
      </div>
    </section>
  `,
})
export class Management {
  protected readonly ui = UI;
  /** Íconos de trazo (Lucide), como trazados SVG. */
  protected readonly areas: readonly Area[] = [
    {
      name: 'Hoja de servicios',
      title: 'La asistencia se calcula sola',
      text: 'Cada salida, guardia y academia cuenta para la hoja de servicios del voluntario, sin pasar lista a mano.',
      points: ['Porcentaje del año por tipo de acto', 'Licencias y reclamos con revisión', 'Premios por constancia por entregar'],
      icon: ['M9 2h6a1 1 0 0 1 1 1v2H8V3a1 1 0 0 1 1-1Z', 'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2', 'M9 12h6M9 16h6'],
    },
    {
      name: 'Citaciones y actas',
      title: 'Citar, pasar lista y dejar acta',
      text: 'Citaciones con «Voy» o «No puedo», quórum a la vista, actas con los acuerdos y su responsable.',
      points: ['Comunicados con confirmación de lectura', 'Acuerdos con seguimiento', 'Documentos con la identidad del cuerpo'],
      icon: ['M8 2v4M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
    },
    {
      name: 'Cargos',
      title: 'Cada cargo con lo que puede hacer',
      text: 'Oficiales generales y de compañía, vacantes y subrogancias con fecha. Los permisos cambian al tiro.',
      points: ['Nombramientos con acta', 'Subrogante con inicio y término', '«Mis cargos» en el perfil'],
      icon: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8'],
    },
    {
      name: 'Cursos',
      title: 'Cursos vigentes y plataforma de estudio',
      text: 'Las certificaciones de cada voluntario con su vencimiento, y el material del curso para estudiar y rendir la evaluación en la app.',
      points: ['Aviso antes de que venza', 'Material en PDF, video y texto', 'Evaluación que registra el curso al aprobar'],
      icon: ['M22 10 12 5 2 10l10 5 10-5Z', 'M6 12v5c3 3 9 3 12 0v-5'],
    },
    {
      name: 'Equipo personal',
      title: 'El EPP de cada bombero, al día',
      text: 'Casco, chaquetón, pantalón, botas y máscara con su N° de serie, vida útil e inspecciones, como pide la NFPA 1851.',
      points: ['Entregas con acta firmada con PIN', 'Bodegas por cuartel y traspasos', 'Reportes de equipo dañado o contaminado'],
      icon: ['M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2Z', 'M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5', 'M4 15v-3a6 6 0 0 1 6-6M14 6a6 6 0 0 1 6 6v3'],
    },
    {
      name: 'Tesorería',
      title: 'Cuotas y rendiciones sin planillas',
      text: 'La tesorería del cuerpo y de cada compañía, las cuotas de los voluntarios y la rendición de la subvención lista para entregar.',
      points: ['Pago informado con el comprobante', 'Boletas fotografiadas en cada gasto', 'Rendición impresa con sus comprobantes'],
      icon: ['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'],
    },
  ];
}
