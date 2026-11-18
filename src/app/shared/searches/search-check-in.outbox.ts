import { inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, from, Observable, of, tap, throwError } from 'rxjs';
import { CreateMySearchCheckInRequestDto } from 'src/app/core/api/operations/models';
import { SearchCheckIn, SearchesApi } from './searches.api';

const QUEUE_KEY = 'gerab.search-check-ins';
const TOKEN_KEY = 'gerab.search-tokens';

/**
 * Entradas y salidas del voluntario con el QR de la búsqueda (contrato 24). En terreno suele no haber señal: si no se
 * puede enviar, queda guardada con su `id` y su hora real, y sale sola al recuperar la conexión (es idempotente). El
 * QR de cada búsqueda también se guarda, para poder salir con «Salir de la búsqueda» sin volver a escanearlo.
 */
@Injectable({ providedIn: 'root' })
export class SearchCheckInOutbox {
  readonly #api = inject(SearchesApi);
  readonly $pending = signal<readonly CreateMySearchCheckInRequestDto[]>(read(QUEUE_KEY) ?? []);
  #flushing = false;

  constructor() {
    if (typeof window !== 'undefined') window.addEventListener('online', () => this.flush());
    this.flush();
  }

  /** Envía ahora; sin red, la deja en la cola y responde null. Un error del backend (QR inválido) sí se informa. */
  send(body: CreateMySearchCheckInRequestDto): Observable<SearchCheckIn | null> {
    return this.#api.myCheckIn(body).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 0) {
          this.#save([...this.$pending(), body]);
          return of(null);
        }
        return throwError(() => error);
      }),
    );
  }

  flush() {
    if (this.#flushing || !this.$pending().length) return;
    this.#flushing = true;
    const [next] = this.$pending();
    this.#api
      .myCheckIn(next)
      .pipe(
        tap(() => this.#save(this.$pending().filter((item) => item.id !== next.id))),
        catchError((error: unknown) => {
          // Sin red: se reintenta al volver. Rechazada por el backend: no tiene arreglo, se descarta.
          if (!(error instanceof HttpErrorResponse && error.status === 0)) this.#save(this.$pending().filter((item) => item.id !== next.id));
          return from([null]);
        }),
      )
      .subscribe(() => {
        this.#flushing = false;
        if (navigator.onLine && this.$pending().length) this.flush();
      });
  }

  rememberToken(incidentId: string, token: string) {
    write(TOKEN_KEY, { ...(read<Record<string, string>>(TOKEN_KEY) ?? {}), [incidentId]: token });
  }

  token(incidentId: string): string | null {
    return read<Record<string, string>>(TOKEN_KEY)?.[incidentId] ?? null;
  }

  #save(list: readonly CreateMySearchCheckInRequestDto[]) {
    this.$pending.set(list);
    write(QUEUE_KEY, list);
  }
}

/** El id de la emergencia que va dentro del QR (`GERAB-S:<base64url(incidentId.version)>.<firma>`). */
export function searchQrIncidentId(token: string): string | null {
  try {
    const body = token.replace(/^GERAB-S:/, '').split('.')[0];
    const decoded = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const id = decoded.split('.')[0];
    return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: se envía igual cuando haya red.
  }
}
