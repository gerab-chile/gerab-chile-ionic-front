// TODO: URL del backend de producción de Gerab.
const baseUrl = 'https://api.gerab.cl';

export const environment = {
  production: true,
  baseUrl,
  // Bases de las APIs (en producción cambian por ambiente).
  authApiUrl: `${baseUrl}/auth/api`,
  operationsApiUrl: `${baseUrl}/operations/api`,
  apiUrl: `${baseUrl}/api`,
  // Origen de la landing (gerab.cl).
  publicSiteUrl: 'https://gerab.cl',
};
