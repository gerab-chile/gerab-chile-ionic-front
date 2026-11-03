import { ActiveIncident, MeetingNotice, CompanyNow } from './home.models';

/*
 * DATOS DE EJEMPLO — POR AHORA no hay backend: el inicio se llena con estos datos fijos
 * (los mismos del mockup docs/diseno/pantallas/celular/*-03-inicio.jpg).
 * Cuando exista la API, HomeStore los pide al backend y este archivo se elimina.
 */
export const DEMO_INCIDENT: ActiveIncident = {
  code: '10-0',
  title: 'Incendio estructural',
  address: 'Calle [DIRECCIÓN] 1450',
  distance: 'a 1,8 km',
  // La emergencia «empezó» hace 4 minutos y 12 segundos al abrir la app.
  startedAt: new Date(Date.now() - (4 * 60 + 12) * 1000),
  vehicles: [
    { code: 'B-2', label: 'en ruta', state: 'en-route' },
    { code: 'J-1', label: 'en el lugar', state: 'on-scene' },
  ],
  firefightersEnRoute: 4,
};

export const DEMO_COMPANY: CompanyNow = {
  atStation: 4,
  availableOutside: 3,
  drivers: 2,
  vehicles: [
    { code: 'B-2', type: 'Bomba', detail: 'En ruta · salió 01:25', state: 'en-route' },
    { code: 'Q-2', type: 'Portaescala', detail: 'Disponible · 1 maquinista', state: 'available' },
    { code: 'R-2', type: 'Rescate', detail: 'Fuera de servicio · en taller', state: 'inactive' },
  ],
};

export const DEMO_MEETING_NOTICE: MeetingNotice = {
  weekday: 'JUE',
  day: 23,
  title: 'Reunión ordinaria de compañía',
  detail: '20:00 · Sala de sesiones · citación del director',
};
