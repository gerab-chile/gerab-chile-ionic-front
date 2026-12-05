import type { AppEnvironmentName } from 'src/environments/environment-name';

/** theme-color de develop y local: el azul develop del Anexo A (token --color-env-develop). */
const DEVELOP_THEME_COLOR = '#1F5FA6';

/**
 * Identidad por ambiente en el navegador (Anexo A del manual de marca · A4 y A7), antes de que arranque Angular:
 * favicon y ícono de inicio develop, theme-color azul, prefijo «[DEV]» (o «[LOCAL]») en el título, que se mantiene
 * aunque una página cambie el título, y la clase has-env-band que deja espacio a la banda de ambiente.
 * En producción no hace nada: la identidad es la del manual v1.0, sin cambios.
 */
export function applyEnvironmentIdentity(name: AppEnvironmentName): void {
  if (name === 'production') return;
  const html = document.documentElement;
  html.classList.add('has-env-band');
  html.dataset['env'] = name;

  setHref('link[rel="icon"][type="image/x-icon"]', 'assets/brand/favicon-develop.ico');
  // El SVG manda en los navegadores que lo soportan; la versión simple es la de 64 px o menos.
  setHref('link[rel="icon"][type="image/svg+xml"]', 'assets/brand/gerab-icono-develop-simple.svg');
  setHref('link[rel="apple-touch-icon"]', 'assets/brand/apple-touch-icon-develop.png');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', DEVELOP_THEME_COLOR);

  const prefix = name === 'local' ? '[LOCAL] ' : '[DEV] ';
  const keepPrefix = () => {
    if (!document.title.startsWith(prefix)) document.title = prefix + document.title;
  };
  keepPrefix();
  const title = document.querySelector('title');
  if (title) new MutationObserver(keepPrefix).observe(title, { childList: true, characterData: true, subtree: true });
}

function setHref(selector: string, href: string) {
  document.querySelector(selector)?.setAttribute('href', href);
}
