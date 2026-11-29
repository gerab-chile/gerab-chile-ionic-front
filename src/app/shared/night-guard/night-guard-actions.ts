import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { readApiError } from 'src/app/core/utils';
import { ToastService } from 'src/ui';
import { NightGuardShiftChange, nightGuardErrorText } from './night-guard';
import { NightGuardApi } from './night-guard.api';

/**
 * Las acciones de la guardia con su aviso: cada una responde `true` si salió. Las usan la tarjeta del inicio y la
 * pantalla «Guardias».
 */
@Injectable({ providedIn: 'root' })
export class NightGuardActions {
  readonly #api = inject(NightGuardApi);
  readonly #toast = inject(ToastService);

  join(nightGuardId: string, label: string, firefighterId?: string, name?: string): Observable<boolean> {
    return this.#run(this.#api.join(nightGuardId, firefighterId), (warnings) =>
      firefighterId
        ? `Inscribiste a ${name ?? 'la persona'} en la guardia${warnings.includes('OVER_QUOTA') ? ', por sobre el cupo' : ''}.`
        : `Te anotaste en la guardia · ${label}.`,
    );
  }

  change(shiftId: string, status: NightGuardShiftChange, reason?: string | null, other?: string): Observable<boolean> {
    const text: Record<NightGuardShiftChange, string> = {
      COVER_REQUESTED: 'Pediste cobertura. Sigues en la guardia hasta que alguien la tome.',
      SCHEDULED: 'Ya no pides cobertura. Sigues en la guardia.',
      RELEASED: other ? `Sacaste a ${other} de la guardia.` : 'Soltaste la guardia.',
    };
    return this.#run(this.#api.change(shiftId, status, reason), () => text[status]);
  }

  cover(shiftId: string, name: string): Observable<boolean> {
    return this.#run(this.#api.cover(shiftId), () => `Cubres la guardia de ${name}. Le avisamos.`);
  }

  #run(request: Observable<{ warnings: readonly string[] }>, success: (warnings: readonly string[]) => string): Observable<boolean> {
    return request.pipe(
      map((result) => {
        this.#toast.show(success(result.warnings ?? []), 'success');
        return true;
      }),
      catchError((error) => {
        const { code, status, details } = readApiError(error);
        this.#toast.show(nightGuardErrorText(code, status, details), 'error');
        return of(false);
      }),
    );
  }
}
