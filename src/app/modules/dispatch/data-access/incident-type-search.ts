import { IncidentTypeOption } from './new-call.models';

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const digits = (text: string) => text.replace(/[^0-9a-z]/gi, '');
const startsWord = (text: string, word: string) => text.split(/[^0-9a-z]+/).some((part) => part.startsWith(word));

/**
 * «Cambiar la clave»: busca por código («10-0-1», «1001», «10-0») o por texto («estructura», «vehiculo choque»), sin
 * tildes ni mayúsculas. Primero el código exacto, luego los que empiezan con lo escrito y al final los que lo
 * nombran (primero al inicio de una palabra); dentro de cada grupo, el orden del árbol.
 */
export function searchIncidentTypes(types: readonly IncidentTypeOption[], query: string): IncidentTypeOption[] {
  const q = normalize(query.trim());
  if (!q) return [...types];
  const qCode = digits(q);
  const words = q.split(/\s+/).filter(Boolean);
  const looksLikeCode = /^[0-9][0-9\s-]*$/.test(q);

  const scored = types.flatMap((type, index) => {
    const code = normalize(type.code);
    const name = normalize(type.name);
    let score = -1;
    if (code === q || (looksLikeCode && digits(code) === qCode)) score = 0;
    else if (code.startsWith(q) || (looksLikeCode && digits(code).startsWith(qCode))) score = 1;
    // Palabra que empieza así («gas» → «gases») antes que una que solo la contiene («fugas»).
    else if (words.every((word) => startsWord(name, word) || code.startsWith(word))) score = 2;
    else if (words.every((word) => name.includes(word) || code.includes(word))) score = 3;
    return score < 0 ? [] : [{ type, score, index }];
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).map(({ type }) => type);
}
