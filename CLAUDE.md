# GERAB · Instrucciones para Claude

## Idioma (obligatorio)

**Al usuario se le habla siempre en español**, en todos los mensajes, sin excepción: respuestas, resúmenes, tablas, preguntas y reportes. El código, los comandos y los nombres técnicos pueden ir en inglés; la prosa, nunca.

## Diseño e interfaz (obligatorio)

Toda la interfaz de este repo (app `main` en `src/` y librería `src/ui/`) sigue el diseño entregado por el equipo de GERAB. **No inventes estilos**: replica lo que está en `docs/diseno/`.

Antes de crear o modificar cualquier pantalla, componente o estilo:

1. Lee `docs/diseno/README.md` (índice y reglas) y la parte que corresponda:
   - Marca (logos, color, tipografía, voz): `docs/diseno/marca.md` y el manual oficial `docs/diseno/marca/GERAB-Manual-de-marca-v1.0.pdf`.
   - Tokens (Tailwind 4): `docs/diseno/tokens.md`. Viven en `src/theme/tokens.css`, compartido por la app (`src/styles.css`) y la landing.
   - Componentes por nivel de atomic design: `docs/diseno/componentes.md`.
   - Pantallas de referencia (JPEG) y su código HTML: `docs/diseno/pantallas.md`, `docs/diseno/pantallas/` y `docs/diseno/mockups-html/`.
2. Mira el mockup de la pantalla que vas a construir y replícalo: distribución, jerarquía, textos, colores y tamaños.
3. Si algo no está en los mockups, compónlo con piezas existentes de `src/ui` y con los tokens. Si hace falta una pieza o un token nuevo, créalo siguiendo `docs/diseno/componentes.md` y dilo en tu respuesta.

Orden de prioridad cuando haya contradicción: **manual de marca > `docs/diseno/*.md` > mockups > código existente**. Si el código existente contradice el diseño, se corrige el código.

### Reglas que no se rompen

- **Logos:** usa solo los archivos originales de `docs/diseno/marca/logos/` (copiados a `src/assets/brand/`). Nunca redibujes el logo ni escribas «GERAB» con una fuente para imitarlo. El ícono de la app («G» con franja) es solo ícono de app, favicon o avatar.
- **Color:** solo tokens (`bg-primary`, `text-muted-foreground`, `bg-alarm`…). Prohibido usar la paleta por defecto de Tailwind (`green-500`, `violet-500`, `gray-600`…) y valores arbitrarios (`bg-[#B3161B]`, `gap-[14px]`). Si falta un valor, se agrega como token.
- **Tipografía:** Big Shoulders (títulos y cifras grandes, Bold; subtítulos, Regular), Work Sans (todo el texto, Regular/Bold/Italic) e IBM Plex Mono (horas, claves radiales, carros y números de parte, Regular). Fuentes empaquetadas en `src/assets/fonts/`, nunca desde un CDN.
- **Sin glassmorphism** en la app: ni `glass`, ni `backdrop-filter`, ni transparencias decorativas. Solo se permite en la landing (`projects/landing`) y nunca sobre el logo.
- **Modos:** claro (celular y administración) y noche (= clase `.dark`: central de alarmas y tablets). Plataforma por las clases de Ionic `.ios` / `.md` en `<html>`; no se duplican componentes por plataforma.
- **Atomic design:** `src/ui/{atoms,molecules,organisms,templates}`. Las clases de Tailwind viven dentro de `src/ui`; las páginas en `src/app/modules` componen piezas y casi no llevan clases. Prefijo `app-`. Componentes standalone, `input()`/`output()` con signals y `ChangeDetectionStrategy.OnPush`.
- **Ionic:** sus componentes se envuelven en `src/ui`; los módulos no usan `ion-*` directo.
- **Íconos:** un solo set de trazo (Lucide), empaquetado. No uses Material Icons desde Google ni emojis.
- **Voz:** frases cortas, claves bien escritas («0-9», «10-0», «B-2»), sin emojis ni signos de exclamación en la interfaz operativa. Errores en lenguaje humano («No hay conexión. Los datos se guardan y se enviarán al recuperarla.»).
- **El cuerpo primero:** en la central se muestran el nombre e insignia del cuerpo junto al logo «Siempre 0-9». En partes y documentos manda la identidad del cuerpo; GERAB solo como «Generado con GERAB» al pie.
- **Mínimo de toques:** al abrir una hoja o un modal, el campo que se va a escribir queda listo (con el valor sugerido seleccionado), Enter o «Listo» registra la acción principal, y cada campo pide el teclado que corresponde (`inputmode`, `enterkeyhint`). `app-form-sheet` lo hace por defecto; en terreno cada toque cuenta.
- **Accesibilidad:** contraste mínimo 4,5:1 (3:1 en texto de 24 px o más), áreas táctiles de 44 px (iOS) y 48 px (Android/web), botones reales con etiqueta, estados nunca solo por color.

Al terminar un cambio de interfaz, compara tu resultado con el mockup correspondiente y menciona cualquier diferencia que hayas dejado a propósito.

## Ramas

- Una rama por tarea, creada desde `develop`: `feat/T-###-<tema>` (por ejemplo `feat/T-101-tenant-setup`; `fix/` para correcciones).
- La rama se une a `develop` para probar (despliega el ambiente develop). A `master` solo llega lo que ya se probó en `develop`.
- Nunca se trabaja ni se hace push directo a `master` (despliega production).
- Nada se sube sin haberlo probado antes en local.
