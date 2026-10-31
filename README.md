# gerab-chile-front

Workspace Angular + Tailwind CSS con dos aplicaciones:

| Proyecto  | Dominio         | Carpeta            | Prefijo | Render                |
| --------- | --------------- | ------------------ | ------- | --------------------- |
| `main`    | `app.gerab.cl` + Android/iOS | `src/` (+ `android/`, `ios/`) | `app-` | SPA con Ionic + Capacitor |
| `landing` | `gerab.cl`      | `projects/landing` | `lnd-`  | SSG (prerender, SEO)  |

## Comandos

| Comando                   | Qué hace                                       |
| ------------------------- | ---------------------------------------------- |
| `npm start`               | App en dev (http://localhost:4200)             |
| `npm run start:landing`   | Landing en dev (http://localhost:4300)         |
| `npm run build:app`       | Build de producción de la app                  |
| `npm run build:landing`   | Build de producción de la landing (prerender)  |
| `npm run lint`            | ESLint                                         |
| `npm run prettier`        | Formatea `src` y `projects/landing/src`        |
| `npm run test:e2e`        | Playwright (UI)                                |
| `npm run build:mobile`    | Build de la app + `cap sync` (copia a android/ios) |
| `npm run cap:android`     | Build + abre Android Studio                    |
| `npm run cap:ios`         | Build + abre Xcode                             |
| `npm run run:android`     | Build + instala en emulador/dispositivo Android |
| `npm run run:ios`         | Build + instala en simulador/dispositivo iOS   |

## Estructura

```
src/
├── ui/                    # Librería de UI con Atomic Design (compartida por app y landing)
│   ├── atoms/             # Piezas mínimas: icon, badge, divider, skeleton, toggle, gerab-logo…
│   ├── molecules/         # Combinan átomos: button, alert, toast, pagination-table, empty-state…
│   ├── organisms/         # Bloques complejos formados por moléculas
│   ├── templates/         # Estructuras de página/contenedor: modal, modal-card, table, single-card…
│   └── utils/             # Directivas y pipes de UI: slot, click-outside, rut-format…
├── app/
│   ├── core/              # Singleton de la app: guards, interceptor, services, models, constants, utils
│   ├── shared/            # Reutilizables sin estado: validators, utils, pipes, directives, components
│   └── modules/           # Un módulo por funcionalidad (lazy)
│       └── <modulo>/
│           ├── <modulo>.routes.ts
│           ├── <modulo>.component.ts      # shell con <router-outlet>
│           └── pages/<pagina>/
│               ├── data-access/           # servicios HTTP, stores y dtos/
│               ├── features/              # componentes "smart" (con lógica / servicios)
│               └── ui/                    # componentes "dumb" (solo inputs/outputs)
├── environments/          # environment(.local|.develop|.prod).ts + enums/api-path.enum.ts
└── assets/

projects/landing/
├── src/app/
│   ├── pages/             # Páginas (home)
│   ├── sections/          # Secciones de la página (organisms de la landing)
│   └── ui/                # Piezas propias de la landing (icon, theme, links)
├── _redirects.*           # Redirects de Netlify por ambiente
└── netlify.toml
```

La landing puede importar la librería compartida con `import { … } from 'src/ui'`
(su `styles.css` ya escanea `src/ui` con `@source`).

## App móvil (Ionic + Capacitor)

- **Ionic 9** (`@ionic/angular`, standalone): `provideIonicAngular()` en `src/main.ts`, `<ion-app>` + `<ion-router-outlet>` en `AppComponent`.
  Sus variables (`--ion-color-primary`, etc.) están enlazadas a los tokens de Gerab en `src/styles.css`.
- **Capacitor 8**: `capacitor.config.ts` (`appId: cl.gerab.app`, `webDir: dist/main/browser`).
  - `android/`: proyecto Gradle (requiere Android Studio + SDK).
  - `ios/`: proyecto Xcode con Swift Package Manager (requiere Xcode, no CocoaPods).
- **`core/services/native`**: inicialización nativa (splash, barra de estado, botón atrás de Android).
  En la web no hace nada; agrega las clases `native` y `android`/`ios` al `<html>`.
- **Atomic design**: los componentes de Ionic (`ion-button`, `ion-input`…) se envuelven en `src/ui`
  (atoms/molecules) en vez de usarse directo en los módulos, para mantener un solo lugar de estilo.
- Áreas seguras (notch / barra de gestos): `env(safe-area-inset-*)`.
- **CORS**: en el dispositivo la app corre en `https://localhost` (Android) y `capacitor://localhost` (iOS);
  el backend debe aceptar esos orígenes.

Flujo: cambiar código → `npm run build:mobile` → ejecutar desde Android Studio / Xcode.

## Despliegue (Netlify)

- **app.gerab.cl** → `netlify.toml` de la raíz (publica `dist/main/browser`).
- **gerab.cl** → `projects/landing/netlify.toml` (publica `dist/landing/browser`).

## Pendientes

- URLs reales del backend en `src/environments/*` y `projects/landing/_redirects.*` (marcadas con `TODO`).
- Contrato de auth (`src/app/modules/auth/pages/data-access/auth.service.ts`).
- Diseño: tokens en `src/styles.css` y `projects/landing/src/styles.css`, logo en `src/ui/atoms/gerab-logo`.
