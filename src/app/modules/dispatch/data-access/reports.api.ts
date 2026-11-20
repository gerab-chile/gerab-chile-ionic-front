import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { OperationsApi } from 'src/app/core/api/operations';
import { exportReportIncidents, findAllReportIncidents, findResponseTimesReport, findTenantSettings, updateTenantSettings } from 'src/app/core/api/operations/functions';
import {
  IncidentStatus,
  PaginationMetaDto,
  ReportIncidentResponseDto,
  ResponseTimeSegment,
  ResponseTimeSegmentResponseDto,
  ResponseTimeTargetsResponseDto,
  ResponseTimesReportResponseDto,
  SegmentTimesResponseDto,
} from 'src/app/core/api/operations/models';
import { CsvFile } from './fleet.models';
import { FleetApi } from './fleet.api';

/* Contrato 12 · fleet-and-reports: tiempos clave y listado de emergencias (`reports:see`). */
export type { ResponseTimeSegment };
export type ResponseTimes = Readonly<ResponseTimesReportResponseDto>;
export type SegmentSummary = Readonly<ResponseTimeSegmentResponseDto>;
export type SegmentTimes = Readonly<SegmentTimesResponseDto>;
export type ReportIncident = Readonly<ReportIncidentResponseDto>;
export type ReportIncidentsPage = Readonly<{ data: readonly ReportIncident[]; pagination: PaginationMetaDto | null }>;
/** Un mes de la tendencia: `YYYY-MM` y sus tiempos clave. */
/** Las metas del cuerpo por tramo, en segundos; null sin meta. */
export type ResponseTimeTargets = Readonly<ResponseTimeTargetsResponseDto>;
export type MonthTimes = Readonly<{ month: string; times: ResponseTimes }>;

/** Los filtros de los informes. Fechas `YYYY-MM-DD` en la hora del cuerpo; sin fechas, el mes en curso (hasta 366 días). */
export type ReportFilters = Readonly<{ from?: string; to?: string; incidentTypeId?: string; companyId?: string; status?: IncidentStatus[]; /** Simulacros (contrato 28): sin esto no cuentan. */ includeDrills?: boolean }>;

/** Los tramos en el orden del informe, con la llave de `SegmentTimes`. */
export const SEGMENTS: readonly Readonly<{ segment: ResponseTimeSegment; key: keyof SegmentTimes; label: string }>[] = [
  { segment: 'CALL_TO_ALARM', key: 'callToAlarm', label: 'Llamado → alarma' },
  { segment: 'ALARM_TO_DEPARTURE', key: 'alarmToDeparture', label: 'Alarma → primera salida' },
  { segment: 'DEPARTURE_TO_ON_SCENE', key: 'departureToOnScene', label: 'Salida → 6-3 en el lugar' },
  { segment: 'ON_SCENE_TO_CONTROLLED', key: 'onSceneToControlled', label: '6-3 → 6-7 controlada' },
];

/**
 * Informes (contrato 12): tiempos clave por tramo y el listado de emergencias, con los mismos tiempos del parte. Con
 * alcance de compañía, solo las emergencias a las que fue un carro de esa compañía (otra compañía: 403).
 */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  readonly #api = inject(OperationsApi);
  readonly #fleet = inject(FleetApi);

  /** 400 DATE_RANGE_TOO_LONG { maxDays }. */
  responseTimes(filters: ReportFilters): Observable<ResponseTimes> {
    return this.#api.invoke(findResponseTimesReport, clean(filters));
  }

  /** Las metas del cuerpo (`tenant-settings:see`). */
  targets(): Observable<ResponseTimeTargets> {
    return this.#api.invoke(findTenantSettings).pipe(map((settings) => settings.responseTimeTargets));
  }

  /** Guardar las metas (`tenant-settings:manage`); null quita la meta de ese tramo. */
  updateTargets(targets: ResponseTimeTargets): Observable<ResponseTimeTargets> {
    return this.#api.invoke(updateTenantSettings, { body: { responseTimeTargets: { ...targets } } }).pipe(map((settings) => settings.responseTimeTargets));
  }

  /**
   * La tendencia de los últimos meses (incluido el actual), con la clave y la compañía de los filtros: un informe por
   * mes, en paralelo. Cuántas emergencias entran en «llamado → alarma» es cuántas se recibieron ese mes.
   */
  trend(filters: Omit<ReportFilters, 'from' | 'to'>, months = 6): Observable<MonthTimes[]> {
    const now = new Date();
    const ranges = Array.from({ length: months }, (_, index) => {
      const first = new Date(now.getFullYear(), now.getMonth() - (months - 1 - index), 1);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
      return { month: isoDate(first).slice(0, 7), from: isoDate(first), to: isoDate(last) };
    });
    return forkJoin(ranges.map((range) => this.responseTimes({ ...filters, from: range.from, to: range.to }).pipe(map((times) => ({ month: range.month, times })))));
  }

  incidents(filters: ReportFilters, page: number, perPage = 25): Observable<ReportIncidentsPage> {
    return this.#api
      .invoke(findAllReportIncidents, { ...clean(filters), page, perPage })
      .pipe(map((result) => ({ data: result.data ?? [], pagination: result.pagination ?? null })));
  }

  /** CSV con BOM, hasta 5000 filas (422 EXPORT_TOO_LARGE { rows, limit }). */
  exportIncidents(filters: ReportFilters): Observable<CsvFile> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(clean(filters))) {
      for (const item of Array.isArray(value) ? value : [value]) params = params.append(key, String(item));
    }
    return this.#fleet.downloadCsv(exportReportIncidents.PATH, params, `emergencias-${filters.from ?? ''}_${filters.to ?? ''}.csv`);
  }
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function clean(filters: ReportFilters) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== '' && value !== false && !(Array.isArray(value) && !value.length))) as ReportFilters;
}

/** «1:35» o «31:00» (minutos y segundos); sobre una hora, «1:02:05». */
export function segmentDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}
