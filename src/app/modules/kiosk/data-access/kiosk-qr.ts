/**
 * Lo que lleva un QR de GERAB:
 * - `GERAB-K:` el marcador del cuartel, con el código rotativo del contrato 09 (`GET /kiosk/code`, campo `code`), que
 *   vence en 30 a 60 s;
 * - `GERAB-V:` el QR impreso dentro de un carro (contrato 15); el backend recibe el texto completo.
 * Los dos solo sirven con la sesión del voluntario.
 */
const KIOSK_PREFIX = 'GERAB-K:';
const VEHICLE_PREFIX = 'GERAB-V:';

export type GerabQr = Readonly<{ kind: 'KIOSK'; code: string }> | Readonly<{ kind: 'VEHICLE'; token: string }>;

export function kioskQrValue(code: string): string {
  return `${KIOSK_PREFIX}${code}`;
}

/** null si el QR no es de GERAB. */
export function readGerabQr(raw: string): GerabQr | null {
  const value = raw.trim();
  if (value.startsWith(KIOSK_PREFIX) && value.length > KIOSK_PREFIX.length) return { kind: 'KIOSK', code: value.slice(KIOSK_PREFIX.length) };
  if (value.startsWith(VEHICLE_PREFIX) && value.length > VEHICLE_PREFIX.length) return { kind: 'VEHICLE', token: value };
  return null;
}
