// TODO: URL del backend de desarrollo de Gerab.
const baseUrl = 'https://api-dev.gerab.cl';

export const environment = {
  production: true,
  baseUrl,
  // Bases de las APIs (en producción cambian por ambiente).
  authApiUrl: `${baseUrl}/auth/api`,
  operationsApiUrl: `${baseUrl}/operations/api`,
  apiUrl: `${baseUrl}/api`,
  // Origen de la landing (gerab.cl).
  publicSiteUrl: 'https://develop--gerab.netlify.app',
  // Mapa base (Protomaps, .pmtiles). null: aún no está publicado en este ambiente (CloudFront, T-031).
  mapTilesUrl: null as string | null,
  // Centro del mapa sin cuarteles con punto (Malalhue, cuerpo piloto).
  mapDefaultCenter: { lat: -39.537, lng: -72.505 },
};
