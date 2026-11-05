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
};
