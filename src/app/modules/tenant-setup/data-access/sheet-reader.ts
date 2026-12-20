/**
 * Lee una planilla Excel (.xlsx) o CSV y la convierte en filas con su número de fila, como pide el contrato 02:
 * el front lee la planilla y manda las filas en JSON. El CSV acepta coma o punto y coma, comillas y BOM; el .xlsx se lee
 * con `read-excel-file` (T-157), que se carga solo al subir una planilla.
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
  return mapSheet(parseCsv(text), columns);
}

/** Formatos que aceptan los `<input type="file">` de importación. */
export const SHEET_ACCEPT = '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Lo que se le dice a quien sube otro formato (por ejemplo .xls, de Excel antiguo). */
export const SHEET_FORMAT_PROBLEM = 'Sube la planilla en Excel (.xlsx) o CSV. Si es un .xls antiguo: Archivo › Guardar como › Libro de Excel.';

export type SheetFileResult = { rows: SheetRow[]; missing: string[]; problem: string | null };

/** Lee el archivo subido, en .xlsx (la primera hoja) o CSV. Nunca lanza: los problemas vuelven en `problem`. */
export async function readSheetFile(file: File, columns: Record<string, string[]>): Promise<SheetFileResult> {
  const fail = (problem: string): SheetFileResult => ({ rows: [], missing: [], problem });
  try {
    if (/\.csv$/i.test(file.name)) return { ...readSheet(await file.text(), columns), problem: null };
    if (!/\.xlsx$/i.test(file.name)) return fail(SHEET_FORMAT_PROBLEM);
    const { readSheet: readXlsxSheet } = await import('read-excel-file/browser');
    const data = await readXlsxSheet(file);
    return { ...mapSheet(data.map((row) => row.map(cellText)), columns), problem: null };
  } catch {
    return fail('No pudimos leer la planilla. Revisa que no esté protegida con contraseña y vuelve a subirla.');
  }
}

/** Celda de Excel a texto: fechas como AAAA-MM-DD (así las lee el backend) y números sin decimales sobrantes. */
function cellText(value: string | number | boolean | Date | null): string {
  if (value === null) return '';
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  if (typeof value === 'boolean') return value ? 'sí' : 'no';
  return String(value);
}

function mapSheet(table: string[][], columns: Record<string, string[]>): { rows: SheetRow[]; missing: string[] } {
  const [header = [], ...body] = table;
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
