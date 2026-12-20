import type { AppEnvironmentName } from './environment-name';

// Backend de producción.
const baseUrl = 'https://neo4027l61.execute-api.us-east-1.amazonaws.com';

export const environment = {
  // Ambiente (docs/diseno/marca.md · Anexo A): de él salen la banda, el favicon, el título y el color de la barra.
  name: 'production' as AppEnvironmentName,
  production: true,
  baseUrl,
  // Bases de las APIs (en producción cambian por ambiente).
  authApiUrl: `${baseUrl}/auth/api`,
  operationsApiUrl: `${baseUrl}/operations/api`,
  apiUrl: `${baseUrl}/api`,
  // Origen de la landing (gerab.cl).
  publicSiteUrl: 'https://gerab.cl',
  // Mapa base (Protomaps, .pmtiles). null: aún no está publicado en este ambiente (CloudFront, T-031).
  mapTilesUrl: null as string | null,
  // Centro del mapa sin cuarteles con punto (Malalhue, cuerpo piloto).
  mapDefaultCenter: { lat: -39.537, lng: -72.505 },
  // Enlaces de las tiendas para /instalar (T-157). null: la app aún no está publicada; la página ofrece la versión web.
  appStoreUrls: { android: null as string | null, ios: null as string | null },
};
