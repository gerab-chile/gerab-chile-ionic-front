import {
  MyCompanyResponseDto,
  MyCompanyVehicleResponseDto,
  MyIncidentDetailResponseDto,
  MyIncidentResponseDto,
  MyIncidentVehicleResponseDto,
  MyStationPersonResponseDto,
  MyStationResponseDto,
  PaginationMetaDto,
  PublicLogLineResponseDto,
} from 'src/app/core/api/operations/models';

/** Lo que ve un voluntario común de su compañía (contrato 14 · firefighter-home). */
export type MyCompany = MyCompanyResponseDto;
export type MyCompanyVehicle = MyCompanyVehicleResponseDto;
export type MyStation = MyStationResponseDto;
export type MyStationPerson = MyStationPersonResponseDto;
export type MyIncident = MyIncidentResponseDto;
export type MyIncidentDetail = MyIncidentDetailResponseDto;
export type MyIncidentVehicle = MyIncidentVehicleResponseDto;
export type PublicLogLine = PublicLogLineResponseDto;

export type MyIncidentsPage = Readonly<{ data: MyIncident[]; pagination: PaginationMetaDto | null }>;
