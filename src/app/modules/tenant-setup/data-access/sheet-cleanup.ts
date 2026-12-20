/**
 * Limpieza de la planilla antes de revisarla en el backend (T-157): lo que el cuerpo escribe de muchas formas se deja
 * en una sola, sin cambiar el sentido. Lo que no se reconoce queda tal cual, para que el backend lo marque.
 */

/** Celular chileno a `+56 9 XXXX XXXX`: acepta «9 1234 5678», «+56912345678», «56 9 …», «(09) 1234-5678» y 8 dígitos. */
export function normalizePhone(raw: string | undefined): string | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  let digits = text.replace(/\D/g, '');
  if (digits.startsWith('56')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('09')) digits = digits.slice(1);
  if (digits.length === 8) digits = `9${digits}`;
  if (digits.length !== 9 || !digits.startsWith('9')) return text;
  return `+56 9 ${digits.slice(1, 5)} ${digits.slice(5)}`;
}

/** RUT sin puntos, con guion y la K en mayúscula: «12.345.678-k» → «12345678-K». */
export function normalizeRut(raw: string | undefined): string {
  const text = (raw ?? '').trim();
  const clean = text.replace(/[.\s]/g, '').toUpperCase();
  const match = /^(\d{1,8})-?([\dK])$/.exec(clean);
  return match ? `${match[1]}-${match[2]}` : text;
}

const ORDINALS = [
  'primera',
  'segunda',
  'tercera',
  'cuarta',
  'quinta',
  'sexta',
  'septima',
  'octava',
  'novena',
  'decima',
  'undecima',
  'duodecima',
  'decimotercera',
  'decimocuarta',
  'decimoquinta',
  'decimosexta',
  'decimoseptima',
  'decimoctava',
  'decimonovena',
  'vigesima',
];

/**
 * Compañía al número: «1ra», «1ª», «1°», «Primera», «1a Cía.», «Primera Compañía» → «1». «Cuerpo» y lo que no se
 * reconoce quedan como vienen.
 */
export function normalizeCompany(raw: string | undefined): string {
  const text = (raw ?? '').trim();
  const plain = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(compania|cia)\b\.?/g, '')
    .replace(/[.\s]+/g, ' ')
    .trim();
  const number = /^(\d{1,2})\s*(?:ra|da|ta|na|ma|va|a|ª|°|º|o)?$/.exec(plain);
  if (number) return String(Number(number[1]));
  const ordinal = ORDINALS.indexOf(plain.replace(/\s/g, ''));
  return ordinal >= 0 ? String(ordinal + 1) : text;
}

/** Filas con el mismo valor en la planilla: `{ fila: la primera fila donde apareció }`. Ignora los vacíos. */
export function repeatedRows<T extends { row: number }>(rows: readonly T[], value: (row: T) => string | undefined): Map<number, number> {
  const first = new Map<string, number>();
  const repeated = new Map<number, number>();
  for (const row of rows) {
    const key = value(row)?.replace(/\s/g, '').toUpperCase();
    if (!key) continue;
    const seen = first.get(key);
    if (seen === undefined) first.set(key, row.row);
    else repeated.set(row.row, seen);
  }
  return repeated;
}
