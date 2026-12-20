import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createPublicKioskEnrollment, createPublicKioskEnrollmentLookup } from 'src/app/core/api/operations/functions';
import { KioskEnrollmentLookupResponseDto, KioskEnrollmentResponseDto, KioskKind } from 'src/app/core/api/operations/models';
import { readApiError } from 'src/app/core/utils';

export type EnrollmentLookup = Readonly<KioskEnrollmentLookupResponseDto>;
export type EnrollmentResult = Readonly<KioskEnrollmentResponseDto>;
export type EnrollmentKind = KioskKind;
export type EnrollmentTarget = Readonly<{ kind: EnrollmentKind; stationId?: string; vehicleId?: string; name: string }>;

/** El mismo id que usa el registro del push (`PushService`): uno por instalación, en el almacenamiento del navegador. */
const INSTALLATION_KEY = 'gerab.installationId';

/**
 * Código del cuerpo para equipos (contrato 67 § 3): la tablet sin vincular escribe el código de 8 dígitos que muestra
 * la administración, elige qué es y a cuál, y queda vinculada sola. Sin sesión: las dos rutas son públicas, con límite
 * de intentos.
 */
@Injectable({ providedIn: 'root' })
export class KioskEnrollmentApi {
  readonly #api = inject(OperationsApi);

  /** `POST /public/kiosk-enrollments/lookup`: el cuerpo, sus cuarteles y sus carros (sin datos de personas). */
  lookup(code: string): Observable<EnrollmentLookup> {
    return this.#api.invoke(createPublicKioskEnrollmentLookup, { body: { code: digitsOf(code) } });
  }

  /** `POST /public/kiosk-enrollments`: idempotente por el id de la instalación mientras el código siga abierto. */
  enroll(code: string, target: EnrollmentTarget): Observable<EnrollmentResult> {
    return this.#api.invoke(createPublicKioskEnrollment, { body: { id: installationId(), code: digitsOf(code), ...target } });
  }
}

/** Solo los números: el código se muestra «4829 1307» y se acepta con o sin espacio. */
export function digitsOf(code: string): string {
  return code.replace(/\D/g, '').slice(0, 8);
}

/** «48291307» → «4829 1307», mientras se escribe. */
export function formatEnrollmentCode(code: string): string {
  const digits = digitsOf(code);
  return digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits;
}

/** Errores del contrato 67 en lenguaje humano. */
export function enrollmentErrorMessage(error: unknown): string {
  const { status, code, details } = readApiError(error);
  if (code === 'ENROLLMENT_CODE_INVALID') return 'Ese código no sirve. Revisa los números o pide a la administración el código vigente.';
  if (code === 'ENROLLMENT_TARGET_INVALID') return 'Ese cuartel o carro ya no está disponible. Elige otro.';
  if (code === 'COMMAND_TABLET_DISABLED') return 'El cuerpo no tiene activa la tablet de mando. Pide a la administración que la active.';
  if (status === 429 || code === 'RATE_LIMITED') return `Demasiados intentos. Vuelve a intentarlo ${retryWhen(error, details)}.`;
  if (status === 400) return 'Escribe los 8 números del código.';
  return 'No hay conexión. Conecta la tablet a internet y vuelve a intentarlo.';
}

/** `retryAfterSeconds` en el cuerpo o `Retry-After` en la cabecera; «a las 21:40» o «en unos minutos». */
function retryWhen(error: unknown, details: Record<string, unknown>): string {
  const header = error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null;
  const seconds = Number(details['retryAfterSeconds'] ?? header);
  if (!Number.isFinite(seconds) || seconds <= 0) return 'en unos minutos';
  if (seconds < 90) return 'en un minuto';
  const at = new Date(Date.now() + seconds * 1000).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `a las ${at}`;
}

function installationId(): string {
  try {
    let id = localStorage.getItem(INSTALLATION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(INSTALLATION_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
