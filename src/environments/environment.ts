import type { AppEnvironmentName } from './environment-name';

// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  // Ambiente (docs/diseno/marca.md · Anexo A): de él salen la banda, el favicon, el título y el color de la barra.
  name: 'local' as AppEnvironmentName,
  production: false,
  baseUrl: 'http://localhost:3000',
  // Bases de las APIs (en producción cambian por ambiente).
  authApiUrl: 'http://localhost:3000/auth/api',
  operationsApiUrl: 'http://localhost:3000/operations/api',
  apiUrl: 'http://localhost:3000/api',
  // Origen de la landing (gerab.cl).
  publicSiteUrl: 'http://localhost:4300',
  // Mapa base (Protomaps, .pmtiles). null: aún no está publicado en este ambiente (CloudFront, T-031).
  mapTilesUrl: 'assets/map-data/lanco.pmtiles' as string | null,
  // Centro del mapa sin cuarteles con punto (Malalhue, cuerpo piloto).
  mapDefaultCenter: { lat: -39.537, lng: -72.505 },
  // Enlaces de las tiendas para /instalar (T-157). null: la app aún no está publicada; la página ofrece la versión web.
  appStoreUrls: { android: null as string | null, ios: null as string | null },
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
