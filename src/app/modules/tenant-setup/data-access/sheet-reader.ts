/**
 * Lee una planilla CSV (Excel: «Guardar como CSV») y la convierte en filas con su número de fila, como pide el contrato 02:
 * el front lee la planilla y manda las filas en JSON. Acepta coma o punto y coma, comillas y BOM.
 * TODO: leer .xlsx directo requiere una librería (por ejemplo SheetJS); hoy se pide CSV.
 */
export type SheetRow = Readonly<{ row: number; values: Record<string, string> }>;

const normalize = (header: string) =>
  header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/**
 * Convierte la planilla en filas con claves del contrato. `columns` asocia cada clave a los encabezados que acepta
 * (sin tildes ni mayúsculas): `{ code: ['sigla', 'carro'] }`. La fila 1 es el encabezado; las vacías se saltan.
 */
export function readSheet(text: string, columns: Record<string, string[]>): { rows: SheetRow[]; missing: string[] } {
  const [header = [], ...body] = parseCsv(text);
  const index: Record<string, number> = {};
  const normalized = header.map(normalize);
  for (const [key, aliases] of Object.entries(columns)) {
    const position = normalized.findIndex((h) => aliases.includes(h));
    if (position >= 0) index[key] = position;
  }
  const rows = body
    .map((cells, i) => ({ row: i + 2, cells }))
    .filter(({ cells }) => cells.some((c) => c.trim()))
    .map(({ row, cells }) => ({ row, values: Object.fromEntries(Object.entries(index).map(([key, position]) => [key, (cells[position] ?? '').trim()])) }));
  return { rows, missing: Object.keys(columns).filter((key) => !(key in index)) };
}
