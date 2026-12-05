# Marca GERAB v1.0 · reglas para la interfaz

Resumen del manual oficial (`marca/GERAB-Manual-de-marca-v1.0.pdf`) aplicado a la app. Ante cualquier duda, manda el PDF.

## Atributos

Confiable (se usa en momentos críticos), operativa (clara y fácil de leer bajo presión) y cercana (hecha en Chile, con el lenguaje y las claves del bombero).

## Logos: qué archivo usar en cada lugar

Copia los archivos de `marca/logos/` a `src/assets/brand/`. Nunca redibujes, deformes, rotes, recolores, ni agregues sombras, brillos, transparencias o efecto vidrio. No reescribas «GERAB» con otra fuente.

| Lugar | Archivo | Tamaño mínimo en pantalla |
| --- | --- | --- |
| Encabezado de la central de alarmas (fondo carbón) | `gerab-tablero-oscuro.svg` («GERAB · Siempre 0-9») junto al nombre e insignia del cuerpo | 120 px de ancho |
| Encabezado de administración (fondo claro) | `gerab-tablero-claro.svg` | 120 px de ancho |
| Pantalla de bienvenida o ingreso sobre rojo | `gerab-vertical-blanco.svg` (o `gerab-horizontal-blanco.svg`) | Vertical 80 px · horizontal 140 px (240 px con eslogan) |
| Fondo claro con espacio | `gerab-horizontal-color.svg` | 140 px (240 px con eslogan) |
| Fondo carbón con espacio | `gerab-horizontal-negativo.svg` | 140 px (240 px con eslogan) |
| Espacio reducido dentro de la app (encabezado del celular, tablet) | `gerab-simbolo-color.svg` (las dos llamas) | 20 px de alto |
| Ícono de la app, favicon, avatar, notificaciones | `gerab-icono-rojo.svg`; `gerab-icono-carbon.svg` en modo noche y sobre rojo | 16 px |

- Área de resguardo: un cuarto de la altura del símbolo alrededor del logo, sin texto ni bordes.
- El ícono («G» con franja amarillo/plata/amarillo) es solo ícono de app, favicon o avatar: no se usa como logo en encabezados. No se le agrega texto ni se cambia el orden de la franja.
- La versión color no va sobre fondos de bajo contraste.

## Color

| Color | HEX | Uso |
| --- | --- | --- |
| Rojo bombero | #B3161B | Emergencia en curso, acción principal |
| Amarillo reflectante | #F2B705 | Acento: alarma, «Voy en camino», etiqueta ALARMA. Nunca bloques grandes de texto ni texto sobre fondo claro |
| Carbón | #161616 | Texto principal, fondo del modo noche (central y tablets) |
| Hueso | #F4F1EA | Fondo del modo claro |
| Gris texto | #4A4A4A | Textos secundarios en modo claro |
| Crema | #FFF5DC | Solo la llama interior del logo. No se usa en la interfaz |
| Plata | #D9D9D9 | Solo la franja del ícono. No se usa en la interfaz |

Proporción de uso: hueso y blanco 50 %, carbón 30 %, rojo 15 %, amarillo 5 %. Los colores de estado (disponible, en ruta, pendiente) están en `tokens.md` y solo comunican estado.

## Tipografía

| Familia | Rol | Pesos permitidos |
| --- | --- | --- |
| Big Shoulders | Títulos, claves de emergencia, cifras grandes | Bold (títulos y cifras), Regular (subtítulos) |
| Work Sans | Todo el texto de interfaz | Regular, Bold, Italic |
| IBM Plex Mono | Horas, claves radiales, identificación de carros, números de parte | Regular |

- Big Shoulders siempre en mayúsculas o tipo oración, nunca en textos largos.
- Las tres son libres (SIL OFL). Se empaquetan en la app; no se cargan desde internet.
- En Office sin las fuentes: Arial Narrow Bold para títulos y Arial para textos.

## Voz

Directa (frases cortas, verbos claros), precisa (claves y términos bien escritos) y respetuosa (jerarquía del cuerpo y carácter voluntario).

