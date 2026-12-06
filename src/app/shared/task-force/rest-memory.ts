/**
 * Los descansos abiertos desde este equipo (contrato 53). `RELIEF_ENDED` pide el id del evento que abrió el descanso y
 * la lectura no lo trae, así que se recuerda aquí, por emergencia y por quién descansa («D:», «E:», «F:», «P:»). Un
 * descanso abierto desde otro equipo se termina sacando a la unidad del sector de descanso.
 */
const KEY = 'gerab.task-force.rests';

type Memory = Record<string, Record<string, string>>;

function read(): Memory {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Memory;
  } catch {
    return {};
  }
}

function write(memory: Memory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Sin almacenamiento (ventana privada): el descanso se termina desde el sector de descanso.
  }
}

export function rememberRest(incidentId: string, targetKey: string, reliefId: string) {
  const memory = read();
  memory[incidentId] = { ...(memory[incidentId] ?? {}), [targetKey]: reliefId };
  write(memory);
}

export function recallRest(incidentId: string, targetKey: string): string | null {
  return read()[incidentId]?.[targetKey] ?? null;
}

export function forgetRest(incidentId: string, targetKey: string) {
  const memory = read();
  if (!memory[incidentId]?.[targetKey]) return;
  delete memory[incidentId][targetKey];
  write(memory);
}
