# Componentes · atomic design

La interfaz se arma en seis niveles. Cada nivel usa solo piezas del nivel anterior. Todo vive en `src/ui/` (genérico) o en `src/app/modules/<módulo>/pages/<página>/ui/` (piezas de dominio de ese módulo).

| Nivel | Carpeta | Puede | No puede |
| --- | --- | --- | --- |
| Tokens | `src/theme/tokens.css` | Definir colores, tipografía, radios, medidas | Saber dónde se usan |
| Átomos | `src/ui/atoms/` | Usar tokens vía Tailwind, recibir `input()` y emitir `output()` | Conocer servicios, datos de negocio u otros átomos |
| Moléculas | `src/ui/molecules/` | Combinar átomos con una sola responsabilidad | Llamar a la API o guardar estado de negocio |
| Organismos | `src/ui/organisms/` (genéricos) · `modules/*/ui/` (dominio) | Armar una sección completa; recibir datos ya listos | Pedir datos por su cuenta |
| Plantillas | `src/ui/templates/` | Definir la distribución de una pantalla con espacios (`ng-content` con `select`) | Tener contenido o datos reales |
| Páginas | `src/app/modules/*/pages/` | Conectar servicios, estado y rutas; llenar una plantilla | Crear estilos propios o colores sueltos |

## Convenciones

- Prefijo `app-`; componentes standalone; `input()` / `output()` con signals; `ChangeDetectionStrategy.OnPush`.
- Botones y campos se aplican como atributo sobre el elemento nativo para no perder accesibilidad: `<button app-button variant="alarm">`.
- Las variantes se resuelven con un mapa de clases dentro del componente (como `cx()` en `src/app/shared/utils`). La página solo elige la variante.
- Cada pieza cubre sus estados: normal, foco visible, presionado, deshabilitado, cargando y error cuando aplique; los organismos también vacío y sin conexión.
- Accesibilidad dentro de la pieza: área táctil (`min-h-touch`), etiqueta para lectores de pantalla en botones de solo ícono, contraste.
- Tema y plataforma no crean componentes distintos: cambian tokens. Los pocos cambios de forma (selector segmentado de iOS vs botones segmentados de Android) usan las variantes `ios:` / `material:` (`.md` de Ionic: Android y web; no se llama `md:` para no pisar el breakpoint de Tailwind).

## Átomos

| Componente | Variantes | Estados | Dónde aparece |
| --- | --- | --- | --- |
| `app-button` | `primary` (rojo), `alarm` (amarillo), `tonal`, `outline`, `text`; tamaños `md`, `lg`, `xl` (68 px, solo alarma) | normal, foco, presionado, deshabilitado, cargando | Todas |
| `app-icon-button` | `tonal`, `on-primary`, `ghost`; insignia numérica opcional | igual que botón | Campana, silenciar alarma, cámara |
| `app-icon` | trazo 1,8 px o relleno; 16 a 36 px (Lucide) | — | Todas |
| `app-chip` | `neutral`, `success`, `warning`, `info`, `critical`, `on-primary`, seleccionable; punto opcional | seleccionado, deshabilitado | Carros, hechos clave, avisos, filtros |
| `app-status-dot` | `available`, `en-route`, `on-scene`, `route`, `inactive`; halo «en vivo» | — | Listas de carros, leyendas |
| `app-code` | clave radial o carro en IBM Plex Mono; tamaños `s` a `xl`; tinte opcional | — | 0-9, 10-0, B-2 |
| `app-qr-code` | código QR en SVG (librería `qrcode`), siempre `qr-ink` sobre `qr-paper` también en modo noche; `label` para lectores de pantalla; pieza agregada | — | QR del marcador del cuartel |
| `app-time` | hora, cronómetro, cuenta regresiva | en vivo, detenido | Encabezados, bitácora, código SMS |
| `app-heading` | `alarm-code`, `alarm-title`, `screen-title`, `card-title` | — | Títulos |
| `app-section-label` | etiqueta en mayúsculas | — | «MI DISPONIBILIDAD» |
| `app-environment-band` | `develop`, `local`: carbón sobre diagonales amarillas (`bg-hazard`), texto largo desde `md` y corto en el teléfono | siempre visible, no se cierra | Raíz de la app en develop y local, nunca en producción (Anexo A del manual, `marca.md`). Pieza agregada |
| `app-input` | texto, RUT, número, kilometraje, multilínea | foco, error, deshabilitado, válido | Ingreso, nueva emergencia, cierre de bitácora |
| `app-toggle` | interruptor (verde en iOS, rojo con check en Android) | activado, desactivado, deshabilitado | Permisos, preferencias |
| `app-checkbox` | casilla | marcada, vacía, indeterminada | Material menor, «Dato crítico» |
| `app-radio` | botón de opción sobre `input type="radio"` | marcado, foco (contorno carbón) | Elegir una opción dentro de `app-option-card`. Pieza agregada |
| `app-avatar` | iniciales; `s` a `l`; check de selección | — | Tripulación, perfil |
| `app-progress` | barra, nivel vertical (estanque), puntos de paso | — | Toma de datos, agua, ingreso |
| `app-brand` | `simbolo`, `tablero` (claro/oscuro), `vertical`, `horizontal` (color, negativo, blanco), `icono` (rojo, carbón) | — | Encabezados, ingreso. Usa los archivos originales |
| `app-crest` | insignia del cuerpo (imagen o marcador) | — | Encabezado de la central, documentos |
| `app-dispatch-map` | mapa de despacho animado en `canvas`: calles, cuarteles, emergencias (`alarm`) y carros con su ruta; `avoid` (elemento que rodea sin pasar por debajo) | animado, fijo con «reducir movimiento», pausado si no se ve | Panel rojo del ingreso (alrededor del logo queda un claro). Pieza agregada |
| `app-typewriter` | texto que se escribe letra a letra con cursor; `delay`, `speed` | escribiendo, completo (fijo con «reducir movimiento») | Texto del panel de marca del ingreso. El lector de pantalla recibe el texto completo. Pieza agregada |

