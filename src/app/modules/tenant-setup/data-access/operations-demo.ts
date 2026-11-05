import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { delay, Observable, of, throwError } from 'rxjs';
import {
  CompanyDto,
  DriverQualificationDto,
  FirefighterDto,
  FirefighterImportRow,
  FirefighterInput,
  FirefightersQuery,
  ImportReport,
  ImportRowError,
  IncidentTypeDto,
  IncidentTypeInput,
  RadioCodeDto,
  SetupWarning,
  StationDto,
  VehicleDto,
  VehicleImportRow,
  VehicleInput,
  VehicleType,
  WithWarnings,
} from './operations.models';

/*
 * DEMO · Simulador en memoria del contrato 02-tenant-setup (ACORDADO). Se borra al integrar cada etapa:
 * los servicios de data-access pasan a llamar a /operations/api y las pantallas no cambian.
 * Reproduce las reglas acordadas: 409 DUPLICATE_VALUE y RECORD_IN_USE con conteos, warnings, borrado lógico,
 * importación todo o nada con informe por fila.
 */

const LATENCY_MS = 180;
const id = () => crypto.randomUUID();
const today = () => new Date().toISOString().slice(0, 10);

function apiError(status: number, code: string, message: string, details: Record<string, unknown> = {}): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status, error: { statusCode: status, code, message, details } }));
}
const ok = <T>(value: T): Observable<T> => of(structuredClone(value)).pipe(delay(LATENCY_MS));

// Copias internas mutables de los tipos del contrato (solo dentro del simulador).
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type Company = Mutable<Omit<CompanyDto, 'stationIds'>> & { deleted?: boolean };
type Station = Mutable<StationDto> & { deleted?: boolean };
type Vehicle = Mutable<Omit<VehicleDto, 'qualifiedDriversCount'>> & { deleted?: boolean };
type Qualification = Mutable<DriverQualificationDto> & { firefighterId: string };
type Firefighter = Mutable<Omit<FirefighterDto, 'qualifications' | 'sensitiveHidden'>> & { rut: string };
type IncidentType = Mutable<Omit<IncidentTypeDto, 'children'>> & { parentId: string | null; deleted?: boolean };

const VEHICLE_TYPES: VehicleType[] = ['PUMP', 'LADDER', 'RESCUE', 'TANKER', 'COMMAND', 'SPECIALTY'];
const TYPE_BY_LABEL: Record<string, VehicleType> = {
  bomba: 'PUMP',
  portaescala: 'LADDER',
  portaescalas: 'LADDER',
  rescate: 'RESCUE',
  cisterna: 'TANKER',
  aljibe: 'TANKER',
  jefatura: 'COMMAND',
  especialidad: 'SPECIALTY',
};

@Injectable({ providedIn: 'root' })
export class OperationsDemoStore {
  readonly #companies: Company[] = [];
  readonly #stations: Station[] = [];
  readonly #vehicles: Vehicle[] = [];
  readonly #firefighters: Firefighter[] = [];
  readonly #qualifications: Qualification[] = [];
  readonly #incidentTypes: IncidentType[] = [];
  readonly #radioCodes: RadioCodeDto[] = [];

  constructor() {
    this.#seed();
  }

  // ---------- Compañías y cuarteles de ejemplo (el paso 2 ya usa el backend; los pasos 3 y 4 en vista previa las necesitan) ----------

