import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { createAvailabilityReport, createStationAttendanceCheckOut, findAvailabilityBoard } from 'src/app/core/api/operations/functions';
import { withEtag } from 'src/app/core/interceptor';
import { AvailabilityBoard, ReceivedReportInput } from 'src/app/modules/kiosk/data-access';

/** Pantalla de disponibilidad del cuerpo (contrato 09). */
@Injectable({ providedIn: 'root' })
export class AvailabilityBoardApi {
  readonly #api = inject(OperationsApi);

  /** `GET /availability-board` con ETag (dispatch-center:operate o availability:register). */
  board(): Observable<AvailabilityBoard> {
    return this.#api.invoke(findAvailabilityBoard, {}, withEtag());
  }

  /** `POST /availability-reports`: 0-9 o 0-8 recibido por radio, teléfono o WhatsApp. Idempotente por id. */
  /** `POST /station-attendances/{id}/check-out`: la salida que alguien olvidó marcar (queda `MANUAL`). */
  checkOut(attendanceId: string, checkedOutAt: string, note: string | null): Observable<unknown> {
    return this.#api.invoke(createStationAttendanceCheckOut, { attendanceId, body: { checkedOutAt, note } });
  }

  registerReport(input: ReceivedReportInput): Observable<unknown> {
    return this.#api.invoke(createAvailabilityReport, { body: { ...input } });
  }
}