| Así sí | Así no |
| --- | --- |
| «B-1 en 6-3. Hora 15:09.» | «¡Genial! Tu carro ya llegó al lugar 🚒» |
| «Despacho enviado a 3 compañías.» | «Hemos procedido a efectuar el envío del despacho.» |
| «No hay conexión. Los datos se guardan y se enviarán al recuperarla.» | «Error 503: Service unavailable.» |

En la interfaz operativa: sin emojis, sin signos de exclamación y sin lenguaje promocional. El eslogan se escribe «Siempre 0-9» (con guion, sin espacios entre los números).

## Convivencia con la marca del cuerpo

- GERAB es la herramienta; la institución es el cuerpo. En todo lo que el cuerpo usa o emite, su identidad va primero.
- Partes, reportes y certificados: encabezado con insignia y nombre del cuerpo; GERAB solo al pie como «Generado con GERAB», en gris y pequeño.
- Interfaz de la central: nombre e insignia del cuerpo acompañan al logo «Siempre 0-9». «Operado con GERAB» es opcional.
- GERAB no usa la cruz de Malta ni otros símbolos institucionales de bomberos.

## Efecto vidrio

Solo en la web comercial (`projects/landing`) y nunca sobre el logo. La central de alarmas usa fondo carbón, alto contraste y sin transparencias.

## Identidad por ambiente (Anexo A)

Fuente: `marca/ambientes/GERAB-Anexo-A-Ambientes.pdf`, con sus íconos en `marca/ambientes/logos/`. Una prueba nunca debe parecer una emergencia real: develop y local se reconocen en un segundo, no solo por el color (también por la franja de peligro y el texto «DEV» o «LOCAL»), y **producción no cambia**: es la identidad de este manual.

| | Producción | Develop | Local |
| --- | --- | --- | --- |
| Para qué | Uso real de los cuerpos | Pruebas del equipo y demostraciones | Computador de cada desarrollador |
| Ícono | `gerab-icono-rojo` | `gerab-icono-develop` (64 px o menos: `-simple`) | el de develop |
| Favicon | `favicon.ico` | `favicon-develop.ico` | el de develop |
| Título de la pestaña | `GERAB · …` | `[DEV] GERAB · …` | `[LOCAL] GERAB · …` |
| theme-color | #B3161B | #1F5FA6 (azul develop) | #1F5FA6 |
| Banda de ambiente | no existe | «AMBIENTE DEVELOP · DATOS DE PRUEBA» (teléfono: «DEVELOP») | «AMBIENTE LOCAL · DATOS DE PRUEBA» (teléfono: «LOCAL») |
| Nombre bajo el ícono (app nativa) | GERAB | GERAB DEV | GERAB LOCAL |

- El azul develop (`--color-env-develop`, #1F5FA6) no es de la paleta de marca: solo identifica develop y local, y no se imprime.
- **Banda de ambiente** (`app-environment-band`): siempre visible, en todas las pantallas, sin botón para cerrarla; arriba de todo (bajo la barra de estado en el teléfono), 20 px en el teléfono y 24 px desde `md`, en carbón sobre diagonales amarillas (`bg-hazard`).
- Todo sale de un solo valor, `environment.name` (`'local' | 'develop' | 'production'`) en `src/environments`, para que banda, favicon, título y theme-color nunca queden desalineados. Lo aplica `applyEnvironmentIdentity` (`src/app/core/services/environment-identity`) antes de que arranque Angular.
- **Pendiente fuera de la web:** app nativa con nombre «GERAB DEV», identificador `cl.gerab.app.dev` e íconos develop (flavor de Android y esquema de iOS); en el backend, el prefijo «[DEV]» en push, correos y SMS, el remitente «GERAB DEV», la marca de agua «DOCUMENTO DE PRUEBA · SIN VALIDEZ» con el pie «Generado con GERAB · DEVELOP» en los PDF, y una lista de destinatarios permitidos para que develop nunca avise a voluntarios reales.
