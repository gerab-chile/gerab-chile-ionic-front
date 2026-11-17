import { MissingPerson, MissingPersonInput, MissingPersonProfile, MissingPersonSex } from './missing-persons';

/** Lo que se escribe en el formulario de la ficha (todo como texto, igual que los inputs). */
export type MissingPersonDraft = {
  fullName: string;
  alias: string;
  age: string;
  ageApproximate: boolean;
  sex: MissingPersonSex;
  profile: MissingPersonProfile;
  description: string;
  clothing: string;
  carrying: string;
  lastSeenAddress: string;
  /** `datetime-local` («2026-11-17T18:30»), en la hora del equipo. */
  lastSeenAt: string;
  seenBy: string;
  medicalConditions: string;
  medications: string;
  medicalNotes: string;
  informantName: string;
  informantPhone: string;
  informantRelationship: string;
};

export function emptyMissingPersonDraft(): MissingPersonDraft {
  return {
    fullName: '',
    alias: '',
    age: '',
    ageApproximate: false,
    sex: 'UNKNOWN',
    profile: 'OTHER',
    description: '',
    clothing: '',
    carrying: '',
    lastSeenAddress: '',
    lastSeenAt: '',
    seenBy: '',
    medicalConditions: '',
    medications: '',
    medicalNotes: '',
    informantName: '',
    informantPhone: '',
    informantRelationship: '',
  };
}

export function draftFromMissingPerson(person: MissingPerson): MissingPersonDraft {
  const sensitive = person.sensitive;
  return {
    fullName: person.fullName ?? '',
    alias: person.alias ?? '',
    age: person.age === null ? '' : String(person.age),
    ageApproximate: person.ageApproximate,
    sex: person.sex,
    profile: person.profile,
    description: person.description ?? '',
    clothing: person.clothing ?? '',
    carrying: person.carrying ?? '',
    lastSeenAddress: person.lastSeen.address ?? '',
    lastSeenAt: person.lastSeen.at ? toLocalInput(person.lastSeen.at) : '',
    seenBy: person.lastSeen.seenBy ?? '',
    medicalConditions: sensitive?.medicalConditions ?? '',
    medications: sensitive?.medications ?? '',
    medicalNotes: sensitive?.medicalNotes ?? '',
    informantName: sensitive?.informant?.name ?? '',
    informantPhone: sensitive?.informant?.phone ?? '',
    informantRelationship: sensitive?.informant?.relationship ?? '',
  };
}

/** Qué falta o está mal, en palabras; null si se puede guardar. */
export function missingPersonDraftProblem(draft: MissingPersonDraft): string | null {
  if (!draft.fullName.trim() && !draft.description.trim()) return 'Escribe el nombre o, si no se sabe, una descripción de la persona.';
  if (draft.age.trim()) {
    const age = Number(draft.age);
    if (!Number.isInteger(age) || age < 0 || age > 120) return 'La edad va en años, de 0 a 120.';
  }
  if (draft.lastSeenAt && Number.isNaN(new Date(draft.lastSeenAt).getTime())) return 'Revisa la fecha y hora en que la vieron por última vez.';
  return null;
}

/**
 * La ficha para el `PUT` o el `POST /incidents`. Es un reemplazo: todo lo público va siempre. Los datos sensibles solo
 * van si quien edita puede verlos (`withSensitive`); si no se mandan, el backend los deja como estaban. Con permiso y
 * todo vacío, se mandan en null solo si antes había, para borrarlos.
 */
export function missingPersonDraftToInput(
  draft: MissingPersonDraft,
  options: { withSensitive: boolean; hadSensitive?: boolean; location?: { lat: number; lng: number } | null; version?: number },
): MissingPersonInput {
  const text = (value: string) => value.trim() || null;
  const input: MissingPersonInput = {
    fullName: text(draft.fullName),
    alias: text(draft.alias),
    age: draft.age.trim() ? Number(draft.age) : null,
    ageApproximate: draft.age.trim() ? draft.ageApproximate : false,
    sex: draft.sex,
    profile: draft.profile,
    description: text(draft.description),
    clothing: text(draft.clothing),
    carrying: text(draft.carrying),
    lastSeen: {
      address: text(draft.lastSeenAddress),
      at: draft.lastSeenAt ? new Date(draft.lastSeenAt).toISOString() : null,
      seenBy: text(draft.seenBy),
      location: options.location ?? null,
    },
  };
  if (options.version !== undefined) input.version = options.version;
  if (options.withSensitive) {
    const informant = {
      name: text(draft.informantName),
      phone: text(draft.informantPhone),
      relationship: text(draft.informantRelationship),
    };
    const sensitive = {
      medicalConditions: text(draft.medicalConditions),
      medications: text(draft.medications),
      medicalNotes: text(draft.medicalNotes),
      informant: informant.name || informant.phone || informant.relationship ? informant : null,
    };
    const empty = !sensitive.medicalConditions && !sensitive.medications && !sensitive.medicalNotes && !sensitive.informant;
    if (!empty) input.sensitive = sensitive;
    else if (options.hadSensitive) input.sensitive = null;
  }
  return input;
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
