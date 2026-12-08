import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import {
  createImprovementTaskStatus,
  createIncidentReviewStatus,
  deleteIncidentReviewItem,
  findAllFirefighters,
  findAllImprovementTasks,
  findAllIncidentReviews,
  findAllMyImprovementTasks,
  findIncidentReview,
  updateIncidentReviewItem,
  updateIncidentReviewTask,
  updateIncidentReviewWildfireQuestion,
} from 'src/app/core/api/operations/functions';
import { ImprovementTaskPageResponseDto, IncidentReviewPageResponseDto, PutImprovementTaskRequestDto, PutReviewItemRequestDto, WildfireQuestionAnswer, WildfireQuestionCode } from 'src/app/core/api/operations/models';
import { withEtag } from 'src/app/core/interceptor';
import { ImprovementTask, ImprovementTaskStatus, IncidentReview, IncidentReviewStatusFilter, ReviewCategory } from './reviews';

/**
 * La revisión post-emergencia y sus tareas de mejora (contrato 39). Escriben quien tiene `incidents:close` y quien
 * estuvo a cargo (`canEdit`); con `reports:see` se lee. Ítems y tareas llevan un id del equipo, para reintentar sin
 * duplicar.
 */
@Injectable({ providedIn: 'root' })
export class ReviewsApi {
  readonly #api = inject(OperationsApi);

  /** 404 REVIEW_NOT_FOUND antes del cierre operativo. */
  review(incidentId: string): Observable<IncidentReview> {
    return this.#api.invoke(findIncidentReview, { id: incidentId }, withEtag());
  }

  /** Crea o edita un «Qué funcionó» / «Qué mejorar»; responde la revisión completa. */
  saveItem(incidentId: string, itemId: string, body: PutReviewItemRequestDto): Observable<IncidentReview> {
    return this.#api.invoke(updateIncidentReviewItem, { id: incidentId, itemId, body });
  }

  deleteItem(incidentId: string, itemId: string): Observable<void> {
    return this.#api.invoke(deleteIncidentReviewItem, { id: incidentId, itemId });
  }

  /** Sin `version` la crea; con `version`, la edita (409 STALE_IMPROVEMENT_TASK). */
  /** Contrato 56: la respuesta a una pregunta forestal. */
  answerQuestion(incidentId: string, code: WildfireQuestionCode, answer: WildfireQuestionAnswer, note: string | null): Observable<IncidentReview> {
    return this.#api.invoke(updateIncidentReviewWildfireQuestion, { id: incidentId, code, body: { answer, note } });
  }

  saveTask(incidentId: string, taskId: string, body: PutImprovementTaskRequestDto): Observable<ImprovementTask> {
    return this.#api.invoke(updateIncidentReviewTask, { id: incidentId, taskId, body });
  }

  /** Cerrar (`COMPLETED`) o reabrir (`DRAFT`). */
  setStatus(incidentId: string, status: 'COMPLETED' | 'DRAFT'): Observable<IncidentReview> {
    return this.#api.invoke(createIncidentReviewStatus, { id: incidentId, body: { status } });
  }

  /** `DONE` lo marca el responsable o quien revisa; `OPEN` y `CANCELLED`, solo quien revisa. */
  setTaskStatus(taskId: string, status: ImprovementTaskStatus, note?: string): Observable<ImprovementTask> {
    return this.#api.invoke(createImprovementTaskStatus, { taskId, body: { id: crypto.randomUUID(), status, ...(note ? { note } : {}) } });
  }

  tasks(filters: Readonly<{ status?: ImprovementTaskStatus[]; category?: ReviewCategory; overdue?: boolean; cursor?: string }>): Observable<ImprovementTaskPageResponseDto> {
    return this.#api.invoke(findAllImprovementTasks, { limit: 50, ...filters });
  }

  myTasks(): Observable<ImprovementTask[]> {
    return this.#api.invoke(findAllMyImprovementTasks, { status: ['OPEN'] });
  }

  /** Para elegir al responsable: personas activas del cuerpo (pide `personnel:see`; sin él, 403 y se escribe un cargo). */
  people(search: string): Observable<readonly Readonly<{ id: string; name: string }>[]> {
    return this.#api
      .invoke(findAllFirefighters, { search, active: true, perPage: 8 })
      .pipe(map((page) => (page.data ?? []).map((person) => ({ id: person.id, name: [person.name, person.fatherLastName, person.motherLastName].filter(Boolean).join(' ') }))));
  }

  reviews(filters: Readonly<{ status?: IncidentReviewStatusFilter; isDrill?: boolean; cursor?: string }>): Observable<IncidentReviewPageResponseDto> {
    return this.#api.invoke(findAllIncidentReviews, { limit: 50, ...filters });
  }
}
