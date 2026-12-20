import type { AppEnvironmentName } from './environment-name';

// Backend de develop.
const baseUrl = 'https://xe3qt83qi4.execute-api.us-east-1.amazonaws.com';

export const environment = {
  // Ambiente (docs/diseno/marca.md · Anexo A): de él salen la banda, el favicon, el título y el color de la barra.
  name: 'develop' as AppEnvironmentName,
  production: true,
  baseUrl,
  // Bases de las APIs (en producción cambian por ambiente).
  authApiUrl: `${baseUrl}/auth/api`,
  operationsApiUrl: `${baseUrl}/operations/api`,
  apiUrl: `${baseUrl}/api`,
  // Origen de la landing de develop (branch deploy del proyecto gerab-landing en Netlify).
  publicSiteUrl: 'https://develop--gerab-landing.netlify.app',
  // Mapa base (Protomaps, .pmtiles). null: aún no está publicado en este ambiente (CloudFront, T-031).
  mapTilesUrl: null as string | null,
  // Centro del mapa sin cuarteles con punto (Malalhue, cuerpo piloto).
  mapDefaultCenter: { lat: -39.537, lng: -72.505 },
  // Enlaces de las tiendas para /instalar (T-157). null: la app aún no está publicada; la página ofrece la versión web.
  appStoreUrls: { android: null as string | null, ios: null as string | null },
};
