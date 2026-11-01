# Pantallas de referencia

Mockups con la marca GERAB v1.0. Cada carpeta trae una lámina `*-00-resumen.jpg` y las pantallas sueltas a resolución real. El código de cada una está en `mockups-html/` (ver `README.md`).

## Celular · voluntario y oficial (`pantallas/celular/`)

iPhone 393 × 852 y Android 412 × 915, modo claro.

| Archivo | Pantalla | Plantilla |
| --- | --- | --- |
| `*-01-notificacion-bloqueo.jpg` | Alarma con el teléfono bloqueado (alerta crítica en iOS, pantalla completa en Android) | Sistema |
| `*-02-alarma-voy-en-camino.jpg` | Alarma a pantalla completa: voy en camino, directo al lugar, no puedo | `fullscreen-alert` |
| `*-03-inicio.jpg` | Inicio: emergencia en curso, mi disponibilidad, accesos, mi compañía | `mobile-tabs` |
| `*-04-en-camino.jpg` | En camino al cuartel: mapa, hitos, carros | `mobile-task` |
| `*-05-reportar-disponibilidad.jpg` | Hoja para reportar 0-9 / 0-8 | `mobile-sheet` |
| `*-06-panel-oficial.jpg` | Panel del oficial a cargo: hitos, tareas, dictar | `mobile-task` |

## Ingreso y puesta en marcha (`pantallas/ingreso/`)

| Archivo | Pantalla | Plantilla |
| --- | --- | --- |
| `movil-*-01-bienvenida.jpg` | Bienvenida con logo vertical blanco sobre rojo | Propia |
| `movil-*-02-ingreso-con-rut.jpg` | Ingreso con RUT (sin contraseña) | `onboarding-step` |
| `movil-*-03-codigo-sms.jpg` | Código de 6 dígitos | `onboarding-step` |
| `movil-*-04-confirmar-perfil.jpg` | ¿Eres tú? | `onboarding-step` |
| `movil-*-05-permisos.jpg` | Permisos | `onboarding-step` |
| `movil-*-06-prueba-de-alarma.jpg` | Prueba de alarma y primer reporte 0-9 | `onboarding-step` |
| `tablet-01..03` | Vincular tablet, revisión del equipo, quién conduce | `split-auth`, `tablet-unit` |
| `escritorio-01..04` | Ingreso, segundo paso, configurar el cuerpo, recibir el turno | `split-auth`, `admin-master-detail`, `ops-3col` |

## Tablets · carro y puesto de comando (`pantallas/tablet/`)

Tablet Android 1280 × 800, modo noche.

| Archivo | Pantalla | Plantilla |
| --- | --- | --- |
| `tablet-carro-01-alarma.jpg` | Alarma y tripulación a bordo | `fullscreen-alert` |
| `tablet-carro-02-en-ruta.jpg` | Navegación y tarjeta de ataque | `tablet-unit` |
| `tablet-carro-03-en-el-lugar.jpg` | Bomba, agua, eventos y bitácora | `tablet-unit` |
| `tablet-carro-04-regreso-y-cierre.jpg` | Cierre de bitácora y validación | `tablet-unit` |
| `tablet-comando-01-tablero-de-mando.jpg` | Tablero de mando con mapa táctico | `command-3col` |
| `tablet-comando-02-control-de-personal.jpg` | Control de personal (fase 2) | `command-3col` |

## Escritorio · central (`pantallas/escritorio/`)

1440 × 900. Operación en modo noche; administración en modo claro.

| Archivo | Pantalla | Plantilla |
| --- | --- | --- |
| `escritorio-01-central-emergencias-en-curso.jpg` | Central con emergencias en curso | `ops-3col` |
| `escritorio-02-nueva-emergencia.jpg` | Recepción del llamado | `ops-3col` |
| `escritorio-03-central-en-reposo.jpg` | Capacidad de respuesta, pendientes, novedades, sistemas | `ops-3col` |
| `escritorio-04-material-mayor.jpg` | Flota y hoja de vida (claro) | `admin-master-detail` |

## Lienzo de la central (`pantallas/lienzo-central/`)

17 pantallas interactivas del lienzo de diseño original (central, marcador, pantalla de disponibilidad, citaciones, cargos, demo de punta a punta, multi-emergencia, mando, claves radiales, post-emergencia, radar de riesgos), con la paleta y tipografía de la marca aplicadas. Son referencia de contenido y flujo; para estilo exacto mandan las carpetas anteriores.
