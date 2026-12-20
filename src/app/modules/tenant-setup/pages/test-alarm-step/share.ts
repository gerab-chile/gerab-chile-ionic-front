/**
 * Mensajes para mandar por WhatsApp en la puesta en marcha (T-157): el enlace personal de acceso y el de instalar la
 * app. `wa.me` abre WhatsApp con el texto listo; con el celular de la ficha, directo a esa persona.
 */

/** «1.ª Compañía», o «Cuerpo» si no tiene compañía. */
export function companyShort(number: number | null): string {
  return number === null ? 'Cuerpo' : `${number}.ª Compañía`;
}

/** `https://wa.me/56912345678?text=…`; sin celular, WhatsApp pide elegir el contacto. */
export function whatsappUrl(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const number = digits.length === 9 && digits.startsWith('9') ? `56${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function inviteMessage(name: string, tenant: string | null, url: string): string {
  return `Hola ${firstName(name)}. ${tenant ?? 'Tu cuerpo de bomberos'} ya usa GERAB para las alarmas. Entra con este enlace personal, crea tu contraseña e instala la app: ${url}`;
}

export function installMessage(name: string, tenant: string | null, url: string): string {
  return `Hola ${firstName(name)}. Para que te suene la alarma de ${tenant ?? 'tu cuerpo'}, instala la app GERAB en tu celular y entra con tu cuenta: ${url}`;
}
