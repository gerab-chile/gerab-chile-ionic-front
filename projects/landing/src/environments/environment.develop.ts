// Develop: branch deploy de la rama develop en el proyecto gerab-landing de Netlify; enlaza a la app de develop
// (branch deploy del proyecto gerab-app). Sin dominio propio mientras el DNS de gerab.cl esté en cPanel.
export const environment = {
  appUrl: 'https://develop--gerab-app.netlify.app',
  siteUrl: 'https://develop--gerab-landing.netlify.app',
  // Mismo origen: Netlify lo redirige a la API de develop (_redirects.develop), así no aplica CORS.
  apiUrl: '/api',
};