## Moléculas

| Componente | Se compone de | Para qué |
| --- | --- | --- |
| `app-field` | etiqueta + `app-input` + ayuda o error | Campo de formulario |
| `app-segmented` | 2 a 4 opciones | Elegir entre pocas opciones (0-9 / 0-8, modo de despacho, combustible) |
| `app-option-card` | `app-code` + título + texto + selección | Decisión con consecuencias (reportar 0-9 o 0-8, modo de despacho). Implementada sobre `label` con `app-radio`; `app-code` aún no |
| `app-milestone-button` | ícono + título + `app-time` | Hito de un toque, pendiente o cumplido |
| `app-list-row` | ícono o punto + título + detalle + acción | Filas de carros, tareas, pendientes |
| `app-log-entry` | `app-time` + texto + autor; variante crítica | Bitácora y libro de novedades |
| `app-check-row` | ícono + título + detalle + estado | Revisión de tablet, recibir turno |
| `app-notice` | ícono + título + texto + acciones; aviso (`circle-alert`), crítico (`triangle-alert`), éxito, info; `icon` cambia el ícono (por ejemplo `truck` en un aviso de un carro) | «Q-2 espera maquinista», llamado duplicado |
| `app-mayday-banner` | sirena + «MAYDAY» + quién y qué pasa + dónde + «Silencio radial» + cronómetro en mono; `compact` en una línea | Franja roja (`bg-primary`, igual en claro y noche) de un bombero en peligro en toda pantalla de la emergencia; al tocarla abre el seguimiento. Pieza agregada (contrato 36) |
| `app-quick-action` | ícono en cuadro + etiqueta | Accesos rápidos del inicio |
| `app-stat` | cifra en mono + etiqueta | Mi compañía, hoja de vida |
| `app-column-chart` | columnas de una serie (`--chart`) + recuadro al pasar el cursor + tabla oculta para el lector | Salidas por mes, emergencias por mes. Crecen desde la base; sin animación con «reducir movimiento». Pieza agregada |
| `app-line-chart` | línea de una serie + meta punteada + puntos (rojos sobre la meta) + guía y recuadro | Tendencia de un tiempo clave. Aparece de izquierda a derecha; sin animación con «reducir movimiento». Pieza agregada |
| `app-otp-input` | 6 casillas | Código SMS, segundo paso |
| `app-step-indicator` | puntos + «N de M» | Puesta en marcha |
| `app-permission-row` | ícono + título + etiqueta + `app-toggle` | Permisos del celular |
| `app-person-row` | `app-avatar` + nombre + detalle + check | Tripulación, quién conduce, firmas |

## Organismos

