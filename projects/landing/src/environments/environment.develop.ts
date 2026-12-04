// Develop: la landing en dev.gerab.cl enlaza a la app de develop (app-dev.gerab.cl).
export const environment = {
  appUrl: 'https://app-dev.gerab.cl',
  siteUrl: 'https://dev.gerab.cl',
  // Mismo origen: Netlify lo redirige a la API de develop (_redirects.develop), así no aplica CORS.
  apiUrl: '/api',
};
