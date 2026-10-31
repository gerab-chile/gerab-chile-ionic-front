import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Todo se genera como HTML estático en el build (SEO). Rutas que dependan de la API → RenderMode.Client.
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
