/** Pasos de «Configura el cuerpo» (docs/diseno/pantallas/ingreso/escritorio-03). */
export type SetupStepSlug = 'details' | 'companies' | 'vehicles' | 'firefighters' | 'roles' | 'codes' | 'invite';

export interface SetupStepDefinition {
  slug: SetupStepSlug;
  label: string;
  /** `false`: el backend todavía no lo tiene (contrato 02-tenant-setup); se muestra como «Próximamente». */
  available: boolean;
  /** Qué traerá el paso cuando esté listo (solo los «Próximamente»). */
  upcoming?: { intro: string; items: string[]; aside: string };
}

export const SETUP_BASE = '/tenant-setup';

export const SETUP_STEPS: SetupStepDefinition[] = [
  { slug: 'details', label: 'Datos del cuerpo', available: true },
  {
    slug: 'companies',
    label: 'Compañías y cuarteles',
    available: false,
    upcoming: {
      intro: 'Aquí registrarás las compañías del cuerpo y los cuarteles donde se guardan sus carros.',
      items: ['Número, nombre y especialidad de cada compañía.', 'Cuarteles con su dirección y ubicación en el mapa.', 'Cuarteles compartidos: una o varias compañías por cuartel.'],
      aside: 'Si dos compañías comparten cuartel, cada una sigue viendo solo sus carros y voluntarios.',
    },
  },
  {
    slug: 'vehicles',
    label: 'Carros',
    available: false,
    upcoming: {
      intro: 'Aquí cargarás el material mayor: cada carro pertenece a una compañía y se guarda en un cuartel.',
      items: ['Sigla (B-2, Q-1), tipo, compañía y cuartel.', 'Capacidades para el despacho y estado (en servicio o fuera de servicio con motivo).', 'Importación desde una planilla.'],
      aside: 'La central cruza estos carros con los maquinistas que están en el cuartel para saber cuál puede salir de inmediato.',
    },
  },
  {
    slug: 'firefighters',
    label: 'Voluntarios',
    available: false,
    upcoming: {
      intro: 'Aquí completarás la ficha de cada voluntario y quién puede conducir cada carro.',
      items: ['Compañía, calidad (activo u honorario) y teléfono.', 'Habilitación de maquinista por carro, con vencimiento de la licencia.'],
      aside: 'Mientras tanto, puedes invitar a los voluntarios por correo en el paso 7.',
    },
  },
  { slug: 'roles', label: 'Cargos y permisos', available: true },
  {
    slug: 'codes',
    label: 'Claves y tipos de emergencia',
    available: false,
    upcoming: {
      intro: 'Aquí cargarás las claves radiales y los tipos de emergencia del cuerpo.',
      items: ['Plantilla del Consejo de Comandantes RM, lista para ajustar.', 'Subclaves, material mínimo, avisos automáticos y prioridad.', 'Instrucciones para quien llama.'],
      aside: 'Un cambio en una clave se aplica en la siguiente emergencia, sin reiniciar nada.',
    },
  },
  { slug: 'invite', label: 'Invitar a los voluntarios', available: true },
];

export function setupStepLink(slug: SetupStepSlug): string {
  return slug === 'details' ? SETUP_BASE : `${SETUP_BASE}/${slug}`;
}

/** Paso siguiente, o `null` si es el último. */
export function nextSetupStep(slug: SetupStepSlug): SetupStepSlug | null {
  const index = SETUP_STEPS.findIndex((step) => step.slug === slug);
  return SETUP_STEPS[index + 1]?.slug ?? null;
}

export function previousSetupStep(slug: SetupStepSlug): SetupStepSlug | null {
  const index = SETUP_STEPS.findIndex((step) => step.slug === slug);
  return index > 0 ? SETUP_STEPS[index - 1].slug : null;
}
