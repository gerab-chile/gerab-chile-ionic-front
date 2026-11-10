// Genera el ícono de la app y la pantalla de arranque (Android e iOS) desde los SVG originales de la marca
// (docs/diseno/marca/logos/svg), sin redibujar nada: Chrome (Playwright) los rasteriza a cada tamaño.
// - Ícono: gerab-icono-rojo.svg (marca.md: ícono de app). Android: adaptativo (fondo rojo + «G» y franja de borde a
//   borde) y PNG para Android 7; iOS: el cuadrado completo, opaco (el sistema redondea las esquinas).
// - Arranque: fondo rojo con gerab-vertical-blanco.svg (marca.md: bienvenida sobre rojo), con su área de resguardo.
// Uso: node scripts/app-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const LOGOS = 'docs/diseno/marca/logos/svg';
const RES = 'android/app/src/main/res';
const IOS = 'ios/App/App/Assets.xcassets';
const RED = '#B3161B';

const icon = readFileSync(`${LOGOS}/gerab-icono-rojo.svg`, 'utf8');
const vertical = readFileSync(`${LOGOS}/gerab-vertical-blanco.svg`, 'utf8');
const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

// La «G» (el único path del ícono) y la franja, en las coordenadas del ícono (100 × 100).
const G = icon.match(/<path[\s\S]*?\/>/)[0];
const STRIPE = icon.match(/<rect y="62"[\s\S]*?<rect y="67"[^>]*\/>/)[0];

/** El ícono sin el recorte redondeado: el sistema pone la forma. */
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner(icon).replace(
  ' clip-path="url(#r)"',
  '',
)}</svg>`;
/** Android 7: el ícono tal cual (redondeado) o en círculo. */
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner(icon)}</svg>`;
const round = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#c)">${inner(
  square,
)}</g></svg>`;
/**
 * Android 8+: capa delantera de 108 × 108. Cada fabricante recorta distinto (Samsung más que los 72 del centro), así
 * que el ícono se escala a 60 (dentro de la zona segura de 66) y la franja sigue de borde a borde; el fondo rojo es la
 * capa de atrás (values/ic_launcher_background.xml).
 */
const foreground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g transform="translate(0 24) scale(1.08 0.6)">${STRIPE}</g><g transform="translate(24 24) scale(0.6)">${G}</g></svg>`;

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const SPLASH = {
  'drawable/splash.png': [480, 320],
  'drawable-land-mdpi/splash.png': [480, 320],
  'drawable-land-hdpi/splash.png': [800, 480],
  'drawable-land-xhdpi/splash.png': [1280, 720],
  'drawable-land-xxhdpi/splash.png': [1600, 960],
  'drawable-land-xxxhdpi/splash.png': [1920, 1280],
  'drawable-port-mdpi/splash.png': [320, 480],
  'drawable-port-hdpi/splash.png': [480, 800],
  'drawable-port-xhdpi/splash.png': [720, 1280],
  'drawable-port-xxhdpi/splash.png': [960, 1600],
  'drawable-port-xxxhdpi/splash.png': [1280, 1920],
};

// El Chrome instalado (sin descargar el de Playwright).
const browser = await chromium.launch({ channel: 'chrome' });

async function render(svg, width, height, path, { background = 'transparent', logoHeight } = {}) {
  // Una página por imagen: al cambiar el tamaño de la misma página, la captura puede salir con restos de la anterior.
  const page = await browser.newPage({ viewport: { width, height } });
  const body = logoHeight
    ? `<div style="display:flex;width:100vw;height:100vh;align-items:center;justify-content:center;background:${background}">
         <div style="height:${logoHeight}px">${svg.replace(
        '<svg ',
        '<svg style="height:100%;width:auto;display:block" ',
      )}</div></div>`
    : `<div style="width:100vw;height:100vh;background:${background}">${svg.replace(
        '<svg ',
        '<svg style="width:100%;height:100%;display:block" ',
      )}</div>`;
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${body}</body></html>`);
  await page.screenshot({ path, omitBackground: background === 'transparent' });
  await page.close();
}

for (const [density, scale] of Object.entries(DENSITIES)) {
  await render(rounded, 48 * scale, 48 * scale, `${RES}/mipmap-${density}/ic_launcher.png`);
  await render(round, 48 * scale, 48 * scale, `${RES}/mipmap-${density}/ic_launcher_round.png`);
  await render(foreground, 108 * scale, 108 * scale, `${RES}/mipmap-${density}/ic_launcher_foreground.png`);
}

// Arranque de Android 12+: el ícono del sistema (288 dp, se ve el círculo de 192 del centro) es el mismo logo
// vertical, sin fondo, para que empalme con el arranque de la app.
for (const [density, scale] of Object.entries(DENSITIES)) {
  await render(vertical, 288 * scale, 288 * scale, `${RES}/drawable-${density}/splash_icon.png`, {
    logoHeight: Math.round(150 * scale),
  });
}

// Arranque: el logo vertical a un 30 % del lado corto (más que el mínimo de 80 px y con su área de resguardo).
for (const [path, [width, height]] of Object.entries(SPLASH)) {
  await render(vertical, width, height, `${RES}/${path}`, {
    background: RED,
    logoHeight: Math.round(Math.min(width, height) * 0.3),
  });
}
// iOS: el ícono debe ser opaco; el arranque, 2732 × 2732 (1x, 2x y 3x usan la misma imagen).
await render(square, 1024, 1024, `${IOS}/AppIcon.appiconset/AppIcon-512@2x.png`, { background: RED });
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  await render(vertical, 2732, 2732, `${IOS}/Splash.imageset/${name}`, { background: RED, logoHeight: 820 });
}

await browser.close();
console.log('Íconos y arranque generados.');