Genéricos (`src/ui/organisms/`): `app-tab-bar` (con `center` opcional: botón redondo rojo al medio, por ejemplo «Escanear»; agregado), `app-top-bar`, `app-app-header` (central y administración, con `app-crest` + nombre del cuerpo + `app-brand tablero`), `app-account-menu` (avatar arriba a la derecha: nombre, correo y cargo; Mi perfil, Cambiar contraseña, Cerrar sesión; menú accesible con Escape y flechas; pieza agregada), `app-form-sheet` (formulario en hoja: abajo y a lo ancho en el celular, ventana centrada desde md; sobre `<dialog>` nativo, con acciones fijas abajo; pieza agregada), `app-import-review` (resultado de revisar una planilla antes de importarla: lo que se crea o actualiza, o los errores por fila; pieza agregada), `app-action-bar`, `app-bottom-sheet`, `app-pin-pad`, `app-data-table`, `app-map`.

De dominio (en el módulo que los usa): tarjeta de emergencia en curso, detalle de emergencia, panel de alarma, formulario de recepción del llamado, tarjeta y hoja de disponibilidad, capacidad por compañía, lista de unidades, tripulación a bordo, grilla de hitos, bitácora, lista de tareas del oficial, cierre de bitácora del carro, flota y hoja de vida, recibir el turno.

## Plantillas

| Plantilla | Formato y modo | Espacios |
| --- | --- | --- |
| `app-tpl-mobile-tabs` | Celular, claro | contenido con scroll + `app-tab-bar` |
| `app-tpl-mobile-task` | Celular, claro | `app-top-bar` + contenido + `app-action-bar` |
| `app-tpl-fullscreen-alert` | Celular y tablet, fondo rojo | encabezado de alarma + contenido + botonera |
| `app-tpl-mobile-sheet` | Celular | velo + `app-bottom-sheet` |
| `app-tpl-onboarding-step` | Celular, claro | volver + pasos + título + contenido + acción |
| `app-tpl-tablet-unit` | Tablet, noche | encabezado del carro + contenido + barra de acción |
| `app-tpl-command-3col` | Tablet, noche | encabezado de mando + columna + mapa + columna |
| `app-tpl-ops-3col` | Escritorio, noche | `app-app-header` + lista + centro + detalle |
| `app-tpl-setup-wizard` | Escritorio y tablet, claro (se adapta al celular) | encabezado con `tablero-claro` + avance + pasos + contenido + ayuda (escritorio-03, «Configura el cuerpo»). Pieza agregada |
| `app-tpl-print-document` | Papel (carta), tinta sobre blanco en claro y noche | documento impreso del cuerpo: encabezado con insignia y nombre del cuerpo, tipo de documento en rojo y su número en mono, título; con `app-print-field` (datos en recuadros), `app-print-section` (sección numerada), `table[app-print-table]` (tabla en franjas que repite su encabezado en cada hoja) y `app-print-signatures`. `printSheet(…, { footer: true })` agrega «Generado con GERAB · impreso el …» y «Página X de Y» al pie de cada hoja. Actas, citaciones y asistencia. Pieza agregada |
| `app-tpl-admin-master-detail` | Escritorio, claro | `app-app-header` + tabla + detalle |
| `app-tpl-split-auth` | Tablet y escritorio | panel de marca (rojo, logo vertical blanco) + formulario |

## Qué hacer con lo que ya existe en `src/ui`

| Pieza actual | Acción |
| --- | --- |
| `molecules/button` | Pasar a `atoms/button` como atributo sobre `<button>`; cambiar tonos `green/violet/yellow-500` por tokens y las variantes de la tabla |
| `atoms/badge` | Convertir en `app-chip` con las variantes de estado |
| `atoms/icon` (Material Icons por CDN) | Reemplazar por Lucide empaquetado |
| `atoms/gerab-logo` | Reemplazar por `app-brand` con los archivos originales |
| `molecules/bottom-navbar` (usa `glass`) | Reemplazar por `app-tab-bar` sin efecto vidrio |
| `atoms/toggle`, `progress-bar`, `skeleton`, `divider` | Mantener; ajustar a tokens |
| `molecules/alert`, `toast`, `confirm-modal`, `empty-state` | Mantener; ajustar a tokens y voz de la marca |
| `templates/modal`, `modal-card`, `single-card`, `table` | Mantener; revisar radios y quitar transparencias |