  companies(): Observable<CompanyDto[]> {
    return ok(this.#liveCompanies().sort((a, b) => a.number - b.number).map((c) => this.#companyDto(c)));
  }

  stations(): Observable<StationDto[]> {
    return ok(this.#liveStations().map(({ deleted: _, ...s }) => s));
  }

  // ---------- Paso 3 · Carros ----------

  vehicles(): Observable<VehicleDto[]> {
    return ok(this.#liveVehicles().map((v) => this.#vehicleDto(v)));
  }

  createVehicle(input: VehicleInput): Observable<WithWarnings<VehicleDto>> {
    const check = this.#checkVehicle(input);
    if (check) return check;
    if (this.#liveVehicles().some((v) => v.code.toUpperCase() === input.code.trim().toUpperCase())) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'code' });
    const vehicle: Vehicle = {
      id: id(),
      code: input.code.trim().toUpperCase(),
      type: input.type,
      companyId: input.companyId,
      stationId: input.stationId,
      capabilities: (input.capabilities ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean),
      status: 'AVAILABLE',
      outOfServiceReason: null,
    };
    this.#vehicles.push(vehicle);
    return ok({ ...this.#vehicleDto(vehicle), warnings: this.#vehicleWarnings(vehicle) });
  }

  updateVehicle(vehicleId: string, input: Partial<VehicleInput>): Observable<WithWarnings<VehicleDto>> {
    const vehicle = this.#liveVehicles().find((v) => v.id === vehicleId);
    if (!vehicle) return apiError(404, 'NOT_FOUND', 'Vehicle not found');
    const next = { ...vehicle, ...input };
    const check = this.#checkVehicle(next);
    if (check) return check;
    if (input.code && this.#liveVehicles().some((v) => v.id !== vehicleId && v.code.toUpperCase() === input.code!.trim().toUpperCase()))
      return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'code' });
    Object.assign(vehicle, {
      ...input,
      ...(input.code ? { code: input.code.trim().toUpperCase() } : {}),
      ...(input.capabilities ? { capabilities: input.capabilities.map((c) => c.trim().toLowerCase()).filter(Boolean) } : {}),
    });
    return ok({ ...this.#vehicleDto(vehicle), warnings: this.#vehicleWarnings(vehicle) });
  }

  setOutOfService(vehicleId: string, reason: string | null): Observable<VehicleDto> {
    const vehicle = this.#liveVehicles().find((v) => v.id === vehicleId);
    if (!vehicle) return apiError(404, 'NOT_FOUND', 'Vehicle not found');
    vehicle.status = reason ? 'OUT_OF_SERVICE' : 'AVAILABLE';
    vehicle.outOfServiceReason = reason;
    return ok(this.#vehicleDto(vehicle));
  }

  deleteVehicle(vehicleId: string): Observable<void> {
    const vehicle = this.#liveVehicles().find((v) => v.id === vehicleId);
    if (!vehicle) return apiError(404, 'NOT_FOUND', 'Vehicle not found');
    vehicle.deleted = true; // baja: la historia queda
    return ok(undefined);
  }

  importVehicles(dryRun: boolean, rows: VehicleImportRow[]): Observable<ImportReport> {
    const errors: ImportRowError[] = [];
    const seen = new Map<string, number>();
    const parsed: { row: VehicleImportRow; input: VehicleInput; existing?: Vehicle }[] = [];
    for (const row of rows) {
      const code = row.code?.trim().toUpperCase();
      const type = TYPE_BY_LABEL[row.type?.trim().toLowerCase()] ?? (VEHICLE_TYPES.includes(row.type?.trim().toUpperCase() as VehicleType) ? (row.type.trim().toUpperCase() as VehicleType) : null);
      const companyText = row.company?.trim();
      const company = /^cuerpo$/i.test(companyText ?? '') ? null : this.#liveCompanies().find((c) => String(c.number) === companyText?.replace(/[ªº°]/g, ''));
      const station = this.#liveStations().find((s) => s.name.toLowerCase() === row.station?.trim().toLowerCase());
      const before = errors.length;
      if (!code) errors.push({ row: row.row, field: 'code', code: 'REQUIRED', message: 'Falta la sigla' });
      else if (seen.has(code)) errors.push({ row: row.row, field: 'code', code: 'DUPLICATE_IN_FILE', message: `Repetida en la fila ${seen.get(code)}` });
      if (!row.type?.trim()) errors.push({ row: row.row, field: 'type', code: 'REQUIRED', message: 'Falta el tipo' });
      else if (!type) errors.push({ row: row.row, field: 'type', code: 'INVALID_VALUE', message: `Tipo desconocido: ${row.type}` });
      if (!companyText) errors.push({ row: row.row, field: 'company', code: 'REQUIRED', message: 'Falta la compañía (número o «Cuerpo»)' });
      else if (company === undefined) errors.push({ row: row.row, field: 'company', code: 'NOT_FOUND', message: `No existe la compañía ${companyText}` });
      if (!row.station?.trim()) errors.push({ row: row.row, field: 'station', code: 'REQUIRED', message: 'Falta el cuartel' });
      else if (!station) errors.push({ row: row.row, field: 'station', code: 'NOT_FOUND', message: `No existe el cuartel «${row.station}»` });
      if (code) seen.set(code, row.row);
      if (errors.length === before && code && type && station && company !== undefined)
        parsed.push({ row, input: { code, type, companyId: company?.id ?? null, stationId: station.id, capabilities: row.capabilities }, existing: this.#liveVehicles().find((v) => v.code === code) });
    }
    if (rows.length > 500) errors.push({ row: 501, field: 'row', code: 'INVALID_VALUE', message: 'Máximo 500 filas por importación' });
    const created = parsed.filter((p) => !p.existing).length;
    const updated = parsed.length - created;
    if (errors.length) return dryRun ? ok({ dryRun, created, updated, errors }) : apiError(422, 'IMPORT_HAS_ERRORS', 'Import has errors', { created: 0, updated: 0, errors });
    if (!dryRun)
      for (const p of parsed) {
        if (p.existing) Object.assign(p.existing, { ...p.input, capabilities: p.input.capabilities ?? p.existing.capabilities });
        else this.#vehicles.push({ id: id(), ...p.input, capabilities: p.input.capabilities ?? [], status: 'AVAILABLE', outOfServiceReason: null });
      }
    return ok({ dryRun, created, updated, errors: [] });
  }

  // ---------- Paso 4 · Voluntarios ----------

  firefighters(query: FirefightersQuery, canSeeSensitive: boolean): Observable<{ data: FirefighterDto[]; pagination: { page: number; perPage: number; totalItems: number; totalPages: number } }> {
    const search = query.search?.trim().toLowerCase().replace(/[.-]/g, '');
    const list = this.#firefighters
      .filter((f) => (query.active ?? true) === f.active)
      .filter((f) => !query.companyId || f.companyId === query.companyId)
      .filter((f) => !query.withoutAccount || !f.userCode)
      .filter((f) => !query.driversOnly || this.#activeQualifications(f.id).length > 0)
      .filter((f) => !search || `${f.name} ${f.fatherLastName} ${f.motherLastName ?? ''}`.toLowerCase().includes(search) || (canSeeSensitive && f.rut.replace(/[.-]/g, '').toLowerCase().includes(search)))
      .sort((a, b) => `${a.fatherLastName} ${a.name}`.localeCompare(`${b.fatherLastName} ${b.name}`));
    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / query.perPage));
    const data = list.slice((query.page - 1) * query.perPage, query.page * query.perPage).map((f) => this.#firefighterDto(f, canSeeSensitive));
    return ok({ data, pagination: { page: query.page, perPage: query.perPage, totalItems, totalPages } });
  }

  createFirefighter(input: FirefighterInput, canSeeSensitive: boolean): Observable<FirefighterDto> {
    if (!this.#liveCompanies().some((c) => c.id === input.companyId)) return apiError(404, 'NOT_FOUND', 'Company not found');
    if (this.#firefighters.some((f) => f.rut === input.rut)) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'rut' });
    const firefighter: Firefighter = {
      id: id(),
      userCode: null,
      name: input.name.trim(),
      fatherLastName: input.fatherLastName.trim(),
      motherLastName: input.motherLastName?.trim() || null,
      companyId: input.companyId,
      membershipType: input.membershipType,
      active: true,
      rut: input.rut,
      phone: input.phone?.trim() || null,
      licenseClass: input.licenseClass?.trim() || null,
      licenseExpiresOn: input.licenseExpiresOn || null,
    };
    this.#firefighters.push(firefighter);
    return ok(this.#firefighterDto(firefighter, canSeeSensitive));
  }

  updateFirefighter(firefighterId: string, input: Partial<FirefighterInput>, canSeeSensitive: boolean): Observable<FirefighterDto> {
    const firefighter = this.#firefighters.find((f) => f.id === firefighterId);
    if (!firefighter) return apiError(404, 'NOT_FOUND', 'Firefighter not found');
    if (input.rut && this.#firefighters.some((f) => f.id !== firefighterId && f.rut === input.rut)) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'rut' });
    Object.assign(firefighter, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
    return ok(this.#firefighterDto(firefighter, canSeeSensitive));
  }

  setFirefighterActive(firefighterId: string, active: boolean, canSeeSensitive: boolean): Observable<FirefighterDto> {
    const firefighter = this.#firefighters.find((f) => f.id === firefighterId);
    if (!firefighter) return apiError(404, 'NOT_FOUND', 'Firefighter not found');
    firefighter.active = active;
    return ok(this.#firefighterDto(firefighter, canSeeSensitive));
  }

  addQualification(firefighterId: string, vehicleId: string, validFrom: string, validTo: string | null): Observable<WithWarnings<DriverQualificationDto>> {
    const firefighter = this.#firefighters.find((f) => f.id === firefighterId);
    const vehicle = this.#liveVehicles().find((v) => v.id === vehicleId);
    if (!firefighter || !vehicle) return apiError(404, 'NOT_FOUND', 'Not found');
    if (this.#activeQualifications(firefighterId).some((q) => q.vehicleId === vehicleId)) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'vehicleId' });
    const qualification: Qualification = { id: id(), firefighterId, vehicleId, vehicleCode: vehicle.code, validFrom, validTo };
    this.#qualifications.push(qualification);
    const warnings: SetupWarning[] = !firefighter.licenseExpiresOn ? [{ code: 'LICENSE_MISSING' }] : firefighter.licenseExpiresOn < validFrom || firefighter.licenseExpiresOn < today() ? [{ code: 'LICENSE_EXPIRED' }] : [];
    const { firefighterId: _, ...dto } = qualification;
    return ok({ ...dto, warnings });
  }

  endQualification(qualificationId: string): Observable<void> {
    const qualification = this.#qualifications.find((q) => q.id === qualificationId);
    if (!qualification) return apiError(404, 'NOT_FOUND', 'Qualification not found');
    qualification.validTo = today(); // se termina hoy; la historia queda
    return ok(undefined);
  }

  importFirefighters(dryRun: boolean, rows: FirefighterImportRow[]): Observable<ImportReport> {
    const errors: ImportRowError[] = [];
    const seen = new Map<string, number>();
    const valid: { row: FirefighterImportRow; companyId: string; existing?: Firefighter }[] = [];
    for (const row of rows) {
      const before = errors.length;
      const rut = row.rut?.trim();
      const company = this.#liveCompanies().find((c) => String(c.number) === row.company?.trim().replace(/[ªº°]/g, ''));
      if (!rut) errors.push({ row: row.row, field: 'rut', code: 'REQUIRED', message: 'Falta el RUT' });
      else if (!/^\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]$/.test(rut)) errors.push({ row: row.row, field: 'rut', code: 'INVALID_FORMAT', message: `RUT con formato inválido: ${rut}` });
      else if (seen.has(rut)) errors.push({ row: row.row, field: 'rut', code: 'DUPLICATE_IN_FILE', message: `Repetido en la fila ${seen.get(rut)}` });
      if (!row.name?.trim()) errors.push({ row: row.row, field: 'name', code: 'REQUIRED', message: 'Falta el nombre' });
      if (!row.fatherLastName?.trim()) errors.push({ row: row.row, field: 'fatherLastName', code: 'REQUIRED', message: 'Falta el apellido paterno' });
      if (!row.company?.trim()) errors.push({ row: row.row, field: 'company', code: 'REQUIRED', message: 'Falta la compañía' });
      else if (!company) errors.push({ row: row.row, field: 'company', code: 'NOT_FOUND', message: `No existe la compañía ${row.company}` });
      if (row.membershipType && !/^(activo|honorario|active|honorary)$/i.test(row.membershipType.trim()))
        errors.push({ row: row.row, field: 'membershipType', code: 'INVALID_VALUE', message: `Calidad desconocida: ${row.membershipType}` });
      if (rut) seen.set(rut, row.row);
      if (errors.length === before && company) valid.push({ row, companyId: company.id, existing: this.#firefighters.find((f) => f.rut === rut) });
    }
    const created = valid.filter((v) => !v.existing).length;
    const updated = valid.length - created;
    if (errors.length) return dryRun ? ok({ dryRun, created, updated, errors }) : apiError(422, 'IMPORT_HAS_ERRORS', 'Import has errors', { created: 0, updated: 0, errors });
    if (!dryRun)
      for (const { row, companyId, existing } of valid) {
        const data = {
          name: row.name.trim(),
          fatherLastName: row.fatherLastName.trim(),
          motherLastName: row.motherLastName?.trim() || null,
          phone: row.phone?.trim() || null,
          companyId,
          membershipType: /^(honorario|honorary)$/i.test(row.membershipType?.trim() ?? '') ? ('HONORARY' as const) : ('ACTIVE' as const),
          licenseClass: row.licenseClass?.trim() || null,
          licenseExpiresOn: row.licenseExpiresOn?.trim() || null,
        };
        if (existing) Object.assign(existing, data);
        else this.#firefighters.push({ id: id(), userCode: null, active: true, rut: row.rut.trim(), ...data });
      }
    return ok({ dryRun, created, updated, errors: [] });
  }

  // ---------- Paso 6 · Claves ----------

  incidentTypes(): Observable<IncidentTypeDto[]> {
    const live = this.#incidentTypes.filter((t) => !t.deleted);
    const build = (parentId: string | null): IncidentTypeDto[] =>
      live
        .filter((t) => t.parentId === parentId)
        .sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true }))
        .map(({ parentId: _, deleted: __, ...t }) => ({ ...t, children: build(t.id) }));
    return ok(build(null));
  }

  updateIncidentType(typeId: string, input: IncidentTypeInput): Observable<void> {
    const type = this.#incidentTypes.find((t) => t.id === typeId && !t.deleted);
    if (!type) return apiError(404, 'NOT_FOUND', 'Incident type not found');
    if (input.code && this.#incidentTypes.some((t) => !t.deleted && t.id !== typeId && t.code === input.code!.trim())) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'code' });
    Object.assign(type, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)));
    return ok(undefined);
  }

  radioCodes(): Observable<RadioCodeDto[]> {
    return ok([...this.#radioCodes].sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })));
  }

  updateRadioCode(codeId: string, input: { code?: string; name?: string }): Observable<RadioCodeDto> {
    const radioCode = this.#radioCodes.find((c) => c.id === codeId);
    if (!radioCode) return apiError(404, 'NOT_FOUND', 'Radio code not found');
    if (input.code && this.#radioCodes.some((c) => c.id !== codeId && c.code === input.code!.trim())) return apiError(409, 'DUPLICATE_VALUE', 'Duplicate value', { field: 'code' });
    Object.assign(radioCode, { ...(input.code ? { code: input.code.trim() } : {}), ...(input.name ? { name: input.name.trim() } : {}) });
    return ok({ ...radioCode });
  }

  // ---------- Internos ----------

  #liveCompanies = () => this.#companies.filter((c) => !c.deleted);
  #liveStations = () => this.#stations.filter((s) => !s.deleted);
  #liveVehicles = () => this.#vehicles.filter((v) => !v.deleted);
  #activeQualifications = (firefighterId?: string) =>
    this.#qualifications.filter((q) => (!firefighterId || q.firefighterId === firefighterId) && q.validFrom <= today() && (!q.validTo || q.validTo > today()));

  #companyDto(company: Company): CompanyDto {
    const { deleted: _, ...rest } = company;
    return { ...rest, stationIds: this.#liveStations().filter((s) => s.companyIds.includes(company.id)).map((s) => s.id) };
  }

  #vehicleDto(vehicle: Vehicle): VehicleDto {
    const { deleted: _, ...rest } = vehicle;
    const activeIds = new Set(this.#firefighters.filter((f) => f.active).map((f) => f.id));
    const qualifiedDriversCount = this.#activeQualifications().filter((q) => q.vehicleId === vehicle.id && activeIds.has(q.firefighterId)).length;
    return { ...rest, qualifiedDriversCount };
  }

  #vehicleWarnings(vehicle: Pick<Vehicle, 'companyId' | 'stationId'>): SetupWarning[] {
    const station = this.#liveStations().find((s) => s.id === vehicle.stationId);
    return vehicle.companyId && station && !station.companyIds.includes(vehicle.companyId) ? [{ code: 'STATION_WITHOUT_COMPANY' }] : [];
  }

  #checkVehicle(input: Pick<VehicleInput, 'companyId' | 'stationId'>): Observable<never> | null {
    if (input.companyId && !this.#liveCompanies().some((c) => c.id === input.companyId)) return apiError(404, 'NOT_FOUND', 'Company not found');
    if (!this.#liveStations().some((s) => s.id === input.stationId)) return apiError(404, 'NOT_FOUND', 'Station not found');
    return null;
  }

  #firefighterDto(firefighter: Firefighter, canSeeSensitive: boolean): FirefighterDto {
    const qualifications = this.#activeQualifications(firefighter.id).map(({ firefighterId: _, ...q }) => q);
    if (canSeeSensitive) return { ...firefighter, sensitiveHidden: false, qualifications };
    return { ...firefighter, rut: null, phone: null, licenseClass: null, licenseExpiresOn: null, sensitiveHidden: true, qualifications };
  }

  /** Datos de ejemplo: los mismos del mockup escritorio-03 (7 carros, cuartel general compartido por la 1ª y la 2ª). */
  #seed() {
    const companies = [
      [1, 'Bomba Salvadora', null],
      [2, 'Bomba Chile', null],
      [3, 'Bomba Bulnes', 'Rescate'],
      [4, 'Bomba Prat', null],
    ] as const;
    for (const [number, name, specialty] of companies) this.#companies.push({ id: id(), number, name, specialty });
    const [c1, c2, c3, c4] = this.#companies;
    this.#stations.push(
      { id: id(), name: 'Cuartel general', address: 'Av. Matta 1450', communeId: null, location: null, companyIds: [c1.id, c2.id] },
      { id: id(), name: 'Cuartel 3ª', address: 'Los Carrera 820', communeId: null, location: null, companyIds: [c3.id] },
      { id: id(), name: 'Cuartel 4ª', address: 'Colón 1935', communeId: null, location: null, companyIds: [c4.id] },
    );
    const [general, s3, s4] = this.#stations;
    const vehicles: [string, VehicleType, Company | null, Station, number][] = [
      ['J-1', 'COMMAND', null, general, 4],
      ['B-2', 'PUMP', c2, general, 6],
      ['Q-2', 'LADDER', c2, general, 3],
      ['B-6', 'PUMP', c1, general, 5],
      ['B-3', 'PUMP', c3, s3, 2],
      ['Q-3', 'LADDER', c3, s3, 2],
      ['B-4', 'PUMP', c4, s4, 1],
    ];
    const names = [
      ['Ana', 'Rojas'], ['Luis', 'Mora'], ['Pedro', 'Soto'], ['Carla', 'Vidal'], ['Jorge', 'Muñoz'], ['Paula', 'Fuentes'],
      ['Diego', 'Araya'], ['Camila', 'Pino'], ['Matías', 'Reyes'], ['Javiera', 'Lagos'], ['Tomás', 'Bravo'], ['Sofía', 'Navarro'],
      ['Felipe', 'Cáceres'], ['Valentina', 'Orellana'], ['Ignacio', 'Tapia'], ['Fernanda', 'Gallardo'], ['Nicolás', 'Saavedra'],
      ['Antonia', 'Riquelme'], ['Benjamín', 'Sepúlveda'], ['Isidora', 'Valenzuela'], ['Joaquín', 'Espinoza'], ['Martina', 'Castro'],
    ];
    const companyFor = [c2, c2, c2, c2, c2, c2, c1, c1, c1, c1, c1, c2, c3, c3, c3, c4, c4, c1, c2, c3, c4, c1];
    names.forEach(([name, last], i) =>
      this.#firefighters.push({
        id: id(),
        userCode: i < 6 ? id() : null,
        name,
        fatherLastName: last,
        motherLastName: null,
        companyId: companyFor[i].id,
        membershipType: i % 9 === 8 ? 'HONORARY' : 'ACTIVE',
        active: true,
        rut: `${10 + i}.${String(100 + i * 7).padStart(3, '0')}.${String(300 + i * 13).padStart(3, '0')}-${i % 10}`,
        phone: `+56 9 ${String(51234000 + i * 37).replace(/(\d{4})(\d{4})/, '$1 $2')}`,
        licenseClass: i % 3 === 0 ? 'F' : i % 3 === 1 ? 'B' : null,
        licenseExpiresOn: i % 3 === 2 ? null : i === 4 ? '2026-08-01' : '2028-03-01',
      }),
    );
    // Habilitaciones para que cada carro tenga los maquinistas del mockup.
    let driver = 0;
    for (const [code, type, company, station, drivers] of vehicles) {
      const vehicle: Vehicle = { id: id(), code, type, companyId: company?.id ?? null, stationId: station.id, capabilities: type === 'LADDER' ? ['altura'] : [], status: 'AVAILABLE', outOfServiceReason: null };
      this.#vehicles.push(vehicle);
      for (let k = 0; k < drivers; k++) {
        const firefighter = this.#firefighters[driver++ % this.#firefighters.length];
        this.#qualifications.push({ id: id(), firefighterId: firefighter.id, vehicleId: vehicle.id, vehicleCode: code, validFrom: '2026-01-01', validTo: null });
      }
    }
    // Parte de la plantilla RM (ejemplo; la plantilla real la carga el backend al crear el cuerpo).
    const roots: [string, string, IncidentTypeDto['priority'], [string, string][]][] = [
      ['10-0', 'Llamado estructural', 'LIFE_THREAT', [['10-0-1', 'Incendio en casa habitación'], ['10-0-2', 'Incendio en edificio en altura'], ['10-0-3', 'Incendio industrial']]],
      ['10-1', 'Incendio de vehículo', 'HIGH', [['10-1-1', 'Vehículo menor'], ['10-1-2', 'Vehículo pesado']]],
      ['10-2', 'Incendio de pastizal o forestal', 'MEDIUM', []],
      ['10-3', 'Rescate de persona', 'LIFE_THREAT', [['10-3-1', 'Persona atrapada'], ['10-3-2', 'Persona en altura']]],
      ['10-4', 'Rescate vehicular', 'LIFE_THREAT', []],
      ['10-5', 'Materiales peligrosos', 'HIGH', []],
      ['10-6', 'Emanación de gases', 'HIGH', []],
      ['10-7', 'Llamado eléctrico', 'MEDIUM', []],
      ['10-9', 'Otros servicios', 'LOW', []],
    ];
    for (const [code, name, priority, children] of roots) {
      const parent: IncidentType = { id: id(), code, name, standardCode: code, priority, minimumResources: [{ vehicleType: 'PUMP', count: priority === 'LIFE_THREAT' ? 2 : 1 }], autoNotifications: priority === 'LIFE_THREAT' ? ['1-1'] : [], callerInstructions: [], parentId: null };
      this.#incidentTypes.push(parent);
      for (const [childCode, childName] of children)
        this.#incidentTypes.push({ ...parent, id: id(), code: childCode, name: childName, standardCode: childCode, parentId: parent.id });
    }
    const radio: [string, string, string][] = [
      ['6-0', 'Saliendo al llamado', 'MARK_EN_ROUTE'],
      ['6-3', 'En el lugar', 'MARK_ON_SCENE'],
      ['6-7', 'Emergencia controlada', 'MARK_CONTROLLED'],
      ['6-9', 'Retirándose del lugar', 'MARK_LEAVING_SCENE'],
      ['6-10', 'En el cuartel', 'MARK_IN_STATION'],
      ['6-11', 'Panne del carro', 'MARK_OUT_OF_SERVICE'],
      ['6-12', 'Colisión del carro', 'MARK_OUT_OF_SERVICE'],
      ['6-16', 'Falsa alarma', 'MARK_FALSE_ALARM'],
    ];
    for (const [code, name, action] of radio) this.#radioCodes.push({ id: id(), code, name, action });
  }
}
