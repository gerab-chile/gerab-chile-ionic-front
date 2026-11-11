import { inject, Injectable, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { AttendanceApi, Boarding, BoardingLocation, boardingErrorText, boardingMessage } from 'src/app/modules/attendance/data-access';
import { QrScannerService } from 'src/app/core/services/qr-scanner';
import { readApiError } from 'src/app/core/utils';
import { CheckInResult, checkInErrorText, checkInMessage, readGerabQr, StationCheckInApi } from 'src/app/modules/kiosk/data-access';
import { ToastService } from 'src/ui';

/**
 * El botón «Escanear» del centro de la barra inferior: lee un QR de GERAB y hace lo que corresponde:
 * - el del marcador del cuartel marca la entrada o la salida (contrato 09);
 * - el de un carro deja al voluntario en la tripulación o en la asistencia de la emergencia, con la posición del celular
 *   (contrato 15: a 200 m o menos del carro o de la emergencia).
 * En el navegador, o sin cámara, se abre la hoja para escribir el código del marcador.
 */
@Injectable({ providedIn: 'root' })
export class QrActionsService {
  readonly #scanner = inject(QrScannerService);
  readonly #checkIn = inject(StationCheckInApi);
  readonly #toast = inject(ToastService);
  readonly #attendance = inject(AttendanceApi);

  /** Hoja para escribir el código del marcador. */
  readonly $manualCheckIn = signal(false);
  /** La última marca hecha desde aquí (el inicio se actualiza con ella). */
  readonly $lastCheckIn = signal<CheckInResult | null>(null);
  /** El último abordaje a un carro hecho desde aquí. */
  readonly $lastBoarding = signal<Boarding | null>(null);
  #scanning = false;

  async scan() {
    if (!this.#scanner.available) return this.$manualCheckIn.set(true);
    if (this.#scanning) return;
    this.#scanning = true;
    const result = await this.#scanner.scan('Apunta a un QR de GERAB');
    this.#scanning = false;
    if (result.value === null) {
      if (result.reason === 'NO_CAMERA') this.#toast.show('La app no tiene permiso para usar la cámara. Actívalo en los ajustes del teléfono.', 'warning');
      if (result.reason === 'UNAVAILABLE') this.$manualCheckIn.set(true);
      return;
    }
    const qr = readGerabQr(result.value);
    if (!qr) return this.#toast.show('Ese QR no es de GERAB.', 'warning');
    if (qr.kind === 'KIOSK') this.#markStation(qr.code);
    else void this.#board(qr.token);
  }

  checkedIn(result: CheckInResult) {
    this.$manualCheckIn.set(false);
    this.$lastCheckIn.set(result);
    this.#toast.show(checkInMessage(result), 'success');
  }

  /** QR del carro: con la posición (si el teléfono la da en 10 s); sin ella, el backend dice si la necesita. */
  async #board(token: string) {
    const location = await currentLocation();
    this.#attendance.board(crypto.randomUUID(), token, location).subscribe({
      next: (boarding) => {
        this.$lastBoarding.set(boarding);
        this.#toast.show(boardingMessage(boarding), 'success');
      },
      error: (error) => {
        const { code, status, details } = readApiError(error);
        this.#toast.show(boardingErrorText(code, status, details), 'error');
      },
    });
  }

  #markStation(code: string) {
    this.#checkIn.checkIn(crypto.randomUUID(), code).subscribe({
      next: (result) => this.checkedIn(result),
      error: (error) => {
        const { code: apiCode, status } = readApiError(error);
        this.#toast.show(checkInErrorText(apiCode, status), 'error');
      },
    });
  }
}

async function currentLocation(): Promise<BoardingLocation | null> {
  try {
    const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
    return { lat: coords.latitude, lng: coords.longitude, accuracyM: coords.accuracy ?? null };
  } catch {
    return null;
  }
}
