/**
 * Lo que lleva un QR de GERAB. El del marcador del cuartel lleva el código rotativo del contrato 09 (`GET /kiosk/code`,
 * campo `code`), que vence en 30 a 60 s y solo sirve con la sesión del voluntario. El prefijo deja distinguirlo de otros
 * QR (por ejemplo, el de un carro, cuando llegue).
 */
const KIOSK_PREFIX = 'GERAB-K:';

export type GerabQr = Readonly<{ kind: 'KIOSK'; code: string }>;

export function kioskQrValue(code: string): string {
  return `${KIOSK_PREFIX}${code}`;
}

/** null si el QR no es de GERAB. */
export function readGerabQr(raw: string): GerabQr | null {
  const value = raw.trim();
  if (value.startsWith(KIOSK_PREFIX) && value.length > KIOSK_PREFIX.length) return { kind: 'KIOSK', code: value.slice(KIOSK_PREFIX.length) };
  return null;
}
