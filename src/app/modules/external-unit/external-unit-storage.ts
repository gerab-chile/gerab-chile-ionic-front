/**
 * El celular del jefe externo guarda el enlace de su página (contrato 53: «Guardar el token en el celular»), por código
 * de ingreso, para volver sin anunciarse de nuevo. Sin almacenamiento (ventana privada), se pierde al cerrar.
 */
const KEY = 'gerab.external-unit';

type Saved = Record<string, Readonly<{ token: string; announcementId: string }>>;

function read(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved;
  } catch {
    return {};
  }
}

function write(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Sin almacenamiento: la página sigue abierta mientras no se cierre.
  }
}

export function savedToken(code: string): string | null {
  return read()[code.toUpperCase()]?.token ?? null;
}

export function saveToken(code: string, token: string, announcementId: string) {
  write({ ...read(), [code.toUpperCase()]: { token, announcementId } });
}

/** Una página que ya no sirve (retirada, descartada o cerrada): se olvida para no volver a ella. */
export function forgetToken(token: string) {
  const saved = read();
  for (const [code, entry] of Object.entries(saved)) if (entry.token === token) delete saved[code];
  write(saved);
}
