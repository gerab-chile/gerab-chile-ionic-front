import { Routes } from '@angular/router';
import { IncidentComponent } from './pages/incident/incident.component';
import { IncidentsComponent } from './pages/incidents/incidents.component';
import { StationComponent } from './pages/station/station.component';

/** Pestaña «Emergencias» del celular (contrato 14). */
export const INCIDENT_ROUTES: Routes = [
  { path: '', component: IncidentsComponent },
  { path: ':incidentId', component: IncidentComponent },
];

/** Pestaña «Cuartel» del celular (contrato 14). */
export const STATION_ROUTES: Routes = [{ path: '', component: StationComponent }];
