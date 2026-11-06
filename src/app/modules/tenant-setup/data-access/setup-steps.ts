/** Pasos de «Configura el cuerpo» (docs/diseno/pantallas/ingreso/escritorio-03). */
export type SetupStepSlug = 'details' | 'companies' | 'vehicles' | 'firefighters' | 'roles' | 'codes' | 'invite';

/** Código del paso en el backend (GET/PUT /operations/api/tenant-setup/progress). */
export type SetupStepCode = 'TENANT' | 'COMPANIES_AND_STATIONS' | 'VEHICLES' | 'FIREFIGHTERS' | 'ROLES' | 'INCIDENT_TYPES' | 'INVITATIONS';

export interface SetupStepDefinition {
  slug: SetupStepSlug;
  code: SetupStepCode;
  label: string;
}

export const SETUP_BASE = '/tenant-setup';

export const SETUP_STEPS: SetupStepDefinition[] = [
  { slug: 'details', code: 'TENANT', label: 'Datos del cuerpo' },
  { slug: 'companies', code: 'COMPANIES_AND_STATIONS', label: 'Compañías y cuarteles' },
  { slug: 'vehicles', code: 'VEHICLES', label: 'Carros' },
  { slug: 'firefighters', code: 'FIREFIGHTERS', label: 'Voluntarios' },
  { slug: 'roles', code: 'ROLES', label: 'Cargos y permisos' },
  { slug: 'codes', code: 'INCIDENT_TYPES', label: 'Claves y tipos de emergencia' },
  { slug: 'invite', code: 'INVITATIONS', label: 'Invitar a los voluntarios' },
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
