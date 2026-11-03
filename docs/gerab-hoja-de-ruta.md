# GERAB · Hoja de ruta

Copia de solo lectura de la hoja de ruta (https://claude.ai/artifact/HacWPsxJXniFVmz29SEFBe), generada el 2 de noviembre de 2026. La versión que manda es la página: allí se marcan los estados.

**Para las sesiones de Claude Code:** no edites este archivo. Usa los códigos T-### para referirte a las tareas y, al terminar una, dile al usuario qué código quedó hecho; él la marca en la página y esta copia se regenera.

Avance: 15 hechas, 1 en curso, 86 pendientes, de 102 tareas.

## Resumen

| Código | Tarea | Área | Sprint | Estado |
|---|---|---|---|---|
| T-102 | Corregir nombres de la API de auth (contrato 03-auth-api-naming) | Backend | S0 | Pendiente |
| T-013 | Renombrar rutas y modelos al glosario | Front | S0 | En curso |
| T-014 | Cliente HTTP generado desde el OpenAPI de auth y sesión en almacenamiento seguro | Front | S0 | Pendiente |
| T-016 | README de GERAB y actualizar INFRASTRUCTURE.md | Backend | S0 | Pendiente |
| T-017 | App operations: schema, Lambda, ruta, CI y serverless | Backend | S1 | Pendiente |
| T-018 | Aislamiento por cuerpo con RLS y prueba automática de fuga entre cuerpos | Backend | S1 | Pendiente |
| T-019 | Cargos con alcance (cuerpo, compañía, cuartel), vigencia y subrogancia | Backend | S1 | Pendiente |
| T-020 | Permisos y códigos de rol del MVP | Backend | S1 | Pendiente |
| T-021 | Archivos: business a tenant y carpetas públicas o firmadas | Backend | S1 | Pendiente |
| T-022 | CloudFront con URLs firmadas en files.gerab.cl | Infra | S1 | Pendiente |
| T-023 | Pedir a AWS Support que habilite CloudFront en la cuenta | Infra | S1 | Pendiente |

La tabla de resumen muestra lo que está en curso y lo pendiente de la Fase 0. El detalle completo va abajo.

## Fase 0 · Base (Sprints 0 y 1)

14 de 25 hechas.

### Ya construido

#### T-001 · Alcance del MVP, track de desarrollo, glosario y mockups

Producto · Hecho

- **Por qué:** Es la referencia común: qué se construye, en qué orden y con qué nombres.
- **Qué incluye:** Documento de alcance, track de desarrollo, glosario de nombres en inglés y lienzo de mockups.
- **Listo cuando:** Hecho. Se actualiza cada vez que cambia una decisión.

#### T-002 · Estructura del front: Angular 22, Ionic 9, Capacitor 8 (Android e iOS)

Front · Hecho

- **Por qué:** Una sola base de código para web, Android e iOS.
- **Qué incluye:** Angular 22, Ionic 9, Capacitor 8 y Tailwind 4, con los proyectos android/ e ios/ creados y la landing en el mismo workspace.
- **Listo cuando:** Hecho.

#### T-003 · Diseño de marca en el repo: tokens, componentes y mockups

Front · Hecho

- **Por qué:** Que toda pantalla siga la marca sin inventar estilos.
- **Qué incluye:** docs/diseno con marca, tokens, componentes por atomic design y mockups en JPEG y HTML; CLAUDE.md del front obliga a seguirlos.
- **Listo cuando:** Hecho.

#### T-004 · Pantallas de bienvenida e ingreso con RUT y código

Front · Hecho

- **Por qué:** Es la puerta de entrada del voluntario.
- **Qué incluye:** Bienvenida, ingreso con RUT, código de 6 dígitos y confirmación de perfil. Falta conectarlas al backend (ver ingreso con RUT y código).
- **Listo cuando:** Hecho en pantallas.

#### T-005 · Inicio del celular con datos de ejemplo

Front · Hecho

- **Por qué:** Muestra el valor de la app desde el primer día.
- **Qué incluye:** Inicio con emergencia en curso, mi disponibilidad, mi compañía y citaciones, con datos de ejemplo (home-demo.ts).
- **Listo cuando:** Hecho con datos simulados; se reemplazan cuando existan los endpoints.

#### T-006 · Monorepo Nx + NestJS en Lambda con la app auth (usuarios, roles, permisos, JWT)

Backend · Hecho

- **Por qué:** Reutiliza un backend ya probado en vez de partir de cero.
- **Qué incluye:** Monorepo Nx con NestJS en AWS Lambda; app auth con usuarios, roles, permisos, JWT con revocación en Redis y almacenamiento de archivos.
- **Listo cuando:** Hecho.

#### T-007 · Terraform: Neon, Upstash, S3, API Gateway y CI/CD de develop y master

Infra · Hecho

- **Por qué:** La infraestructura se crea y cambia solo con código, igual en cada ambiente.
- **Qué incluye:** Terraform con Neon (PostgreSQL), Upstash (Redis), S3, API Gateway y Lambdas; GitHub Actions despliega develop y master y corre las migraciones.
- **Listo cuando:** Hecho.

### Conexión front y backend

#### T-008 · Inventario de lo que consume el front y contratos 00-auth-rut-code y 00-session-shape

Front · S0 · Hecho

Prompt A

- **Por qué:** El front debe pedir lo que necesita antes de que el backend construya.
- **Qué incluye:** Inventario de llamadas del front y solicitudes de contrato en docs/contracts del backend.
- **Listo cuando:** Hecho. El flujo de alta quedó en 01-create-tenant.

#### T-009 · Renombre de restaurant a tenant

Backend · S0 · Hecho

Tabla auth.tenants, tenant_id con llave foránea, TenantGuard, @WithoutTenant, sesión con tenantName

- **Por qué:** El repo venía de un SaaS de restaurantes; el cliente de GERAB es el cuerpo.
- **Qué incluye:** Tabla auth.tenants, tenant_id uuid con llave foránea, TenantGuard, @WithoutTenant y sesión con tenantId, tenantName y tenantLogoUrl.
- **Listo cuando:** Hecho. Sin restos de restaurant en el código.

#### T-098 · Alta del cuerpo y su administrador (contrato 01-create-tenant)

Backend · S0 · Hecho

Registro → verificar correo → crear cuerpo; copia los cargos plantilla y deja al usuario como OWNER

- **Por qué:** Es el primer paso de cualquier cuerpo nuevo.
- **Qué incluye:** Registro, verificación del correo y creación del cuerpo: copia los cargos plantilla y deja al usuario como OWNER.
- **Listo cuando:** Hecho en el backend (contrato 01-create-tenant implementado).

#### T-099 · Probar el alta del cuerpo contra el backend real y marcar 01-create-tenant como INTEGRADO

Front · S0 · Hecho

Cuerpo creado desde el front contra el backend real (1 de noviembre)

- **Por qué:** Cierra el Sprint 0 de punta a punta.
- **Qué incluye:** Probar el registro y la creación del cuerpo desde el front contra el backend desplegado.
- **Listo cuando:** Contrato 01-create-tenant marcado como INTEGRADO.

#### T-100 · Commit del Sprint 0 en los dos repos

Infra · S0 · Hecho

Las bases estaban vacías: no hizo falta reiniciarlas

- **Por qué:** Deja el trabajo del Sprint 0 guardado y desplegado.
- **Qué incluye:** Commit de los dos repos. Las bases estaban vacías, así que no hubo que reiniciarlas.
- **Listo cuando:** Hecho. Desde ahora las migraciones existentes no se editan.

#### T-012 · CORS con varias direcciones

Backend · S0 · Hecho

Web, capacitor://localhost y https://localhost

- **Por qué:** Sin esto la app del celular no puede llamar al backend.
- **Qué incluye:** URL_CORS pasa a ser una lista separada por comas: la web, capacitor://localhost (iOS) y https://localhost (Android).
- **Listo cuando:** La app corre en el emulador de Android y se conecta al backend de develop.

#### T-102 · Corregir nombres de la API de auth (contrato 03-auth-api-naming)

Backend · S0 · Pendiente

comunes → communes, provindes → provinces, PUT /:id/update y /:id/delete → PATCH y DELETE

- **Por qué:** La API es el contrato del front: errores de nombre o verbos mal usados se copian a todos los clientes.
- **Qué incluye:** Revisar rutas, DTO y tags de OpenAPI de auth contra el glosario; corregir errores de tipeo y verbos HTTP; documentar el cambio de cada ruta en el contrato 03-auth-api-naming.
- **Listo cuando:** Contrato IMPLEMENTADO con la tabla de ruta antigua → nueva y el OpenAPI actualizado.

#### T-013 · Renombrar rutas y modelos al glosario

Front · S0 · En curso

Rutas, módulos, modelos y componentes en inglés; textos de pantalla en español

- **Por qué:** Que front y backend hablen con los mismos nombres y que el código no mezcle idiomas.
- **Qué incluye:** Rutas del navegador en inglés (/home, /incidents, /tenant-setup…), carpetas, componentes y modelos al glosario (tenantName, vehicles, firefightersEnRoute, AvailabilityStatus ON_DUTY/OFF_DUTY), y los ajustes de nombres de la API de auth (T-102).
- **Listo cuando:** No quedan nombres de código en español ni términos heredados en el front; las pantallas siguen mostrándose en español y todo compila.
- **Depende de:** Para las rutas de la API: T-102 implementado en el backend.

#### T-014 · Cliente HTTP generado desde el OpenAPI de auth y sesión en almacenamiento seguro

Front · S0 · Pendiente

- **Por qué:** Evita tipos escritos a mano que se desalinean del backend, y protege la sesión en el teléfono.
- **Qué incluye:** Cliente generado desde el OpenAPI de auth; sesión guardada con almacenamiento seguro en Android e iOS en vez de localStorage.
- **Listo cuando:** El front compila con el cliente generado y la sesión sobrevive a cerrar la app.

#### T-015 · Ingreso real con correo y eliminar el acceso temporal

Front · S0 · Hecho

Ingreso con correo ya implementado; el ingreso con RUT y código quedó para el Sprint 5 (T-010)

- **Por qué:** El acceso de prueba no puede llegar a producción.
- **Qué incluye:** El acceso temporal ya se eliminó. Falta conectar el ingreso con RUT y código para los voluntarios.
- **Listo cuando:** Todo ingreso pasa por el backend real.
- **Depende de:** Ingreso con RUT y código en el backend.

#### T-016 · README de GERAB y actualizar INFRASTRUCTURE.md

Backend · S0 · Pendiente

- **Por qué:** Que cualquier persona o sesión de Claude entienda el repo al abrirlo.
- **Qué incluye:** README propio de GERAB que apunte a INFRASTRUCTURE.md, CLAUDE.md y docs/; INFRASTRUCTURE.md con tenant, guards, CORS y archivos.
- **Listo cuando:** El README ya no es el de Nx por defecto.

### Plataforma

#### T-017 · App operations: schema, Lambda, ruta, CI y serverless

Backend · S1 · Pendiente

- **Por qué:** Todo lo operativo (compañías, carros, emergencias) vive en una app propia, separada de auth.
- **Qué incluye:** App Nx operations con su schema, Lambda gerab-chile-operations, ruta /operations, scripts de migración, Terraform, matriz del CI y serverless offline (checklist de INFRASTRUCTURE.md).
- **Listo cuando:** GET /operations/api/health responde en develop y las migraciones de operations corren en el CI.

#### T-018 · Aislamiento por cuerpo con RLS y prueba automática de fuga entre cuerpos

Backend · S1 · Pendiente

- **Por qué:** Un cuerpo nunca puede ver datos de otro, aunque haya un error en el código.
- **Qué incluye:** Transacción por request con SET LOCAL app.tenant_id y políticas de Row Level Security en cada tabla de operations; prueba automática con dos cuerpos.
- **Listo cuando:** La prueba de fuga corre en el CI y falla si un endpoint deja ver datos ajenos.

#### T-019 · Cargos con alcance (cuerpo, compañía, cuartel), vigencia y subrogancia

Backend · S1 · Pendiente

- **Por qué:** Un capitán administra su compañía, no todo el cuerpo; los subrogantes tienen fecha de término.
- **Qué incluye:** users_roles con scope_type, scope_id, valid_from, valid_to e is_acting; @HasPermission revisa el alcance.
- **Listo cuando:** Un capitán de la 2ª no puede editar voluntarios de la 1ª, y una subrogancia vence sola.

#### T-020 · Permisos y códigos de rol del MVP

Backend · S1 · Pendiente

- **Por qué:** Sin permisos definidos no se puede proteger ningún endpoint de operations.
- **Qué incluye:** Permisos tenant-settings:manage, personnel:manage, dispatch-center:operate, vehicles:operate, incidents:command y otros, con los roles COMMANDER, CAPTAIN, DISPATCHER, DRIVER y FIREFIGHTER.
- **Listo cuando:** Migración seed aplicada y cada endpoint nuevo declara su permiso.

#### T-021 · Archivos: business a tenant y carpetas públicas o firmadas

Backend · S1 · Pendiente

- **Por qué:** Partes, fotos y firmas son datos personales: no pueden tener URL pública.
- **Qué incluye:** Carpetas tenants/{tenantId}/ y nuevas carpetas (fotos de emergencias, partes, firmas, documentos de carros), cada una marcada como pública o firmada.
- **Listo cuando:** Solo insignias y logos se leen sin firma.

#### T-022 · CloudFront con URLs firmadas en files.gerab.cl

Infra · S1 · Pendiente

Nueva versión del módulo cloudfront_s3, grupo de claves y secreto

- **Por qué:** Con el módulo actual, CloudFront entregaría URLs públicas y fijas.
- **Qué incluye:** Nueva versión del módulo cloudfront_s3 con grupo de claves y URLs firmadas de 5 a 15 min, dominio files.gerab.cl, versionado y cifrado del bucket.
- **Listo cuando:** Un parte se abre con su enlace firmado y deja de abrirse al vencer.
- **Depende de:** AWS habilita CloudFront en la cuenta.

#### T-023 · Pedir a AWS Support que habilite CloudFront en la cuenta

Infra · S1 · Pendiente

- **Por qué:** Hoy CloudFront está apagado porque la cuenta no está verificada.
- **Qué incluye:** Caso en AWS Support pidiendo habilitar CloudFront.
- **Listo cuando:** enable_cdn = true despliega sin error.

## Fase 1 · MVP operativo (Sprints 2 a 10)

0 de 35 hechas.

### M1 · Configuración del cuerpo

#### T-101 · Acordar e implementar el contrato 02-tenant-setup

Backend · S2 · Pendiente

Compañías y cuarteles, carros, voluntarios y claves del asistente «Configura el cuerpo»

- **Por qué:** Completa el asistente «Configura el cuerpo».
- **Qué incluye:** Compañías y cuarteles, carros con importación, voluntarios con habilitaciones y claves, según la solicitud del front.
- **Listo cuando:** Contrato ACORDADO e IMPLEMENTADO, y el front lo marca INTEGRADO.
- **Depende de:** App operations y cargos con alcance.

#### T-024 · Compañías, cuarteles (compartido o propio) y carros

Backend · S2 · Pendiente

- **Por qué:** Es la estructura del cuerpo: todo lo demás cuelga de aquí.
- **Qué incluye:** Compañías, cuarteles con una o varias compañías (cuartel compartido) y carros con sigla, tipo, capacidades y estado.
- **Listo cuando:** Se configura un cuerpo de ejemplo con cuartel compartido desde el asistente.
- **Depende de:** App operations y contrato 02-tenant-setup acordado.

#### T-025 · Voluntarios y habilitaciones de maquinista por carro

Backend · S2 · Pendiente

- **Por qué:** Saber quién puede sacar cada carro es la base de la capacidad de respuesta real.
- **Qué incluye:** Perfil del voluntario ligado a su usuario, compañía, calidad y licencia; habilitación de maquinista por carro con vencimiento.
- **Listo cuando:** La central ve cuántos maquinistas habilitados tiene cada carro.

#### T-026 · Claves radiales y tipos de emergencia desde la plantilla RM

Backend · S2 · Pendiente

- **Por qué:** GERAB habla el idioma de cada cuerpo.
- **Qué incluye:** Carga de la plantilla del Consejo de Comandantes RM (10-x con subclaves y claves operativas 0-x a 12-x) que cada cuerpo puede editar.
- **Listo cuando:** Un cuerpo nuevo parte con sus claves cargadas y puede renombrarlas.

#### T-027 · Importar grifos desde planilla

Backend · S2 · Pendiente

- **Por qué:** Los grifos son lo primero que se busca al llegar a un incendio.
- **Qué incluye:** Importación desde planilla con ubicación, código y estado; respuesta con las filas que fallaron y su motivo.
- **Listo cuando:** Los grifos del cuerpo piloto aparecen en el mapa.

#### T-028 · Pantallas de configuración del cuerpo

Front · S2 · Pendiente

- **Por qué:** El administrador configura su cuerpo sin ayuda.
- **Qué incluye:** Asistente «Configura el cuerpo» en 7 pasos: cuerpo, compañías y cuarteles, carros, voluntarios, cargos, claves e invitaciones.
- **Listo cuando:** Los pasos 2, 3, 4 y 6 funcionan contra el backend.

### M2 · Recepción del llamado

#### T-029 · Crear llamado y emergencia con solo la dirección obligatoria

Backend · S3 · Pendiente

- **Por qué:** En una emergencia, cada segundo de la toma del llamado cuenta.
- **Qué incluye:** Llamado con datos del llamante y emergencia con solo la dirección obligatoria, búsqueda con autocompletado y punto en el mapa.
- **Listo cuando:** Del primer toque a la alarma emitida toma menos de 60 segundos.

#### T-030 · Clave sugerida, prioridad, duplicados y material sugerido

Backend · S3 · Pendiente

- **Por qué:** Ayuda a la central a decidir rápido y a no duplicar emergencias.
- **Qué incluye:** Clave sugerida por los hechos marcados, prioridad automática, aviso de otra emergencia a menos de 150 m en 60 min y material sugerido por cercanía.
- **Listo cuando:** Un llamado duplicado se puede unir a la emergencia existente.

#### T-031 · Elegir proveedor de mapas y geocodificación

Producto · S3 · Pendiente

- **Por qué:** El mapa está en la central, la tablet y la app.
- **Qué incluye:** Comparar costo y calidad de geocodificación en Chile; por defecto OpenStreetMap con MapLibre detrás de una interfaz propia.
- **Listo cuando:** Proveedor elegido y claves configuradas.

#### T-032 · Pantalla de nueva emergencia en la central

Front · S3 · Pendiente

- **Por qué:** Es la pantalla más usada por la central.
- **Qué incluye:** Recepción del llamado según el mockup, con hechos en un toque, clave sugerida, instrucciones para el llamante y material sugerido.
- **Listo cuando:** Un centralista crea una emergencia en menos de un minuto en una prueba.

### M3 · Central de alarmas

#### T-033 · Bitácora de eventos idempotente

Backend · S4 · Pendiente

- **Por qué:** La bitácora es la fuente de todo: parte, tiempos y estadísticas.
- **Qué incluye:** POST /incident-events/batch idempotente por UUID, con la hora real del evento; solo inserción y enmiendas.
- **Listo cuando:** Eventos enviados dos veces no se duplican y llegan en orden.

#### T-034 · Despacho por central y salida libre

Backend · S4 · Pendiente

- **Por qué:** Hay cuerpos que despachan por central y otros donde sale el primer carro listo.
- **Qué incluye:** Asignación por la central o al salir el carro, con aviso de «emergencia cubierta» cuando se cumple el material mínimo de la clave.
- **Listo cuando:** Ambos modos funcionan según la configuración del cuerpo.

#### T-035 · Avisos a instituciones (1-x) y cierre operativo

Backend · S4 · Pendiente

- **Por qué:** Avisar a Carabineros o a la ambulancia queda registrado con hora.
- **Qué incluye:** Avisos 1-0, 1-2, 1-4 y 1-5 desde la central, y cierre operativo cuando no quedan carros en el lugar.
- **Listo cuando:** El parte muestra a quién se avisó y a qué hora.

#### T-036 · WebSocket en API Gateway con Lambda realtime

Infra · S4 · Pendiente

- **Por qué:** La central necesita ver los cambios al instante, sin recargar.
- **Qué incluye:** API Gateway WebSocket con Lambda realtime; salas por cuerpo, emergencia y carro guardadas en Upstash.
- **Listo cuando:** Un evento de la tablet aparece en la central en menos de 2 segundos.

#### T-037 · Dashboard de la central con varias emergencias y mapa

Front · S4 · Pendiente

- **Por qué:** Es la vista principal de la central de alarmas.
- **Qué incluye:** Varias emergencias por prioridad, mapa con carros y grifos, bitácora en vivo, estado de cada carro y avisos.
- **Listo cuando:** Con 5 emergencias activas en un simulacro sigue siendo usable.

### M4 y M5 · Voluntarios y marcador

#### T-010 · Ingreso con RUT y código de 6 dígitos por SMS

Backend · S5 · Pendiente

Pospuesto: por ahora se ingresa con correo y contraseña

- **Por qué:** Los voluntarios no usan contraseña: entran con su RUT y un código por SMS, como en las pantallas del front.
- **Qué incluye:** Endpoints lookup del RUT, envío del código y verificación que devuelve la sesión. Código de 6 dígitos que vence en 5 minutos, con límite de intentos y de reenvíos.
- **Listo cuando:** Un voluntario de prueba entra a la app con su RUT y el código recibido por SMS.
- **Depende de:** Proveedor de SMS elegido.

#### T-011 · Elegir proveedor de SMS

Producto · S5 · Pendiente

- **Por qué:** Lo necesitan el ingreso con RUT y el respaldo de las alarmas.
- **Qué incluye:** Comparar costo por mensaje en Chile, API, reporte de entrega y velocidad. En desarrollo se puede registrar el código en el log.
- **Listo cuando:** Cuenta creada y credenciales guardadas como secreto en el CI.

#### T-038 · Cola SQS y Lambda notifications con FCM y SMS de respaldo

Infra · S5 · Pendiente

- **Por qué:** La alarma tiene que llegar aunque falle el push.
- **Qué incluye:** Cola SQS y Lambda que envía push por FCM y, si no se confirma en 20 segundos, un SMS.
- **Listo cuando:** La alarma llega al 95 % de los voluntarios en menos de 30 segundos.

#### T-039 · Alarma, respuesta del voluntario y disponibilidad 0-9 / 0-8

Backend · S5 · Pendiente

- **Por qué:** La central necesita saber quién va y quién está disponible.
- **Qué incluye:** Alarma a las compañías despachadas, respuesta «voy al cuartel», «voy directo» o «no puedo» con tiempo estimado, y reporte 0-9 / 0-8 con motivo.
- **Listo cuando:** La central ve cuántos voluntarios van por carro.

#### T-040 · Alarma a pantalla completa y respuesta en un toque

Front · S5 · Pendiente

- **Por qué:** Responder a una alarma debe tomar un solo toque, incluso con el teléfono bloqueado.
- **Qué incluye:** Alarma a pantalla completa en Android y notificación con acciones; en iOS, alerta normal hasta tener el permiso de alertas críticas.
- **Listo cuando:** Un voluntario responde en menos de 5 segundos desde que suena.

#### T-041 · Tono de alarma distinto según clave y prioridad

Front · S5 · Pendiente

- **Por qué:** Un 10-0 no puede sonar igual que un servicio menor.
- **Qué incluye:** Sonidos distintos según clave y prioridad, configurables por cuerpo.
- **Listo cuando:** Un riesgo vital se distingue solo por el sonido.

#### T-042 · Marcador del cuartel con PIN o QR y capacidad por carro

Backend · S5 · Pendiente

- **Por qué:** Saber quién está en el cuartel permite saber qué carros pueden salir.
- **Qué incluye:** Registro de entrada y salida con PIN o QR; quien está en el cuartel queda 0-9; capacidad por carro según maquinistas y dotación.
- **Listo cuando:** Marcar entrada toma menos de 5 segundos y la central lo ve al instante.

#### T-043 · Kiosko del marcador y pantalla de disponibilidad

Front · S5 · Pendiente

- **Por qué:** El cuartel y la central ven la disponibilidad sin preguntar por radio.
- **Qué incluye:** Kiosko en una tablet fija y pantalla de TV con en el cuartel, 0-9 fuera, 0-8 y sin reporte, por compañía.
- **Listo cuando:** La pantalla del cuartel se actualiza sola.

### M6 · Tablet del carro

#### T-044 · Salida, claves 6-x, regreso y cierre de bitácora

Backend · S6–S7 · Pendiente

- **Por qué:** Reemplaza la bitácora en papel del carro.
- **Qué incluye:** Salida en un toque, claves 6-3, 6-9, 6-10, 6-11 y 6-12, eventos de bomba y grifo, regreso con km, horas de bomba, combustible y novedades.
- **Listo cuando:** Un maquinista sin capacitación completa una salida y regreso en una prueba guiada.

#### T-045 · Tablet en modo kiosko con GPS y cola sin señal

Front · S6–S7 · Pendiente

- **Por qué:** En el lugar de la emergencia muchas veces no hay señal.
- **Qué incluye:** App nativa en modo kiosko en una tablet Android, GPS en segundo plano y cola local que envía en lote al volver la señal.
- **Listo cuando:** Sin señal no se pierde ningún evento ni se duplica.

#### T-046 · Botón directo a Waze con la ruta

Front · S6 · Pendiente

- **Por qué:** Waze es lo que más usan los maquinistas en Chile.
- **Qué incluye:** Botón que abre Waze con la dirección de la emergencia.
- **Listo cuando:** Un toque abre la ruta en Waze.

### M7 y M8 · Oficial y parte

#### T-047 · Subclave confirmada, toma de datos, fotos y firma

Backend · S8 · Pendiente

- **Por qué:** Sin estos datos no hay parte.
- **Qué incluye:** Confirmación de la subclave (ej. 10-0-1-2), toma de datos según la clave, fotos y firma del afectado, también sin señal.
- **Listo cuando:** No se puede cerrar la emergencia sin tipo confirmado ni datos mínimos.

#### T-048 · Parte en PDF y cierre final

Backend · S8 · Pendiente

- **Por qué:** El parte es el documento oficial del cuerpo y hoy se hace a mano.
- **Qué incluye:** PDF con la insignia del cuerpo generado en segundo plano, firma del oficial y cierre final de la emergencia.
- **Listo cuando:** El parte está listo en menos de 1 minuto después de la firma.

#### T-049 · Celular del oficial: hitos, toma de datos, validar y firmar

Front · S8 · Pendiente

- **Por qué:** El oficial a cargo registra y cierra desde su teléfono.
- **Qué incluye:** Hitos con un toque (7-0, 6-7, 6-16), toma de datos, validación de bitácoras y firma del parte.
- **Listo cuando:** Un oficial cierra una emergencia completa desde el celular.

### M9 · Material mayor y reportes

#### T-050 · Hoja de vida del carro y órdenes de mantención

Backend · S9 · Pendiente

- **Por qué:** El material mayor se mantiene con datos reales, no con memoria.
- **Qué incluye:** Hoja de vida alimentada por las bitácoras, órdenes de mantención por fallas y vencimientos de documentos.
- **Listo cuando:** Un carro fuera de servicio deja de aparecer como disponible.

#### T-051 · Tiempos clave y exportación de emergencias

Backend · S9 · Pendiente

- **Por qué:** Los tiempos de respuesta son la métrica que más le importa al comandante.
- **Qué incluye:** Llamado a alarma, alarma a primera salida, salida a 6-3 y 6-3 a 6-7, más exportación de emergencias a planilla.
- **Listo cuando:** Los tiempos coinciden con la bitácora.

#### T-052 · Prueba de carga y revisión de seguridad

Infra · S9 · Pendiente

- **Por qué:** Antes del piloto hay que saber que aguanta y que es seguro.
- **Qué incluye:** Prueba con 10 emergencias simultáneas y 800 voluntarios alarmados, y revisión de permisos, datos personales y aislamiento.
- **Listo cuando:** Sin fallas críticas en la prueba de carga.

### Piloto

#### T-053 · Carga de datos reales del cuerpo piloto

Producto · S10 · Pendiente

- **Por qué:** El piloto usa los datos reales del cuerpo.
- **Qué incluye:** Compañías, cuarteles, carros, voluntarios, habilitaciones, claves y grifos del cuerpo piloto.
- **Listo cuando:** El cuerpo piloto está configurado completo en producción.

#### T-054 · Capacitación por perfil y simulacro 10-15

Producto · S10 · Pendiente

- **Por qué:** Cada perfil usa GERAB distinto.
- **Qué incluye:** Capacitación para centralistas, maquinistas, oficiales y voluntarios, y un simulacro con clave 10-15 que no cuenta en las estadísticas.
- **Listo cuando:** Cada perfil completó su capacitación y el simulacro salió sin bloqueos.

#### T-055 · Marcha blanca de 4 a 6 semanas con métricas

Producto · S10 · Pendiente

- **Por qué:** Se valida en la realidad sin arriesgar la operación.
- **Qué incluye:** 4 a 6 semanas usando GERAB en paralelo al registro actual, midiendo emergencias registradas, tiempos, partes y opinión de los usuarios.
- **Listo cuando:** 100 % de las emergencias registradas y cero fallas críticas en la central.

## Fase 2 · Diferenciadores

0 de 16 hechas.

### Mando y seguridad del bombero

#### T-056 · Tablero de mando: tareas por unidad, reevaluación y transferencia de mando

Backend · Pendiente

- **Por qué:** Ordena el mando en emergencias grandes.
- **Qué incluye:** Tareas por unidad, aviso de reevaluación cada 10 minutos y transferencia de mando registrada.
- **Listo cuando:** Mockup «Tablero de mando» validado con comandantes.

#### T-057 · Control de personal y autonomía de equipos de respiración (ERA)

Backend · Pendiente

- **Por qué:** Saber quién está dentro y cuánto aire le queda salva vidas.
- **Qué incluye:** Control de personal periódico y autonomía de los equipos de respiración, con aviso al bajar del 25 %.
- **Listo cuando:** Requiere validar el procedimiento y, para datos reales, telemetría de los equipos.

#### T-058 · MAYDAY con envío de equipo de rescate

Front · Pendiente

- **Por qué:** Un bombero en peligro necesita ayuda inmediata.
- **Qué incluye:** Botón MAYDAY que alerta al mando y a la central y permite enviar al equipo de rescate.
- **Listo cuando:** Validado en simulacro con el cuerpo piloto.

### Mapa y conocimiento del lugar

#### T-059 · Mapa táctico con capas y marcas compartidas

Front · Pendiente

- **Por qué:** El oficial ve y marca el lugar en un mapa compartido.
- **Qué incluye:** Capas de carros, grifos, accesos y cortes, personas vulnerables, otras fuentes de agua y viento, con marcas visibles para todos.
- **Listo cuando:** Las marcas de un oficial aparecen en la central y en las tablets.

#### T-060 · Tarjeta de ataque y pre-planes

Backend · Pendiente

- **Por qué:** Llegar sabiendo lo que hoy se descubre en el lugar.
- **Qué incluye:** Ficha del lugar con grifos, accesos, riesgos, planos y planes de emergencia de edificios.
- **Listo cuando:** Requiere cargar primero los datos de cada sector.

#### T-061 · Capa de desfibriladores (DEA)

Backend · Pendiente

- **Por qué:** Un desfibrilador cerca puede salvar una vida antes de que llegue la ambulancia.
- **Qué incluye:** Capa con la ubicación de los DEA en el mapa de la tablet y de la app.
- **Listo cuando:** DEA de la comuna cargados y visibles.

### Central inteligente

#### T-062 · Transcripción de radio con IA (bitácora que se escribe sola)

Backend · Pendiente

- **Por qué:** Que la bitácora se escriba sola a partir de la radio.
- **Qué incluye:** Captura del audio de la radio y transcripción automática con las claves detectadas.
- **Listo cuando:** Depende de la pasarela de radio (hardware).

#### T-063 · Copiloto de la central

Backend · Pendiente

- **Por qué:** Sugerencias para la central sin que decida por ella.
- **Qué incluye:** Llamados duplicados probables, carros sin maquinista, reglas por clima, cuarteles de reemplazo y consumo anómalo.
- **Listo cuando:** Cada sugerencia aceptada queda en la bitácora.

#### T-064 · Escuchar la radio en la app

Front · Pendiente

- **Por qué:** Escuchar la frecuencia sin una radio.
- **Qué incluye:** Audio de la radio en la app del voluntario y la tablet; es el primer paso hacia la transcripción.
- **Listo cuando:** Depende de la pasarela de radio.

#### T-065 · Modo contingencia 9-0 completo y evento mayor

Backend · Pendiente

- **Por qué:** Temporales e incendios forestales generan decenas de emergencias.
- **Qué incluye:** Niveles 9-0 por grado, cola con sugerencias de asignación, llamado general y evento mayor.
- **Listo cuando:** Validado en simulacro de contingencia.

### Red entre cuerpos

#### T-066 · Apoyo entre cuerpos y equivalencias de claves

Backend · Pendiente

- **Por qué:** Cuando dos cuerpos trabajan juntos, cada uno numera las claves distinto.
- **Qué incluye:** Solicitud y seguimiento de apoyo entre cuerpos (10-12) con traducción de claves mediante el catálogo común.
- **Listo cuando:** Requiere al menos dos cuerpos usando GERAB.

#### T-067 · Enlace temporal de solo lectura para instituciones

Backend · Pendiente

- **Por qué:** Carabineros, SAMU o el municipio siguen la emergencia sin llamar a la central.
- **Qué incluye:** Enlace temporal de solo lectura sin datos personales, que vence y se puede revocar.
- **Listo cuando:** Un enlace vencido deja de mostrar información.

### Voluntarios

#### T-068 · Guardia nocturna con cupos y pedido de cobertura

Backend · Pendiente

- **Por qué:** Las guardias nocturnas hoy se coordinan por WhatsApp.
- **Qué incluye:** Cupos por noche, pedido de cobertura con un toque y aviso al capitán si no se completa.
- **Listo cuando:** Una guardia incompleta genera aviso automático.

#### T-069 · Primer respondedor cercano con DEA

Backend · Pendiente

- **Por qué:** El voluntario capacitado más cercano puede llegar antes que el carro.
- **Qué incluye:** Aviso al voluntario con primeros auxilios cercano en un paro cardiorrespiratorio, con el DEA más próximo en el camino.
- **Listo cuando:** Requiere la capa de DEA y la ubicación del voluntario solo mientras responde.

#### T-070 · Alertas críticas de iOS (permiso especial de Apple)

Producto · Pendiente

- **Por qué:** En iOS una alarma no suena si el teléfono está en silencio.
- **Qué incluye:** Trámite del permiso de alertas críticas con Apple y su uso en la app.
- **Listo cuando:** Apple aprueba el permiso y la alarma suena en silencio.

### Después de la emergencia

#### T-071 · Revisión post-emergencia con lecciones y tareas de mejora

Backend · Pendiente

- **Por qué:** Cada emergencia deja lecciones y tareas de mejora.
- **Qué incluye:** Tiempos contra la meta, qué funcionó, qué mejorar y tareas con responsable y fecha.
- **Listo cuando:** La revisión se genera sola al cerrar la emergencia.

## Fase 3 · Administración e inteligencia

0 de 17 hechas.

### Directorio

#### T-072 · Citaciones y mensajería

Backend · Pendiente

- **Por qué:** Reemplaza las citaciones por WhatsApp y papel.
- **Qué incluye:** Redacción, destinatarios por segmento, canales, recordatorios y seguimiento con quórum.
- **Listo cuando:** Mockup «Citaciones» validado con el directorio.

#### T-073 · Cargos completos y subrogancias

Backend · Pendiente

- **Por qué:** El directorio cambia y hay subrogancias todo el año.
- **Qué incluye:** Gestión completa de cargos, ocupantes, historial y subrogancias.
- **Listo cuando:** Mockup «Cargos y permisos» validado.

#### T-074 · Actas y seguimiento de acuerdos

Backend · Pendiente

- **Por qué:** Los acuerdos se pierden entre sesiones.
- **Qué incluye:** Actas de sesión y seguimiento de acuerdos con responsable y fecha.
- **Listo cuando:** Primera acta generada en GERAB.

#### T-075 · Asistencia y premios automáticos

Backend · Pendiente

- **Por qué:** La asistencia define premios y se cuenta a mano.
- **Qué incluye:** Asistencia calculada desde emergencias, academias y guardias, y premios por antigüedad y asistencia.
- **Listo cuando:** La hoja de servicios del voluntario se completa sola.

#### T-076 · Cursos y certificaciones

Backend · Pendiente

- **Por qué:** Habilitaciones y especialidades dependen de cursos vigentes.
- **Qué incluye:** Registro de cursos y certificaciones con vencimientos y avisos.
- **Listo cuando:** Los cursos vencidos generan aviso.

#### T-077 · Tesorería y rendiciones

Backend · Pendiente

- **Por qué:** Las cuotas y rendiciones de subvenciones se llevan en planillas.
- **Qué incluye:** Tesorería de cuerpo y compañías, cuotas y rendiciones.
- **Listo cuando:** Primera rendición generada en GERAB.

#### T-078 · Inventario y prendas de cargo (EPP)

Backend · Pendiente

- **Por qué:** El equipo de protección personal tiene vida útil y asignación personal.
- **Qué incluye:** Inventario de material menor y prendas de cargo asignadas a cada bombero, con vencimientos.
- **Listo cuando:** Cada voluntario ve su equipo asignado y sus vencimientos.

### Informes e inteligencia

#### T-079 · Informe para el municipio y la subvención

Backend · Pendiente

- **Por qué:** Los datos consiguen recursos del municipio.
- **Qué incluye:** Informe mensual por sector, horas de voluntarios donadas, km y combustible, listo para la subvención.
- **Listo cuando:** Requiere varios meses de datos reales.

#### T-080 · Predicción de disponibilidad por compañía

Backend · Pendiente

- **Por qué:** Anticipar horas con pocos voluntarios disponibles.
- **Qué incluye:** Predicción por compañía y hora a partir de 0-9, marcador y salidas, con sugerencia de guardia preventiva.
- **Listo cuando:** Requiere varios meses de datos.

#### T-081 · Focos de calor satelitales (NASA FIRMS)

Backend · Pendiente

- **Por qué:** Detectar un incendio forestal antes del primer llamado.
- **Qué incluye:** Focos de calor satelitales de NASA FIRMS cerca de la interfaz bosque-población, con prealerta y aviso a CONAF.
- **Listo cuando:** Un foco cercano genera prealerta en la central.

#### T-082 · Comparación anónima entre cuerpos

Backend · Pendiente

- **Por qué:** Cada cuerpo sabe cómo está frente a cuerpos similares.
- **Qué incluye:** Comparación anónima de tiempos y cierre de partes.
- **Listo cuando:** Requiere varios cuerpos usando GERAB.

### Hardware e integraciones

#### T-083 · NFC en el marcador del cuartel

Infra · Pendiente

- **Por qué:** Marcar entrada con una tarjeta es más rápido que con PIN.
- **Qué incluye:** Lectura NFC en el kiosko del cuartel.
- **Listo cuando:** Depende del hardware que se defina.

#### T-084 · Bot de WhatsApp

Backend · Pendiente

- **Por qué:** Muchos voluntarios viven en WhatsApp.
- **Qué incluye:** Reporte de 0-9 / 0-8 y avisos por WhatsApp.
- **Listo cuando:** Depende de la API de WhatsApp Business y su costo.

#### T-085 · Telemetría del carro

Infra · Pendiente

- **Por qué:** Datos del carro sin escribirlos: km, combustible, bomba.
- **Qué incluye:** Lectura de datos del vehículo desde un dispositivo en el carro.
- **Listo cuando:** Depende del hardware.

#### T-086 · Cuartel conectado: sirena (12-4), luces y portón

Infra · Pendiente

- **Por qué:** Al despachar, el cuartel se prepara solo.
- **Qué incluye:** Activar la sirena (12-4), luces y portón desde la central.
- **Listo cuando:** Depende del hardware del cuartel.

#### T-087 · Alarmas de incendio monitoreadas que crean prealertas

Backend · Pendiente

- **Por qué:** Una alarma de incendio de un edificio puede llegar antes que un llamado.
- **Qué incluye:** Convenios con empresas de monitoreo para crear prealertas con la ficha del edificio.
- **Listo cuando:** Primera empresa de monitoreo conectada.

#### T-088 · Wearables

Infra · Pendiente

- **Por qué:** Signos vitales y ubicación del bombero en el lugar.
- **Qué incluye:** Integración con pulseras o equipos portables.
- **Listo cuando:** Depende del hardware.

## Transversal · Producto, comercial y legal

1 de 9 hechas.

### Comercial

#### T-089 · Presentación comercial con la demo

Comercial · Pendiente

- **Por qué:** Es lo que se muestra a comandantes y directorios.
- **Qué incluye:** Presentación con la demo de punta a punta, la central, el mando y el radar de riesgos.
- **Listo cuando:** Presentación lista y probada.

#### T-090 · Validar con 2 o 3 cuerpos (entrevistas)

Comercial · Pendiente

- **Por qué:** Evita construir algo que los cuerpos no van a usar.
- **Qué incluye:** Entrevistas a comandantes, centralistas y directorio sobre cómo despachan y qué les duele.
- **Listo cuando:** Notas de 2 o 3 cuerpos y ajustes al alcance.

#### T-091 · Definir precios en UF por tamaño de cuerpo

Comercial · Pendiente

- **Por qué:** El precio define a quién se le puede vender.
- **Qué incluye:** Precio mensual en UF por tamaño del cuerpo, sin cobro por usuario, y condiciones para los primeros clientes.
- **Listo cuando:** Tabla de precios aprobada.

#### T-092 · Confirmar cuerpo piloto y su contraparte

Comercial · Pendiente

- **Por qué:** Sin piloto no hay validación real.
- **Qué incluye:** Cuerpo piloto y su contraparte (comandante o capitán responsable).
- **Listo cuando:** Contraparte confirmada y fecha de inicio acordada.

#### T-093 · Carta de interés o acuerdo de piloto

Comercial · Pendiente

- **Por qué:** Formaliza el compromiso del piloto.
- **Qué incluye:** Carta de interés o acuerdo con alcance, plazo y obligaciones de cada parte.
- **Listo cuando:** Documento firmado.

### Legal y datos

#### T-094 · Contrato de encargo de datos y términos de uso

Legal · Pendiente

- **Por qué:** GERAB trata datos personales en nombre del cuerpo.
- **Qué incluye:** Contrato de encargo de tratamiento, términos de uso y política de privacidad.
- **Listo cuando:** Revisado por un abogado y firmado con el cuerpo piloto.

#### T-095 · Revisión legal de la Ley 21.719 antes del piloto

Legal · Pendiente

- **Por qué:** La Ley 21.719 rige desde el 1 de diciembre de 2026, salvo que se apruebe su postergación.
- **Qué incluye:** Revisión legal de minimización, plazos de conservación, derechos de las personas y registro de incidentes.
- **Listo cuando:** Observaciones del abogado resueltas antes del piloto.

#### T-096 · Registrar el dominio gerab.cl

Legal · Pendiente

- **Por qué:** Es el dominio de la app, la landing y los archivos.
- **Qué incluye:** Registro en NIC Chile y configuración de app.gerab.cl y files.gerab.cl.
- **Listo cuando:** Dominio a nombre de GERAB.

### Marca

#### T-097 · Manual de marca, logos y eslogan «Siempre 0-9»

Producto · Hecho

- **Por qué:** La identidad de GERAB frente a los cuerpos.
- **Qué incluye:** Logos, colores, tipografías, ícono de app y eslogan «Siempre 0-9».
- **Listo cuando:** Hecho.
