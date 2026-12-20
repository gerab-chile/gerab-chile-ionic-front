import type { TenantSetupStep } from 'src/app/core/api/operations';

/**
 * Puesta en marcha (T-157, docs/diseno/mockups-canvas/innovacion/PuestaEnMarcha.dc.html): seis pasos. Cada paso
 * agrupa una o más pantallas (`pages`) y uno o más códigos del avance del backend (contrato 02; el contrato 67 suma
 * `DEVICES` y `TEST_ALARM`, y `GET /tenant-setup` con el grupo de cada código).
 */
export type SetupStepSlug = 'details' | 'companies' | 'firefighters' | 'vehicles' | 'invite' | 'codes' | 'roles' | 'devices' | 'test-alarm';

/** Código del paso en el backend (GET/PUT /operations/api/tenant-setup/progress). */
export type SetupStepCode = TenantSetupStep;

export interface SetupPage {
  slug: SetupStepSlug;
  label: string;
  /** Código del avance que deja listo esta pantalla. */
  code: SetupStepCode;
}

export interface SetupStage {
  label: string;
  /** El texto bajo el título, como la lámina. */
  description: string;
  pages: SetupPage[];
}

export const SETUP_BASE = '/tenant-setup';

export const SETUP_STAGES: SetupStage[] = [
  {
    label: 'Datos del cuerpo y compañías',
    description: 'Nombre, comuna, compañías, cuarteles y su ubicación. Lo demás se completa después.',
    pages: [
      { slug: 'details', label: 'Datos del cuerpo', code: 'TENANT' },
      { slug: 'companies', label: 'Compañías y cuarteles', code: 'COMPANIES_AND_STATIONS' },
    ],
  },
  {
    label: 'Voluntarios y carros desde Excel',
    description: 'Sube tu planilla tal como la tienes. GERAB reconoce las columnas y te muestra solo lo que hay que corregir.',
    pages: [
      { slug: 'firefighters', label: 'Voluntarios', code: 'FIREFIGHTERS' },
      { slug: 'vehicles', label: 'Carros', code: 'VEHICLES' },
      { slug: 'invite', label: 'Acceso a la app', code: 'INVITATIONS' },
    ],
  },
  {
    label: 'Claves radiales',
    description: 'Elige una plantilla regional y ajusta lo que tu cuerpo hace distinto.',
    pages: [{ slug: 'codes', label: 'Claves radiales', code: 'INCIDENT_TYPES' }],
  },
  {
    label: 'Cargos y permisos',
    description: 'Comandante, capitanes, oficiales de guardia y centralistas, con sus subrogancias.',
    pages: [{ slug: 'roles', label: 'Cargos y permisos', code: 'ROLES' }],
  },
  {
    label: 'Tablets y marcadores',
    description: 'En cada equipo, abre GERAB y escribe este código. Se vincula solo al cuartel o al carro.',
    pages: [{ slug: 'devices', label: 'Tablets y marcadores', code: 'DEVICES' }],
  },
  {
    label: 'Emergencia de prueba',
    description: 'Una alarma real a todos los voluntarios, marcada como prueba y fuera de las estadísticas.',
    pages: [{ slug: 'test-alarm', label: 'Emergencia de prueba', code: 'TEST_ALARM' }],
  },
];

/** Las pantallas en orden, de la primera a la última. */
export const SETUP_PAGES: SetupPage[] = SETUP_STAGES.flatMap((stage) => stage.pages);

export function setupStepLink(slug: SetupStepSlug): string {
  return slug === 'details' ? SETUP_BASE : `${SETUP_BASE}/${slug}`;
}

/** La pantalla de un código del avance (para abrir el paso que avisa el push `TENANT_SETUP`). */
export function pageOfCode(code: SetupStepCode): SetupPage | null {
  return SETUP_PAGES.find((page) => page.code === code) ?? null;
}

export function stageOf(slug: SetupStepSlug): SetupStage {
  return SETUP_STAGES.find((stage) => stage.pages.some((page) => page.slug === slug))!;
}

/** Pantalla siguiente que se puede abrir, o `null` si es la última. */
export function nextSetupStep(slug: SetupStepSlug): SetupStepSlug | null {
  const index = SETUP_PAGES.findIndex((page) => page.slug === slug);
  return SETUP_PAGES[index + 1]?.slug ?? null;
}

export function previousSetupStep(slug: SetupStepSlug): SetupStepSlug | null {
  const index = SETUP_PAGES.findIndex((page) => page.slug === slug);
  return index > 0 ? SETUP_PAGES[index - 1].slug : null;
}
