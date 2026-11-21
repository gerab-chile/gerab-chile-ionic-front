import {
  MissingPersonProfile,
  MissingPersonPublicResponseDto,
  MissingPersonRequestDto,
  MissingPersonResponseDto,
  MissingPersonSex,
} from 'src/app/core/api/operations/models';
import { MissingPersonCardRow, MissingPersonCardView } from 'src/ui';

/** Ficha completa (central y oficial) y la pública (alarma, tablet y celular del voluntario). Contrato 23. */
export type MissingPerson = Readonly<MissingPersonResponseDto>;
export type MissingPersonPublic = Readonly<MissingPersonPublicResponseDto>;
export type MissingPersonInput = MissingPersonRequestDto;
export type { MissingPersonProfile, MissingPersonSex };

export const MISSING_PERSON_PROFILES: readonly MissingPersonProfile[] = [
  'CHILD',
  'OLDER_ADULT_DEMENTIA',
  'HIKER',
  'PERSON_IN_CRISIS',
  'PERSON_WITH_DISABILITY',
  'OTHER',
];

export const MISSING_PERSON_PROFILE_LABELS: Record<MissingPersonProfile, string> = {
  CHILD: 'Niño, niña o adolescente',
  OLDER_ADULT_DEMENTIA: 'Adulto mayor con demencia',
  HIKER: 'Excursionista',
  PERSON_IN_CRISIS: 'Persona en crisis',
  PERSON_WITH_DISABILITY: 'Persona con discapacidad',
  OTHER: 'Otro perfil',
};

export const MISSING_PERSON_SEXES: readonly MissingPersonSex[] = ['FEMALE', 'MALE', 'OTHER', 'UNKNOWN'];

export const MISSING_PERSON_SEX_LABELS: Record<MissingPersonSex, string> = {
  FEMALE: 'Mujer',
  MALE: 'Hombre',
  OTHER: 'Otro',
  UNKNOWN: 'Sin dato',
};

/** Máximo de fichas por emergencia (`MISSING_PERSONS_LIMIT`). */
export const MISSING_PERSONS_MAX = 10;

/** «82 años», «cerca de 15 años» o vacío. */
export function ageLabel(person: Pick<MissingPersonPublic, 'age' | 'ageApproximate'>): string {
  if (person.age === null) return '';
  const years = `${person.age} ${person.age === 1 ? 'año' : 'años'}`;
  return person.ageApproximate ? `cerca de ${years}` : years;
}

/** «Rosa Pérez Muñoz («Rosita»)», o «Persona sin identificar» si solo hay descripción. */
export function missingPersonName(person: Pick<MissingPersonPublic, 'fullName' | 'alias'>): string {
  const name = person.fullName?.trim() || 'Persona sin identificar';
  return person.alias?.trim() ? `${name} («${person.alias.trim()}»)` : name;
}

/** «17/11 18:30 · Pasaje Los Aromos 1452 · la vio su hija». */
export function lastSeenLabel(lastSeen: MissingPersonPublic['lastSeen']): string {
  const at = lastSeen.at ? dateTime(lastSeen.at) : '';
  const seenBy = lastSeen.seenBy?.trim() ? `la vio: ${lastSeen.seenBy.trim()}` : '';
  return [at, lastSeen.address?.trim() ?? '', seenBy].filter(Boolean).join(' · ');
}

/** «82 años · Mujer · Adulto mayor con demencia»: lo que va bajo el nombre. */
export function missingPersonSummary(person: MissingPersonPublic): string {
  const sex = person.sex === 'UNKNOWN' ? '' : MISSING_PERSON_SEX_LABELS[person.sex];
  return [ageLabel(person), sex, MISSING_PERSON_PROFILE_LABELS[person.profile]].filter(Boolean).join(' · ');
}

/** La ficha en palabras, para `app-missing-person-card`. */
export function toMissingPersonCard(person: MissingPerson | MissingPersonPublic): MissingPersonCardView {
  const summary = missingPersonSummary(person);
  const rows: MissingPersonCardRow[] = [];
  const add = (list: MissingPersonCardRow[], label: string, value: string | null | undefined) => {
    if (value?.trim()) list.push({ label, value: value.trim() });
  };
  add(rows, 'Última vez vista', lastSeenLabel(person.lastSeen));
  add(rows, 'Descripción', person.description);
  add(rows, 'Ropa', person.clothing);
  add(rows, 'Lleva', person.carrying);

  let sensitive: MissingPersonCardRow[] | null = null;
  if ('sensitive' in person && person.sensitive) {
    const data = person.sensitive;
    sensitive = [];
    add(sensitive, 'Condición médica', data.medicalConditions);
    add(sensitive, 'Medicamentos', data.medications);
    add(sensitive, 'Notas médicas', data.medicalNotes);
    const informant = data.informant;
    if (informant) {
      const who = [informant.name, informant.relationship ? `(${informant.relationship})` : null].filter(Boolean).join(' ');
      add(sensitive, 'Quien avisó', [who, informant.phone].filter(Boolean).join(' · '));
    }
  }

  return {
    title: person.purgedAt ? 'Datos borrados' : missingPersonName(person),
    summary,
    status: STATUS_CHIPS[person.status] ?? null,
    rows,
    sensitive,
    sensitiveHidden: 'sensitiveHidden' in person && person.sensitiveHidden,
    photo: !person.purgedAt && person.photo ? { src: person.photo.url, expiresAt: person.photo.urlExpiresAt, fileId: person.photo.fileId } : null,
    purged: person.purgedAt ? `Los datos que identificaban a la persona se borraron el ${dateTime(person.purgedAt)}, como pide el plazo del cuerpo.` : null,
  };
}

/** El estado de la ficha (contrato 26), con texto: nunca solo el color. */
const STATUS_CHIPS: Partial<Record<string, { text: string; variant: 'success' | 'warning' | 'critical' }>> = {
  FOUND_ALIVE: { text: 'Encontrada con vida', variant: 'success' },
  FOUND_DECEASED: { text: 'Hallazgo sin vida', variant: 'critical' },
  // Lo que ve quien no puede saber el resultado.
  FOUND: { text: 'Hallazgo registrado', variant: 'warning' },
};

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
