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
| `npm run api:pull`        | Baja los OpenAPI del backend local a `openapi/` |
| `npm run api:generate`    | Genera el cliente en `src/app/core/api/`        |
| `npm run start:android`      | Build + instala y abre la app en el emulador/dispositivo Android |
| `npm run start:ios`          | Build + instala y abre la app en el simulador/dispositivo iOS    |
| `npm run start:android:live` | Live reload en Android: sin rebuild, se recarga al guardar       |
| `npm run start:ios:live`     | Live reload en el simulador de iOS                               |
| `npm run open:android`       | Build + abre el proyecto en Android Studio                       |
| `npm run open:ios`           | Build + abre el proyecto en Xcode                                |
| `npm run build:mobile`       | Build + `cap sync` (copia la web a android/ios)                  |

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
│   └── ui/                # Piezas propias de la landing (theme, links)
├── _redirects.*           # Redirects de Netlify por ambiente
└── netlify.toml
```

La landing puede importar la librería compartida con `import { … } from 'src/ui'`
(su `styles.css` ya escanea `src/ui` con `@source`).

## App móvil (Ionic + Capacitor)

- **Ionic 9** (`@ionic/angular`, standalone): `provideIonicAngular()` en `src/main.ts`, `<ion-app>` + `<ion-router-outlet>` en `AppComponent`.
  Sus variables (`--ion-color-primary`, etc.) están enlazadas a los tokens de GERAB en `src/styles.css`.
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

Flujo diario: `npm run start:android:live` (o `:ios:live`) y editar; los cambios se ven al guardar.
Para probar la app tal como se publica: `npm run start:android` / `start:ios` (con build).
Si hay varios emuladores/dispositivos, Capacitor pregunta en cuál abrirla.
El live reload usa `localhost` (emulador y simulador); en un teléfono físico hay que pasar la IP de la Mac con `--host`.

## Despliegue (Netlify)

- **app.gerab.cl** → `netlify.toml` de la raíz (publica `dist/main/browser`).
- **gerab.cl** → `projects/landing/netlify.toml` (publica `dist/landing/browser`).

## Backend (gerab-chile-backend)

Nombres de código en inglés según el glosario del track (T-013); rutas de la API según el contrato `03-auth-api-naming`.
La app usa la API de auth de `gerab-chile-backend` en `environment.authApiUrl` (local: `http://localhost:3000/auth/api`).
El backend debe tener `URL_CORS=http://localhost:4200` para el front local.

Cliente HTTP generado (contrato `05-openapi-client`): los servicios llaman a `AuthApi` y `OperationsApi` (`src/app/core/api/`), generados con `ng-openapi-gen` desde `openapi/auth.json` y `openapi/operations.json`. No se editan a mano: si el backend cambia, con el backend levantado se corre `npm run api:pull && npm run api:generate`, y el compilador muestra lo que hay que ajustar. Los OpenAPI y el código generado están versionados.

| Área | Pantallas | Endpoints |
| --- | --- | --- |
| Ingreso | `/auth/sign-in`, `register`, `verify-email`, `forgot-password`, `temporary-password` | `/login/*` (incluye `forgot-password`, `validate-temporary-password`, `reset-password` y `refresh-token`) |
| Configura el cuerpo | `/tenant-setup` (paso 1, alta; una cuenta sin cuerpo pasa aquí antes de entrar a la app, `tenantGuard`), `/tenant-setup/roles` (paso 5), `/tenant-setup/invite` (paso 7); pasos sin backend: `companies`, `vehicles`, `firefighters`, `codes`. El dueño vuelve desde el menú de la cuenta | `POST /tenants` (contrato `01-create-tenant`; la respuesta trae una sesión nueva), `/roles-and-permissions/roles`, `POST /users` |
| Sesión y permisos | menú, rutas y botones según `GET /users/whoami` | `core/permissions` (`AccessService`, `permissionGuard`) |
| Perfil | `/profile` | `GET /users/:code/profile`, `PATCH /users/:code`, `PATCH /profile/password`, `PUT /profile/image` |
| Administración | `/admin/users`, `roles`, `permissions`, `modules` | `/users` (crear, cargos con `PUT`, `POST /users/:code/password-reset`), `/roles-and-permissions/*` (permisos de un cargo con `PUT`, módulos con `PATCH`/`DELETE`) |

Límites del backend actual (no se pueden resolver desde el front):

- `POST /login/refresh-token` entrega un token que el guard rechaza (no lo guarda en Redis): al vencer la sesión (2 h) hay que volver a ingresar.
- Subir foto de perfil requiere `files/upload-url`, que no existe en este backend: solo se puede quitar la foto.
- Contactos y direcciones: no hay listado ni relación con el usuario, y `POST /contacts` rechaza `phone`/`email`.
- `POST /login/google-authenticate` no está montado en `AppModule`.
- El SUPERADMIN sembrado (`gerabchile@gmail.com`) no puede ingresar tal cual: usar «¿Olvidaste tu contraseña?».
- «Configura el cuerpo» (contratos `02-tenant-setup` y `04-import-templates`, T-101): los pasos 2 (compañías y cuarteles), 3 (carros), 4 (voluntarios) y 6 (claves) y el avance del asistente usan `operations` (`/operations/api`). Importar planillas: por ahora en CSV, con plantilla descargable.

## Pendientes

- URLs reales del backend en `src/environments/*` y `projects/landing/_redirects.*` (marcadas con `TODO`).
- Diseño: pantallas que faltan según `docs/diseno/pantallas.md` (inicio completo, alarma, disponibilidad, panel del oficial, tablets y central); íconos y splash nativos desde `src/assets/brand`.
