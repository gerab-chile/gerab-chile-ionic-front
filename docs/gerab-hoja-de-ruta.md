# GERAB · Hoja de ruta

Copia de solo lectura de la hoja de ruta (https://claude.ai/artifact/HacWPsxJXniFVmz29SEFBe), generada el 2 de diciembre de 2026. La versión que manda es la página: allí se marcan los estados.

**Para las sesiones de Claude Code:** no edites este archivo. Usa los códigos T-### para referirte a las tareas y, al terminar una, dile al usuario qué código quedó hecho; él la marca en la página y esta copia se regenera.

Avance: 93 hechas, 3 en curso, 42 pendientes, de 138 tareas.

## Resumen

| Código | Tarea | Fase | Área | Sprint | Estado |
|---|---|---|---|---|---|
| T-054 | Capacitación por perfil y simulacro 10-15 | F1 | Producto | S10 | En curso |
| T-113 | Posiciones en tiempo real y rastros de los voluntarios | F2 | Backend | — | En curso |
| T-077 | Tesorería y rendiciones | F3 | Backend | — | En curso |
| T-103 | Desplegar el ambiente develop y volver al flujo de ramas | F0 | Infra | S1 | Pendiente |
| T-010 | Ingreso con RUT y código de 6 dígitos por SMS | F1 | Backend | S5 | Pendiente |
| T-011 | Elegir proveedor de SMS | F1 | Producto | S5 | Pendiente |
| T-052 | Prueba de carga y revisión de seguridad | F1 | Infra | S9 | Pendiente |
| T-053 | Carga de datos reales del cuerpo piloto | F1 | Producto | S10 | Pendiente |
| T-055 | Marcha blanca de 4 a 6 semanas con métricas | F1 | Producto | S10 | Pendiente |

La tabla de resumen muestra lo que está en curso y lo pendiente de las Fases 0 y 1, en orden de trabajo. El detalle completo va abajo.

## Fase 0 · Base (Sprints 0 y 1)

27 de 28 hechas.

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

Backend · S0 · Hecho

comunes → communes, provindes → provinces, PUT /:id/update y /:id/delete → PATCH y DELETE

- **Por qué:** La API es el contrato del front: errores de nombre o verbos mal usados se copian a todos los clientes.
- **Qué incluye:** Revisar rutas, DTO y tags de OpenAPI de auth contra el glosario; corregir errores de tipeo y verbos HTTP; documentar el cambio de cada ruta en el contrato 03-auth-api-naming.
- **Listo cuando:** Contrato IMPLEMENTADO con la tabla de ruta antigua → nueva y el OpenAPI actualizado.

#### T-013 · Renombrar rutas y modelos al glosario

Front · S0 · Hecho

Rutas, módulos, modelos y componentes en inglés; textos de pantalla en español

- **Por qué:** Que front y backend hablen con los mismos nombres y que el código no mezcle idiomas.
- **Qué incluye:** Rutas del navegador en inglés (/home, /incidents, /tenant-setup…), carpetas, componentes y modelos al glosario (tenantName, vehicles, firefightersEnRoute, AvailabilityStatus ON_DUTY/OFF_DUTY), y los ajustes de nombres de la API de auth (T-102).
- **Listo cuando:** No quedan nombres de código en español ni términos heredados en el front; las pantallas siguen mostrándose en español y todo compila.
- **Depende de:** Para las rutas de la API: T-102 implementado en el backend.

#### T-014 · Cliente HTTP generado desde el OpenAPI de auth y sesión en almacenamiento seguro

Front · S0 · Hecho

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

Backend · S0 · Hecho

- **Por qué:** Que cualquier persona o sesión de Claude entienda el repo al abrirlo.
- **Qué incluye:** README propio de GERAB que apunte a INFRASTRUCTURE.md, CLAUDE.md y docs/; INFRASTRUCTURE.md con tenant, guards, CORS y archivos.
- **Listo cuando:** El README ya no es el de Nx por defecto.

### Plataforma

#### T-017 · App operations: schema, Lambda, ruta, CI y serverless

Backend · S1 · Hecho

- **Por qué:** Todo lo operativo (compañías, carros, emergencias) vive en una app propia, separada de auth.
- **Qué incluye:** App Nx operations con su schema, Lambda gerab-chile-operations, ruta /operations, scripts de migración, Terraform, matriz del CI y serverless offline (checklist de INFRASTRUCTURE.md).
- **Listo cuando:** GET /operations/api/health responde en develop y las migraciones de operations corren en el CI.

#### T-018 · Aislamiento por cuerpo con RLS y prueba automática de fuga entre cuerpos

Backend · S1 · Hecho

- **Por qué:** Un cuerpo nunca puede ver datos de otro, aunque haya un error en el código.
- **Qué incluye:** Transacción por request con SET LOCAL app.tenant_id y políticas de Row Level Security en cada tabla de operations; prueba automática con dos cuerpos.
- **Listo cuando:** La prueba de fuga corre en el CI y falla si un endpoint deja ver datos ajenos.

#### T-019 · Cargos con alcance (cuerpo, compañía, cuartel), vigencia y subrogancia

Backend · S1 · Hecho

- **Por qué:** Un capitán administra su compañía, no todo el cuerpo; los subrogantes tienen fecha de término.
- **Qué incluye:** users_roles con scope_type, scope_id, valid_from, valid_to e is_acting; @HasPermission revisa el alcance.
- **Listo cuando:** Un capitán de la 2ª no puede editar voluntarios de la 1ª, y una subrogancia vence sola.

#### T-020 · Permisos y códigos de rol del MVP

Backend · S1 · Hecho

- **Por qué:** Sin permisos definidos no se puede proteger ningún endpoint de operations.
- **Qué incluye:** Permisos tenant-settings:manage, personnel:manage, dispatch-center:operate, vehicles:operate, incidents:command y otros, con los roles COMMANDER, CAPTAIN, DISPATCHER, DRIVER y FIREFIGHTER.
- **Listo cuando:** Migración seed aplicada y cada endpoint nuevo declara su permiso.

#### T-021 · Archivos: business a tenant y carpetas públicas o firmadas

Backend · S1 · Hecho

- **Por qué:** Partes, fotos y firmas son datos personales: no pueden tener URL pública.
- **Qué incluye:** Carpetas tenants/{tenantId}/ y nuevas carpetas (fotos de emergencias, partes, firmas, documentos de carros), cada una marcada como pública o firmada.
- **Listo cuando:** Solo insignias y logos se leen sin firma.

#### T-022 · CloudFront con URLs firmadas en files.gerab.cl

Infra · S1 · Hecho

Nueva versión del módulo cloudfront_s3, grupo de claves y secreto

- **Por qué:** Con el módulo actual, CloudFront entregaría URLs públicas y fijas.
- **Qué incluye:** Nueva versión del módulo cloudfront_s3 con grupo de claves y URLs firmadas de 5 a 15 min, dominio files.gerab.cl, versionado y cifrado del bucket.
- **Listo cuando:** Un parte se abre con su enlace firmado y deja de abrirse al vencer.
- **Depende de:** AWS habilita CloudFront en la cuenta.

#### T-023 · Pedir a AWS Support que habilite CloudFront en la cuenta

Infra · S1 · Hecho

- **Por qué:** Hoy CloudFront está apagado porque la cuenta no está verificada.
- **Qué incluye:** Caso en AWS Support pidiendo habilitar CloudFront.
- **Listo cuando:** enable_cdn = true despliega sin error.

#### T-103 · Desplegar el ambiente develop y volver al flujo de ramas

Infra · S1 · Pendiente

Mientras tanto se trabaja directo en master (decisión del 3 de noviembre)

- **Por qué:** Hoy master despliega producción y es el único ambiente arriba: cada cambio se prueba directamente en producción.
- **Qué incluye:** Revisar por qué no despliega develop (workflow deploy.dev, Terraform, secretos), dejarlo arriba con su base Neon, crear develop en el front y volver al flujo rama → develop → master.
- **Listo cuando:** Un push a develop despliega sin errores y las dos sesiones vuelven a trabajar con ramas desde develop.
- **Depende de:** Antes del piloto, a más tardar.

#### T-125 · Correos transaccionales con la marca GERAB

Backend · S1 · Hecho

Plantillas nuevas, texto plano, APP_URL y aviso de contraseña cambiada

- **Por qué:** Los correos de hoy vienen del SaaS de restaurantes: sin marca, con enlaces armados desde URL_CORS (que ahora es una lista) y con un texto de prueba en recuperación de contraseña. Son lo primero que ve un cuerpo nuevo.
- **Qué incluye:** Aplicar el paquete de correos-gerab.md (documento del proyecto): layout base con encabezado carbón, nombre del cuerpo y línea roja; plantillas reset-password, verify-email y team-invitation rediseñadas, y nuevas password-changed y notice; TemplateService con assetsUrl, siteUrl, supportEmail y year. Variables nuevas APP_URL, EMAIL_ASSETS_URL y EMAIL_SUPPORT en .env y Terraform; enlaces con APP_URL; versión de texto plano en el payload de Resend (reemplaza 'tewxt de prueba'); enviar password-changed al cambiar o restablecer la contraseña; eliminar plantillas de restaurante que queden.
- **Listo cuando:** Cada plantilla se renderiza en una prueba unitaria sin variables obligatorias vacías, el build pasa y llega un correo de prueba de cada tipo desde dev.
- **Depende de:** Descomprimir gerab-emails.zip en docs/correos/ del backend; T-126 para que se vean los íconos.

#### T-126 · Publicar los íconos y el logo de los correos en gerab.cl/email

Front · S1 · Hecho

Assets públicos de la landing

- **Por qué:** Los correos cargan el logo y los íconos desde una URL pública; sin ellos se ven rotos.
- **Qué incluye:** Copiar assets-publicos/email/*.png (logo negativo, símbolo y 5 íconos) a projects/landing/public/email/ y desplegar la landing para que queden en https://gerab.cl/email/.
- **Listo cuando:** Las imágenes responden en https://gerab.cl/email/ y se ven en el correo de prueba.
- **Depende de:** T-096 (dominio gerab.cl).

## Fase 1 · MVP operativo (Sprints 2 a 11)

43 de 49 hechas.

### M1 · Configuración del cuerpo

#### T-101 · Acordar e implementar el contrato 02-tenant-setup

Backend · S2 · Hecho

Compañías y cuarteles, carros, voluntarios y claves del asistente «Configura el cuerpo»

- **Por qué:** Completa el asistente «Configura el cuerpo».
- **Qué incluye:** Compañías y cuarteles, carros con importación, voluntarios con habilitaciones y claves, según la solicitud del front.
- **Listo cuando:** Contrato ACORDADO e IMPLEMENTADO, y el front lo marca INTEGRADO.
- **Depende de:** App operations y cargos con alcance.

#### T-024 · Compañías, cuarteles (compartido o propio) y carros

Backend · S2 · Hecho

- **Por qué:** Es la estructura del cuerpo: todo lo demás cuelga de aquí.
- **Qué incluye:** Compañías, cuarteles con una o varias compañías (cuartel compartido) y carros con sigla, tipo, especialidad (T-122), capacidades y estado.
- **Listo cuando:** Se configura un cuerpo de ejemplo con cuartel compartido desde el asistente.
- **Depende de:** App operations y contrato 02-tenant-setup acordado.

#### T-122 · Especialidades de compañías y carros (agua, escala, rescate, HazMat, forestal…)

Backend · S2 · Hecho

Catálogo configurable por cuerpo con plantilla inicial

- **Por qué:** La especialidad define qué material tiene cada compañía y a quién se despacha primero; cada cuerpo divide y nombra sus especialidades a su manera.
- **Qué incluye:** Tabla specialties por cuerpo (code, name), con plantilla inicial: agua, escala, rescate, materiales peligrosos (HazMat), forestal, rescate acuático, USAR, rescate con cuerdas y apoyo (cisterna, comandancia, logística). Una compañía tiene una especialidad principal y puede tener otras; cada carro tiene la suya y su sigla (B, Q, R, H, BF u otra que defina el cuerpo). Las habilitaciones del voluntario pueden incluir una especialidad (curso HazMat, forestal).
- **Listo cuando:** El cuerpo piloto carga sus compañías y carros con su especialidad desde el asistente, y puede agregar una especialidad propia.
- **Depende de:** T-024 (compañías, cuarteles y carros).

#### T-025 · Voluntarios y habilitaciones de maquinista por carro

Backend · S2 · Hecho

- **Por qué:** Saber quién puede sacar cada carro es la base de la capacidad de respuesta real.
- **Qué incluye:** Perfil del voluntario ligado a su usuario, compañía, calidad y licencia; habilitación de maquinista por carro con vencimiento.
- **Listo cuando:** La central ve cuántos maquinistas habilitados tiene cada carro.

#### T-026 · Claves radiales y tipos de emergencia desde la plantilla RM

Backend · S2 · Hecho

- **Por qué:** GERAB habla el idioma de cada cuerpo.
- **Qué incluye:** Carga de la plantilla del Consejo de Comandantes RM (10-x con subclaves y claves operativas 0-x a 12-x) que cada cuerpo puede editar.
- **Listo cuando:** Un cuerpo nuevo parte con sus claves cargadas y puede renombrarlas.

#### T-027 · Importar grifos desde planilla

Backend · S2 · Hecho

- **Por qué:** Los grifos son lo primero que se busca al llegar a un incendio.
- **Qué incluye:** Importación desde planilla con ubicación, código y estado; respuesta con las filas que fallaron y su motivo.
- **Listo cuando:** Los grifos del cuerpo piloto aparecen en el mapa.

#### T-028 · Pantallas de configuración del cuerpo

Front · S2 · Hecho

- **Por qué:** El administrador configura su cuerpo sin ayuda.
- **Qué incluye:** Asistente «Configura el cuerpo» en 7 pasos: cuerpo, compañías y cuarteles, carros, voluntarios, cargos, claves e invitaciones.
- **Listo cuando:** Los pasos 2, 3, 4 y 6 funcionan contra el backend.

### M2 · Recepción del llamado

#### T-029 · Crear llamado y emergencia con solo la dirección obligatoria

Backend · S3 · Hecho

- **Por qué:** En una emergencia, cada segundo de la toma del llamado cuenta.
- **Qué incluye:** Llamado con datos del llamante y emergencia con solo la dirección obligatoria, búsqueda con autocompletado y punto en el mapa.
- **Listo cuando:** Del primer toque a la alarma emitida toma menos de 60 segundos.

#### T-030 · Clave sugerida, prioridad, duplicados y material sugerido

Backend · S3 · Hecho

- **Por qué:** Ayuda a la central a decidir rápido y a no duplicar emergencias.
- **Qué incluye:** Clave sugerida por los hechos marcados, prioridad automática, aviso de otra emergencia a menos de 150 m en 60 min y material sugerido por cercanía y por especialidad (cada tipo de emergencia indica qué especialidades necesita: 10-4 rescate, fuga de gas HazMat, incendio forestal forestal).
- **Listo cuando:** Un llamado duplicado se puede unir a la emergencia existente, y una clave de rescate o de materiales peligrosos sugiere un carro de esa especialidad.
- **Depende de:** T-122 (especialidades).

#### T-127 · Primeras medidas e instrucciones para quien llama, por clave (contratos 18 y 19)

Backend · S3 · Hecho

Textos de la plantilla RM con herencia entre tipo y subtipo

- **Por qué:** La central y el primer carro necesitan saber qué hacer en los primeros minutos, y quien llama necesita instrucciones mientras llega el material.
- **Qué incluye:** Lista ordenada de primeras medidas por tipo de emergencia (hasta 8, hereda del tipo padre) e instrucciones para quien llama, cargadas desde la plantilla RM sin pisar lo que editó el cuerpo. Se ven en la tablet, el panel del oficial y la central.
- **Listo cuando:** Al despachar una clave, la tablet y el oficial ven sus primeras medidas y la central lee las instrucciones al llamante.
- **Depende de:** T-026 (claves desde la plantilla RM).

#### T-031 · Elegir proveedor de mapas y geocodificación

Producto · S3 · Hecho

- **Por qué:** El mapa está en la central, la tablet y la app.
- **Qué incluye:** Comparar costo y calidad de geocodificación en Chile; por defecto OpenStreetMap con MapLibre detrás de una interfaz propia.
- **Listo cuando:** Proveedor elegido y claves configuradas.

#### T-032 · Pantalla de nueva emergencia en la central

Front · S3 · Hecho

- **Por qué:** Es la pantalla más usada por la central.
- **Qué incluye:** Recepción del llamado según el mockup, con hechos en un toque, clave sugerida, instrucciones para el llamante y material sugerido.
- **Listo cuando:** Un centralista crea una emergencia en menos de un minuto en una prueba.

### M3 · Central de alarmas

#### T-033 · Bitácora de eventos idempotente

Backend · S4 · Hecho

- **Por qué:** La bitácora es la fuente de todo: parte, tiempos y estadísticas.
- **Qué incluye:** POST /incident-events/batch idempotente por UUID, con la hora real del evento; solo inserción y enmiendas.
- **Listo cuando:** Eventos enviados dos veces no se duplican y llegan en orden.

#### T-034 · Despacho por central y salida libre

Backend · S4 · Hecho

- **Por qué:** Hay cuerpos que despachan por central y otros donde sale el primer carro listo.
- **Qué incluye:** Asignación por la central o al salir el carro, con aviso de «emergencia cubierta» cuando se cumple el material mínimo de la clave.
- **Listo cuando:** Ambos modos funcionan según la configuración del cuerpo.

#### T-035 · Avisos a instituciones (1-x) y cierre operativo

Backend · S4 · Hecho

- **Por qué:** Avisar a Carabineros o a la ambulancia queda registrado con hora.
- **Qué incluye:** Avisos 1-0, 1-2, 1-4 y 1-5 desde la central, y cierre operativo cuando no quedan carros en el lugar.
- **Listo cuando:** El parte muestra a quién se avisó y a qué hora.

#### T-132 · Cambiar la dirección de una emergencia en curso (contrato 41)

Backend · S4 · Hecho

Corrección de la ubicación con registro en la bitácora

- **Por qué:** Muchas veces la dirección del llamado no es la real, y la central o el primer carro la corrigen en terreno; si no se puede cambiar, el mapa, los grifos y el parte quedan mal.
- **Qué incluye:** Cambio de la dirección y del punto de una emergencia abierta, con quién y cuándo en la bitácora, y aviso en tiempo real a la central, las tablets y el oficial.
- **Listo cuando:** Al corregir la dirección, el mapa, la ruta de los carros y el parte usan la nueva, y la anterior queda en la bitácora.
- **Depende de:** T-033 (bitácora) y T-036 (tiempo real).

#### T-036 · WebSocket en API Gateway con Lambda realtime

Infra · S4 · Hecho

- **Por qué:** La central necesita ver los cambios al instante, sin recargar.
- **Qué incluye:** API Gateway WebSocket con Lambda realtime; salas por cuerpo, emergencia y carro guardadas en Upstash.
- **Listo cuando:** Un evento de la tablet aparece en la central en menos de 2 segundos.

#### T-037 · Dashboard de la central con varias emergencias y mapa

Front · S4 · Hecho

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

Infra · S5 · Hecho

- **Por qué:** La alarma tiene que llegar aunque falle el push.
- **Qué incluye:** Cola SQS y Lambda que envía push por FCM y, si no se confirma en 20 segundos, un SMS.
- **Listo cuando:** La alarma llega al 95 % de los voluntarios en menos de 30 segundos.

#### T-039 · Alarma, respuesta del voluntario y disponibilidad 0-9 / 0-8

Backend · S5 · Hecho

- **Por qué:** La central necesita saber quién va y quién está disponible.
- **Qué incluye:** Alarma a las compañías despachadas, respuesta «voy al cuartel», «voy directo» o «no puedo» con tiempo estimado, y reporte 0-9 / 0-8 con motivo.
- **Listo cuando:** La central ve cuántos voluntarios van por carro.

#### T-040 · Alarma a pantalla completa y respuesta en un toque

Front · S5 · Hecho

- **Por qué:** Responder a una alarma debe tomar un solo toque, incluso con el teléfono bloqueado.
- **Qué incluye:** Alarma a pantalla completa en Android y notificación con acciones; en iOS, alerta normal hasta tener el permiso de alertas críticas.
- **Listo cuando:** Un voluntario responde en menos de 5 segundos desde que suena.

#### T-041 · Tono de alarma distinto según clave y prioridad

Front · S5 · Hecho

- **Por qué:** Un 10-0 no puede sonar igual que un servicio menor.
- **Qué incluye:** Sonidos distintos según clave y prioridad, configurables por cuerpo.
- **Listo cuando:** Un riesgo vital se distingue solo por el sonido.

#### T-042 · Marcador del cuartel con PIN o QR y capacidad por carro

Backend · S5 · Hecho

- **Por qué:** Saber quién está en el cuartel permite saber qué carros pueden salir.
- **Qué incluye:** Registro de entrada y salida con PIN o QR; quien está en el cuartel queda 0-9; capacidad por carro según maquinistas y dotación.
- **Listo cuando:** Marcar entrada toma menos de 5 segundos y la central lo ve al instante.

#### T-043 · Kiosko del marcador y pantalla de disponibilidad

Front · S5 · Hecho

- **Por qué:** El cuartel y la central ven la disponibilidad sin preguntar por radio.
- **Qué incluye:** Kiosko en una tablet fija y pantalla de TV con en el cuartel, 0-9 fuera, 0-8 y sin reporte, por compañía.
- **Listo cuando:** La pantalla del cuartel se actualiza sola.

#### T-123 · Inicio del voluntario con datos reales (contrato 14)

Front · S5 · Hecho

Mi compañía ahora, mi cuartel y mis emergencias

- **Por qué:** Reemplaza los datos de ejemplo del inicio (T-005) y le da al voluntario una razón para abrir la app fuera de la alarma.
- **Qué incluye:** Mi compañía en este momento, mi cuartel, mis emergencias con el detalle de solo lectura y la bitácora pública sin notas internas, y el teléfono de la central desde la configuración del cuerpo. Push real en Android e iOS con Firebase.
- **Listo cuando:** El inicio muestra solo datos reales del cuerpo y la alarma llega como push en Android e iOS.
- **Depende de:** T-039 y T-040 (alarma).

### M6 · Tablet del carro

#### T-044 · Salida, claves 6-x, regreso y cierre de bitácora

Backend · S6–S7 · Hecho

- **Por qué:** Reemplaza la bitácora en papel del carro.
- **Qué incluye:** Salida en un toque, claves 6-3, 6-9, 6-10, 6-11 y 6-12, eventos de bomba y grifo, regreso con km, horas de bomba, combustible y novedades.
- **Listo cuando:** Un maquinista sin capacitación completa una salida y regreso en una prueba guiada.

#### T-045 · Tablet en modo kiosko con GPS y cola sin señal

Front · S6–S7 · Hecho

- **Por qué:** En el lugar de la emergencia muchas veces no hay señal.
- **Qué incluye:** App nativa en modo kiosko en una tablet Android, GPS en segundo plano y cola local que envía en lote al volver la señal.
- **Listo cuando:** Sin señal no se pierde ningún evento ni se duplica.

#### T-046 · Botón directo a Waze con la ruta

Front · S6 · Hecho

- **Por qué:** Waze es lo que más usan los maquinistas en Chile.
- **Qué incluye:** Botón que abre Waze con la dirección de la emergencia.
- **Listo cuando:** Un toque abre la ruta en Waze.

#### T-124 · QR del carro y asistencia por carro (contrato 15)

Backend · S7 · Hecho

Sumarse a la asistencia con el QR impreso del carro

- **Por qué:** La asistencia a la emergencia alimenta el parte, la hoja de servicios y los premios; tiene que ser rápida y confiable.
- **Qué incluye:** QR firmado e impreso en cada carro: el voluntario se suma a la asistencia solo si hay un despacho activo y está a menos de 200 m. Asistencia por carro o sin carro, que la central y los oficiales pueden agregar o quitar (se marca, nunca se borra). La salida (DEPART) deja fuera a quien no fue. Marcar en el cuartel con QR y botón «Escanear» en el celular.
- **Listo cuando:** Un voluntario se suma a la asistencia escaneando el QR del carro, y el parte muestra la asistencia correcta.
- **Depende de:** T-044 (tablet del carro) y T-042 (marcador).

### M7 y M8 · Oficial y parte

#### T-047 · Subclave confirmada, toma de datos, fotos y firma

Backend · S8 · Hecho

- **Por qué:** Sin estos datos no hay parte.
- **Qué incluye:** Confirmación de la subclave (ej. 10-0-1-2), toma de datos según la clave, fotos y firma del afectado, también sin señal.
- **Listo cuando:** No se puede cerrar la emergencia sin tipo confirmado ni datos mínimos.

#### T-048 · Parte en PDF y cierre final

Backend · S8 · Hecho

- **Por qué:** El parte es el documento oficial del cuerpo y hoy se hace a mano.
- **Qué incluye:** PDF con la insignia del cuerpo generado en segundo plano, firma del oficial y cierre final de la emergencia.
- **Listo cuando:** El parte está listo en menos de 1 minuto después de la firma.

#### T-049 · Celular del oficial: hitos, toma de datos, validar y firmar

Front · S8 · Hecho

- **Por qué:** El oficial a cargo registra y cierra desde su teléfono.
- **Qué incluye:** Hitos con un toque (7-0, 6-7, 6-16), toma de datos, validación de bitácoras y firma del parte.
- **Listo cuando:** Un oficial cierra una emergencia completa desde el celular.

### M9 · Material mayor y reportes

#### T-050 · Hoja de vida del carro y órdenes de mantención

Backend · S9 · Hecho

- **Por qué:** El material mayor se mantiene con datos reales, no con memoria.
- **Qué incluye:** Hoja de vida alimentada por las bitácoras, órdenes de mantención por fallas y vencimientos de documentos.
- **Listo cuando:** Un carro fuera de servicio deja de aparecer como disponible.

#### T-051 · Tiempos clave y exportación de emergencias

Backend · S9 · Hecho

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

#### T-128 · Simulacros en producción (contrato 28)

Backend · S10 · Hecho

Numeración S-n y marca SIMULACRO en todas las pantallas

- **Por qué:** El piloto necesita practicar con el sistema real sin ensuciar las estadísticas ni la numeración de partes.
- **Qué incluye:** Marca «Es simulacro» fija al crear la emergencia o el preaviso, numeración propia por año (S-n), marca SIMULACRO en push y SMS, central, oficial, tablet, celular, búsqueda, parte, informes y hoja de vida del carro, y fuera de las estadísticas.
- **Listo cuando:** Un simulacro 10-15 completo queda marcado en todas las pantallas y no aparece en los informes reales.
- **Depende de:** Sirve a T-054 (capacitación y simulacro).

#### T-054 · Capacitación por perfil y simulacro 10-15

Producto · S10 · En curso

- **Por qué:** Cada perfil usa GERAB distinto.
- **Qué incluye:** Capacitación para centralistas, maquinistas, oficiales y voluntarios, y un simulacro con clave 10-15 que no cuenta en las estadísticas.
- **Listo cuando:** Cada perfil completó su capacitación y el simulacro salió sin bloqueos.

#### T-055 · Marcha blanca de 4 a 6 semanas con métricas

Producto · S10 · Pendiente

- **Por qué:** Se valida en la realidad sin arriesgar la operación.
- **Qué incluye:** 4 a 6 semanas usando GERAB en paralelo al registro actual, midiendo emergencias registradas, tiempos, partes y opinión de los usuarios.
- **Listo cuando:** 100 % de las emergencias registradas y cero fallas críticas en la central.

### M10 · Búsqueda de personas

#### T-104 · Definir quién manda la búsqueda y cómo se coordina con Carabineros y SENAPRED

Producto · S11 · Hecho

Entrevista con el cuerpo piloto

- **Por qué:** Define quién ve qué y quién puede abrir, mover sectores y cerrar la búsqueda dentro del sistema.
- **Qué incluye:** Conversar con el cuerpo piloto cómo se coordinan hoy las búsquedas: quién está a cargo del puesto de mando, qué se entrega a Carabineros o PDI y cómo llegan los voluntarios civiles.
- **Listo cuando:** Queda escrito el flujo de mando de una búsqueda y los roles que participan.

#### T-105 · Tipo de emergencia «búsqueda» y ficha de la persona buscada

Backend · S11 · Hecho

Foto, ropa, edad, condición médica y último punto visto

- **Por qué:** Todos los equipos tienen que buscar a la misma persona con la misma información, y la ficha suele ser lo primero que pide el mando.
- **Qué incluye:** Tabla missing_persons ligada al incidente, con foto (FilesService), descripción, condición médica, perfil (niño, adulto mayor con demencia, excursionista, persona en crisis) y último punto visto con hora. Datos sensibles por permiso y con plazo de borrado al cerrar.
- **Listo cuando:** Se abre una búsqueda con la ficha y los equipos la ven en su celular; los datos médicos solo los ve quien tiene permiso.
- **Depende de:** T-029 (crear emergencia) y T-021 (archivos).

#### T-106 · Puesto de mando y control de personal con QR

Backend · S11 · Hecho

Entrada y salida de cada voluntario en terreno

- **Por qué:** En una búsqueda larga hay que saber en todo momento quién está en terreno, en qué equipo y desde qué hora.
- **Qué incluye:** Puesto de mando ubicado en el mapa y un QR por búsqueda. Cada voluntario registra su entrada y su salida (search_check_ins); el tablero muestra al personal en terreno y sus horas.
- **Listo cuando:** El puesto de mando lista a todos los voluntarios en terreno y nadie queda sin registrar su salida.
- **Depende de:** T-042 (marcador con QR) como base.

#### T-107 · Sectores de búsqueda y asignación de equipos

Backend · S11 · Hecho

Polígonos o grilla, equipos por tipo y estado del sector

- **Por qué:** Dividir el terreno evita que dos equipos busquen el mismo lugar y que queden zonas sin revisar.
- **Qué incluye:** search_sectors (polígono, estado: sin asignar, en búsqueda, cubierto, cubierto con poca confianza, segunda pasada) y search_teams (jefe, integrantes, tipo: a pie, perros, dron, vehículo, acuático). Dibujo a mano o grilla automática.
- **Listo cuando:** El mando dibuja sectores, asigna equipos y cambia el estado de cada sector, y todos lo ven al instante.
- **Depende de:** T-036 (tiempo real) y T-031 (proveedor de mapas).

#### T-108 · Reporte de un toque y alerta de reporte atrasado

Backend · S11 · Hecho

Sin novedad, indicio, necesito apoyo, sector terminado

- **Por qué:** El mando necesita novedades constantes sin que los jefes de equipo pierdan tiempo escribiendo.
- **Qué incluye:** Cada X minutos (configurable) la app le pide un reporte al jefe de equipo, con opción de dictar la novedad. Todo queda en la línea de tiempo como incident_event. Alerta al mando si un equipo se atrasa.
- **Listo cuando:** Los reportes llegan al tablero con hora y autor, y un equipo atrasado aparece marcado.
- **Depende de:** T-033 (bitácora de eventos).

#### T-109 · Indicios con foto, GPS y cadena de custodia

Backend · S11 · Hecho

Huella, prenda, objeto o testimonio, marcados en el mapa

- **Por qué:** Un indicio bien registrado reorienta la búsqueda y puede servir después a Carabineros o a la fiscalía.
- **Qué incluye:** search_clues con tipo, foto, video o audio, ubicación, hora y autor. El archivo no se edita ni se borra y se guarda con su hash. Se registra si el objeto se movió y a quién se entregó.
- **Listo cuando:** Un indicio aparece en el mapa del mando en segundos y su archivo no se puede alterar.
- **Depende de:** T-021 (archivos) y T-022 (URL firmada).

#### T-110 · Pantallas de la búsqueda

Front · S11 · Hecho

Puesto de mando, celular del jefe de equipo y registro de indicio

- **Por qué:** Son las pantallas que usa cada perfil durante la búsqueda.
- **Qué incluye:** Tablero del puesto de mando (mapa, sectores, equipos, reportes, indicios), celular del jefe de equipo (sector, reporte de un toque, indicio) y celular del voluntario (ficha y su equipo). Ver los mockups en el canvas de diseño.
- **Listo cuando:** Un simulacro de búsqueda se hace completo desde las pantallas.
- **Depende de:** T-105 a T-109.

#### T-111 · Hallazgo, aviso restringido y desmovilización segura

Backend · S11 · Hecho

Con vida o fallecida; nadie queda en terreno

- **Por qué:** Un hallazgo fatal no puede llegar a la familia por un mensaje de grupo, y la búsqueda no se cierra con voluntarios aún en terreno.
- **Qué incluye:** Registro del hallazgo con dos flujos (con vida: SAMU y evacuación; fallecida: resguardo y Carabineros, aviso solo a los mandos). Al cerrar, revisar que todos hicieron su salida.
- **Listo cuando:** La búsqueda no se cierra mientras haya alguien en terreno, y el aviso de un hallazgo fatal llega solo a los mandos.
- **Depende de:** T-106.

## Fase 2 · Diferenciadores

14 de 29 hechas.

### Mando y seguridad del bombero

#### T-130 · Configuración del mando: nivel de SCI y equipo del comandante de incidente

Backend · Hecho

Cada cuerpo elige si no usa SCI, está en capacitación o lo usa formalmente, y con qué equipo manda el CI

- **Por qué:** No todos los cuerpos trabajan con el Sistema de Comando de Incidentes y varios se están capacitando; el tablero de mando tiene que acompañar ese proceso en vez de imponer un modelo.
- **Qué incluye:** En la configuración del cuerpo, «Mando en la emergencia»: (1) nivel de SCI: no usa (tareas por unidad, control de personal y transferencia de mando, sin jerga SCI), en capacitación (lo mismo más ayudas y traspaso guiado, organigrama sugerido opcional, y la opción de activar el SCI completo solo en simulacros) o formal (organigrama con divisiones y grupos, oficial de seguridad, reporte inicial y plan por período); (2) equipo del CI: tablet propia en el carro de comandancia, la tablet del primer carro cambia a modo mando al asumir el 7-0, o solo celular (se pueden combinar); (3) carros de comandancia del cuerpo. Se cambia en cualquier momento con tenant-settings:manage, queda en el historial y rige para las emergencias nuevas, no para las abiertas.
- **Listo cuando:** Dos cuerpos de prueba, uno sin SCI y otro con SCI formal, ven el tablero de mando correspondiente; un cuerpo en capacitación practica el SCI completo en un simulacro.
- **Depende de:** T-128 (simulacros); es la base de T-056 a T-059.

#### T-131 · Tablet del puesto de mando: vista propia con ingreso por nombre y PIN

Front · Hecho

Como el marcador (kiosk) y la tablet del carro (unit), pero para el puesto de mando

- **Por qué:** El comandante de incidente necesita una pantalla grande dedicada al mando, que no dependa de su celular y que pueda pasar de mano en mano cuando se transfiere el mando, igual que ya ocurre con el marcador del cuartel y la tablet del carro.
- **Qué incluye:** Nueva vista en modo kiosko para la tablet del puesto de mando, siguiendo el patrón de kiosk y unit: (1) la tablet se empareja una vez al cuerpo o al carro de comandancia con su propio token revocable; (2) el oficial ingresa eligiendo su nombre de la lista y su PIN de servicio (el mismo de Mi perfil, hasServicePin), sin correo ni contraseña; (3) ve las emergencias activas y asume el mando (7-0) desde ella; (4) muestra el tablero de mando y el mapa táctico con lo que corresponda al nivel de SCI del cuerpo (T-130): unidades y tareas, control de personal, control de entrada de ERA, reevaluación, hitos y MAYDAY; (5) al transferir el mando, el oficial que recibe ingresa con su nombre y PIN y la transferencia queda en la bitácora; (6) cierre de sesión por inactividad y al terminar la emergencia; (7) funciona sin señal con la misma cola de eventos de la tablet del carro. Se administra en Administración junto a los marcadores y tablets de carro.
- **Listo cuando:** En un simulacro, la tablet emparejada al carro de comandancia permite ingresar con nombre y PIN, asumir el 7-0, ver el tablero y el mapa táctico, transferir el mando a otro oficial con su PIN y seguir registrando sin señal; revocar la tablet la desconecta al instante.
- **Depende de:** T-130 (configuración del mando y equipo del CI), T-056 (tablero de mando), T-059 (mapa táctico), y el patrón de emparejamiento de T-042 (marcador) y T-044 (tablet del carro).

#### T-056 · Tablero de mando: tareas por unidad, reevaluación y transferencia de mando

Backend · Hecho

- **Por qué:** Ordena el mando en emergencias grandes.
- **Qué incluye:** Tareas por unidad, aviso de reevaluación cada 10 minutos y transferencia de mando registrada. Lo que se muestra depende del nivel de SCI y del equipo del CI que eligió el cuerpo (T-130).
- **Listo cuando:** Mockup «Tablero de mando» validado con comandantes.
- **Depende de:** T-130 (configuración del mando).

#### T-057 · Control de personal y autonomía de equipos de respiración (ERA)

Backend · Hecho

Control de entrada de ERA digital: presión al entrar, tiempo estimado y alertas

- **Por qué:** Saber quién está dentro y cuánto aire le queda salva vidas.
- **Qué incluye:** Control de personal periódico y control de entrada de ERA en tres niveles. (1) Estimación sin equipos extra, que es el punto de partida: quien controla la entrada registra por bombero la presión del cilindro al entrar (por ejemplo 300 bar) y la hora; con la capacidad del cilindro y un consumo promedio, GERAB calcula el aire restante y la hora estimada de salida, y avisa en el punto de regreso y antes de la alarma de baja presión (aviso al bajar del 25 %). El cuerpo configura su catálogo de cilindros (litros y presión de trabajo) y el consumo se ajusta por persona y por tarea con las entradas anteriores. (2) Lecturas por radio: el oficial anota con un toque la presión que le informan y el cálculo se corrige. (3) Telemetría del equipo (MSA, Dräger u otros) solo si el fabricante abre sus datos y el cuerpo tiene esos modelos; va con T-088 (Fase 3). La pantalla dice siempre que la estimación nunca reemplaza la alarma del propio equipo; todo funciona sin señal desde la tablet.
- **Listo cuando:** En un simulacro, el control de entrada registra 4 bomberos con su presión, el tablero muestra la hora estimada de salida de cada uno, el aviso de regreso llega a tiempo y una lectura por radio corrige el cálculo. Procedimiento validado con el cuerpo piloto.
- **Depende de:** T-130 (configuración del mando), T-128 (simulacros) y el catálogo de cilindros en la configuración del cuerpo.

#### T-058 · MAYDAY con envío de equipo de rescate

Front · Hecho

- **Por qué:** Un bombero en peligro necesita ayuda inmediata.
- **Qué incluye:** Botón MAYDAY que alerta al mando y a la central y permite enviar al equipo de rescate.
- **Listo cuando:** Validado en simulacro con el cuerpo piloto.

### Mapa y conocimiento del lugar

#### T-059 · Mapa táctico con capas y marcas compartidas

Front · Hecho

- **Por qué:** El oficial ve y marca el lugar en un mapa compartido.
- **Qué incluye:** Capas de carros, grifos, accesos y cortes, personas vulnerables, otras fuentes de agua y viento, con marcas visibles para todos.
- **Listo cuando:** Las marcas de un oficial aparecen en la central y en las tablets.

#### T-060 · Tarjeta de ataque y pre-planes

Backend · Hecho

- **Por qué:** Llegar sabiendo lo que hoy se descubre en el lugar.
- **Qué incluye:** Ficha del lugar con grifos, accesos, riesgos, planos y planes de emergencia de edificios.
- **Listo cuando:** Requiere cargar primero los datos de cada sector.

#### T-061 · Capa de desfibriladores (DEA)

Backend · Hecho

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

Backend · Hecho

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

Backend · Hecho

- **Por qué:** Carabineros, SAMU o el municipio siguen la emergencia sin llamar a la central.
- **Qué incluye:** Enlace temporal de solo lectura sin datos personales, que vence y se puede revocar.
- **Listo cuando:** Un enlace vencido deja de mostrar información.

### Voluntarios

#### T-068 · Guardia nocturna con cupos y pedido de cobertura

Backend · Hecho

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

Backend · Hecho

- **Por qué:** Cada emergencia deja lecciones y tareas de mejora.
- **Qué incluye:** Tiempos contra la meta, qué funcionó, qué mejorar y tareas con responsable y fecha.
- **Listo cuando:** La revisión se genera sola al cerrar la emergencia.

### Búsqueda de personas en terreno

#### T-112 · Ubicación en segundo plano en la app (prueba temprana)

Front · Pendiente

Permisos de iOS y Android, batería y aviso visible

- **Por qué:** Es lo más riesgoso técnicamente; conviene probarlo antes de prometerlo en una venta.
- **Qué incluye:** Prueba con un plugin de Capacitor de geolocalización en segundo plano: permiso «siempre», aviso visible, envío cada 15 a 30 s, modo ahorro y cola sin señal. Se activa solo entre la entrada y la salida del voluntario.
- **Listo cuando:** Dos horas en terreno con la pantalla apagada sin perder posiciones, en iOS y Android.

#### T-113 · Posiciones en tiempo real y rastros de los voluntarios

Backend · En curso

PostGIS, tabla de solo inserción y plazo de borrado

- **Por qué:** Ver dónde está cada voluntario y por dónde pasó es la base de la seguridad y de la cobertura.
- **Qué incluye:** Tabla responder_positions (solo inserción, envío en lote, PostGIS en Neon), difusión por WebSocket con frecuencia limitada y borrado automático después del plazo definido.
- **Listo cuando:** El mando ve a todos los voluntarios moviéndose y sus rastros, sin retraso perceptible.
- **Depende de:** T-112 y T-036.

#### T-114 · Cobertura por sector y mapa de calor

Backend · Pendiente

Cuánto se recorrió de cada sector

- **Por qué:** Muestra de un vistazo lo que falta buscar.
- **Qué incluye:** Cálculo de cobertura a partir de los rastros más la evaluación del jefe de equipo; mapa de calor en el tablero.
- **Listo cuando:** Cada sector muestra su porcentaje de cobertura y el mapa de calor se actualiza solo.
- **Depende de:** T-113.

#### T-115 · Alerta de inmovilidad, aviso al salir del sector y SOS

Backend · Pendiente

Seguridad del voluntario en terreno

- **Por qué:** En una quebrada o de noche, un voluntario accidentado puede pasar inadvertido.
- **Qué incluye:** Si un voluntario no se mueve en X minutos, se le pregunta si está bien y, sin respuesta, se avisa al jefe de equipo. Aviso al salir del sector asignado. Botón SOS con ubicación.
- **Listo cuando:** Las tres alertas llegan al mando y al jefe de equipo en menos de 30 s.
- **Depende de:** T-113 y T-038 (notificaciones).

#### T-116 · Informe de la búsqueda con mapa, cronología y GPX

Backend · Hecho

Para el cuerpo, Carabineros o la fiscalía

- **Por qué:** La búsqueda tiene que quedar documentada igual que cualquier emergencia.
- **Qué incluye:** PDF con mapa de cobertura, cronología, personal, horas-hombre e indicios; exportación de rastros en GPX.
- **Listo cuando:** El informe se genera al cerrar sin escribir nada a mano.
- **Depende de:** T-048 (parte en PDF) y T-113.

#### T-117 · Relevos, horas en terreno y voluntarios civiles

Backend · Hecho

Búsquedas de varios días

- **Por qué:** En búsquedas largas el cansancio es un riesgo, y siempre llegan vecinos a ayudar.
- **Qué incluye:** Turnos con horario y alerta por exceso de horas. Registro de voluntarios civiles con QR de acceso limitado, siempre bajo un jefe de equipo y sin ver la ficha completa.
- **Listo cuando:** El mando ve quién debe ser relevado, y un civil registrado aparece en su equipo.
- **Depende de:** T-106.

### Incendios forestales

#### T-134 · Modo forestal en la emergencia (contrato 52)

Backend · Pendiente

Viento automático, LACES, perímetro en el tiempo, evacuación por zonas y catastro de fuentes de agua

- **Por qué:** Un forestal dura horas o días y avanza con el viento; el cambio de viento es la principal causa de atrapamientos. Es lo que más protege vidas y casi todo va sobre el mapa táctico que ya existe.
- **Qué incluye:** (1) Viento automático desde un servicio del clima, con aviso de cambio a todos los equipos («El viento rotó al NO y subió a 35 km/h»). (2) Protocolo LACES por sector: vigías, comunicaciones, rutas de escape y zonas seguras marcadas en el mapa; advertencia si un sector no las tiene y aviso a cada equipo si el frente se acerca a su ruta. (3) Perímetro con cabeza, flancos y cola dibujado cada cierto tiempo, con su crecimiento, hectáreas calculadas solas y líneas de control (cortafuego, línea húmeda, por construir) con autor y hora; proyección simple del avance según el viento, solo como apoyo. (4) Evacuación por zonas (por evacuar, en curso, evacuada), personas que se niegan a salir y puntos de encuentro, compartida con Carabineros y SENAPRED por el enlace de solo lectura. (5) Catastro permanente de fuentes de agua, como los grifos: tranques, piscinas, estanques y canales con volumen, acceso para cisterna y si sirve para carga de helicóptero. (6) Medios aéreos: pasadas y descargas en la bitácora y zona de no ingreso al descargar. Las marcas forestales pueden ir más allá del límite de 10 km del mapa táctico.
- **Listo cuando:** En un simulacro 10-2, el mando dibuja el perímetro dos veces y ve las hectáreas, cada sector tiene ruta de escape y zona segura, un cambio de viento avisa a todos los equipos en menos de 30 s y la evacuación de una zona se ve desde el enlace de Carabineros.
- **Depende de:** T-059 (mapa táctico), T-067 (enlace para instituciones), T-122 (especialidades) y T-130 (configuración del mando).

#### T-135 · Fuerza de tarea, relevos y apoyos externos (contrato 53)

Backend · Pendiente

Unidades por sector, relevos de 12 horas y cuerpos de apoyo y CONAF sin cuenta en GERAB

- **Por qué:** En un incendio largo llegan carros y brigadas de otros cuerpos y de CONAF, y es fácil perder la cuenta de quién está en terreno, desde cuándo y en qué sector.
- **Qué incluye:** (1) Fuerza de tarea por sector: carros y brigadas asignados, jefe del sector, tareas y avance, llevando el tablero de mando (pensado para un solo lugar) a varios sectores. (2) Relevos y descanso: horas en terreno por voluntario con aviso de fatiga (12 horas por defecto, configurable por cuerpo), turnos y sector de rehabilitación e hidratación; lleva a los forestales lo que T-117 hace en búsquedas. (3) Apoyos externos: unidades de otros cuerpos, CONAF o brigadas municipales con su sigla y su jefe, que entran al tablero y al control de personal con un código o enlace, sin cuenta en GERAB; registro de llegada al área de espera, asignación y retiro. (4) Quién puede ir: aviso si un voluntario no tiene curso forestal vigente o su EPP forestal está vencido.
- **Listo cuando:** En un simulacro con dos sectores y una unidad externa, el mando ve quién está en cada sector, la unidad externa aparece en el control de personal sin cuenta, y el sistema avisa a las 12 horas de terreno.
- **Depende de:** T-134 (modo forestal), T-056 (tablero de mando), T-057 (control de personal), T-117 (relevos), T-076 (cursos) y T-078 (inventario).

#### T-136 · Logística forestal con responsable configurable por cuerpo (contrato 54)

Backend · Pendiente

Panel del jefe de logística: agua, alimentación, combustible, material y donaciones

- **Por qué:** La logística decide cuánto aguanta la gente en terreno, y cada administración la reparte distinto: en unos lugares la alimentación y el combustible los pone el cuerpo, en otros el municipio o ambos.
- **Qué incluye:** (1) Configuración por cuerpo en «Mando en la emergencia»: para alimentación, hidratación, combustible y agua, quién la gestiona (el cuerpo, el municipio o mixto). Si es el municipio, GERAB solo registra lo que llega y lo que se consume; si es el cuerpo, gestiona pedidos y entregas. Se cambia en cualquier momento, con historial, y rige para las emergencias nuevas. (2) Panel del jefe de logística, separado del de operaciones, como manda el SCI. (3) Ciclo de agua: puntos de carga activos, cisternas asignadas, tiempo de cada vuelta, cola en el punto de carga, litros por hora y aviso si faltan cisternas. (4) Alimentación e hidratación por turno, entregas registradas con QR y aviso si un equipo lleva demasiadas horas sin comer ni beber. (5) Combustible de carros, motobombas y motosierras, que va a la hoja de vida del carro y a la rendición. (6) Herramientas forestales, mangueras y EPP perdidos o dañados, descontados del inventario. (7) Donaciones de la comunidad: qué llegó, dónde se guardó y a quién se entregó, con centro de acopio. (8) Tareas de logística para voluntarios que no van al fuego (cocina, acopio, conducción de cisternas, registro), que se toman desde el celular.
- **Listo cuando:** Un cuerpo con logística propia y otro con logística municipal ven cada uno su versión del panel; en un simulacro se registran dos ciclos de cisterna, una entrega de raciones por QR y una carga de combustible que aparece en la hoja de vida del carro.
- **Depende de:** T-134 (modo forestal), T-130 (configuración del mando), T-078 (inventario), T-050 (hoja de vida del carro) y T-077 (tesorería).

#### T-137 · Prealerta por riesgo diario y focos satelitales (contrato 55)

Backend · Pendiente

Regla 30-30-30, guardia preventiva y focos de calor NASA FIRMS

- **Por qué:** Anticipar el incendio vale más que cualquier respuesta: un día de riesgo alto o un foco de calor cerca de una población son motivos para prepararse antes del primer llamado.
- **Qué incluye:** (1) Riesgo del día por comuna desde un servicio del clima, con la regla 30-30-30 (más de 30 °C, menos de 30 % de humedad, viento sobre 30 km/h): aviso a la comandancia, sugerencia de guardia preventiva y de más dotación mínima en las compañías forestales, y pedido de disponibilidad para el día siguiente. (2) Focos de calor satelitales cerca de la interfaz bosque-ciudad con prealerta en la central (absorbe T-081). (3) Zonas de interfaz como capa permanente: poblaciones en riesgo, rutas de evacuación, puntos de encuentro y pre-plan por sector (accesos para carros pesados, portones con llave, contactos de parceleros), como la ficha del lugar pero para un área.
- **Listo cuando:** Un día que cumple la regla 30-30-30 genera el aviso y la sugerencia de guardia, y un foco de calor a menos de la distancia configurada de una zona de interfaz crea una prealerta en la central.
- **Depende de:** T-134 (modo forestal), T-060 (ficha del lugar) y T-081 (focos de calor).

#### T-138 · Después del incendio: daños, informe y costos (contrato 56)

Backend · Pendiente

Catastro de daños, informe con costos, exposición de los voluntarios y revisión forestal

- **Por qué:** El incendio no termina con el 6-7: hay que mostrar los daños, pedir reembolso, rendir y cuidar la salud de quienes estuvieron en terreno.
- **Qué incluye:** (1) Catastro de daños: viviendas protegidas, afectadas o destruidas con foto y GPS, para SENAPRED y la municipalidad. (2) Informe del incendio: superficie y avance en el mapa, duración, carros y horas por carro, horas de voluntario, agua y combustible usados, material perdido y costos, conectado con la tesorería para reembolso y rendición. (3) Salud: registro de la exposición al humo de cada voluntario y aviso de lesiones, usando el reporte de equipo contaminado del inventario. (4) Revisión post-emergencia con preguntas forestales: cambio de viento, rutas de escape, abastecimiento de agua, logística y coordinación con CONAF.
- **Listo cuando:** Al cerrar un simulacro forestal, el informe sale con el mapa, las hectáreas, las horas y los costos, y la revisión trae las preguntas forestales.
- **Depende de:** T-134 a T-136, T-071 (revisión post-emergencia), T-077 (tesorería) y T-078 (inventario).

## Fase 3 · Administración e inteligencia

7 de 22 hechas.

### Directorio

#### T-072 · Citaciones y mensajería

Backend · Hecho

- **Por qué:** Reemplaza las citaciones por WhatsApp y papel.
- **Qué incluye:** Redacción, destinatarios por segmento, canales, recordatorios y seguimiento con quórum.
- **Listo cuando:** Mockup «Citaciones» validado con el directorio.

#### T-073 · Cargos completos y subrogancias

Backend · Hecho

- **Por qué:** El directorio cambia y hay subrogancias todo el año.
- **Qué incluye:** Gestión completa de cargos, ocupantes, historial y subrogancias.
- **Listo cuando:** Mockup «Cargos y permisos» validado.

#### T-074 · Actas y seguimiento de acuerdos

Backend · Hecho

- **Por qué:** Los acuerdos se pierden entre sesiones.
- **Qué incluye:** Actas de sesión y seguimiento de acuerdos con responsable y fecha.
- **Listo cuando:** Primera acta generada en GERAB.

#### T-075 · Asistencia y premios automáticos

Backend · Hecho

- **Por qué:** La asistencia define premios y se cuenta a mano.
- **Qué incluye:** Asistencia calculada desde emergencias, academias y guardias, y premios por antigüedad y asistencia.
- **Listo cuando:** La hoja de servicios del voluntario se completa sola.

#### T-076 · Cursos y certificaciones

Backend · Hecho

- **Por qué:** Habilitaciones y especialidades dependen de cursos vigentes.
- **Qué incluye:** Registro de cursos y certificaciones con vencimientos y avisos.
- **Listo cuando:** Los cursos vencidos generan aviso.

#### T-133 · Plataforma de estudio de los cursos (contrato 49)

Backend · Hecho

Lecciones, versiones, asignaciones y la evaluación que registra el curso

- **Por qué:** Los voluntarios estudian con apuntes sueltos y el registro del curso se hace a mano; con el material y la evaluación en GERAB, el curso aprobado queda registrado solo.
- **Qué incluye:** Amplía T-076: lecciones con versiones y adjuntos con URL firmada, asignación de cursos a voluntarios o compañías, avance en «Mis cursos» del celular y una evaluación que, al aprobarse, registra el curso y su vencimiento.
- **Listo cuando:** Un voluntario estudia un curso asignado desde el celular, aprueba la evaluación y el curso aparece registrado con su vencimiento.
- **Depende de:** T-076 (cursos y certificaciones).

#### T-077 · Tesorería y rendiciones

Backend · En curso

- **Por qué:** Las cuotas y rendiciones de subvenciones se llevan en planillas.
- **Qué incluye:** Tesorería de cuerpo y compañías, cuotas y rendiciones.
- **Listo cuando:** Primera rendición generada en GERAB.

#### T-078 · Inventario y prendas de cargo (EPP)

Backend · Hecho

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

### Búsqueda de personas avanzada

#### T-118 · Radios LoRa (Meshtastic) para ubicación sin red celular

Infra · Pendiente

Quebradas y cerros sin señal

- **Por qué:** Muchas búsquedas ocurren justo donde no hay señal.
- **Qué incluye:** Radios LoRa que comparten posición y mensajes cortos entre los equipos y un nodo en el puesto de mando conectado a GERAB.
- **Listo cuando:** Un equipo sin señal celular aparece en el mapa del mando.

#### T-119 · Sugerencia de dónde buscar según perfil y terreno

Backend · Pendiente

Círculos de probabilidad y siguiente sector

- **Por qué:** Ayuda a un mando con menos experiencia a priorizar sectores.
- **Qué incluye:** Cruza el perfil de la persona, el último punto visto, el terreno (quebradas, ríos, caminos) y la cobertura para proponer el siguiente sector.
- **Listo cuando:** El mando recibe una sugerencia que puede aceptar o descartar.

#### T-120 · Drones: material aéreo asociado a cada sector

Backend · Pendiente

Video y fotos por sector cubierto

- **Por qué:** Un dron cubre en minutos lo que a pie toma horas.
- **Qué incluye:** Equipo tipo dron con su sector, subida de video y fotos y, más adelante, la telemetría del vuelo.
- **Listo cuando:** El material aéreo queda en el sector y en el informe.

#### T-121 · Búsqueda conjunta entre cuerpos y vista para la familia

Backend · Pendiente

Varios cuerpos en la misma operación

- **Por qué:** Las búsquedas grandes juntan varios cuerpos, y la familia necesita saber que se está buscando.
- **Qué incluye:** Cuerpos invitados con sus equipos en la misma búsqueda. Vista para la familia con un estado mínimo, sin mapa ni indicios.
- **Listo cuando:** Dos cuerpos trabajan en la misma búsqueda y la familia ve el estado.
- **Depende de:** T-066 (apoyo entre cuerpos).

## Transversal · Producto, comercial y legal

2 de 10 hechas.

### Comercial

#### T-089 · Presentación comercial con la demo

Comercial · Pendiente

- **Por qué:** Es lo que se muestra a comandantes y directorios.
- **Qué incluye:** Presentación con la demo de punta a punta, la central, el mando y el radar de riesgos.
- **Listo cuando:** Presentación lista y probada.

#### T-129 · Landing comercial en gerab.cl

Front · Hecho

Secciones, efectos al bajar, menú móvil y prerender

- **Por qué:** Es la cara de GERAB frente a los cuerpos y el canal para pedir ser piloto.
- **Qué incluye:** Landing con Tailwind y los tokens de la marca: el problema, cómo funciona, módulos, claves, capacidad real, hoja de ruta, seguridad, precio por cuerpo, preguntas y contacto; enlace «Ingresar» a app.gerab.cl.
- **Listo cuando:** Publicada en gerab.cl con la hoja de ruta al día.
- **Depende de:** T-096 (dominio gerab.cl).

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
