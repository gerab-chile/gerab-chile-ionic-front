# Diseño de GERAB

Esta carpeta es la fuente de verdad del diseño de la app. Claude y el equipo la usan para construir y revisar cualquier pantalla.

| Archivo o carpeta | Qué contiene | Cuándo leerlo |
| --- | --- | --- |
| `marca.md` | Reglas de marca resumidas del manual: logos, color, tipografía, voz y convivencia con el cuerpo | Siempre que una pantalla muestre logo, color o texto |
| `marca/` | Manual oficial en PDF, logos en SVG y PNG, fuentes TTF con su licencia | Para copiar los archivos originales al proyecto |
| `marca/ambientes/` | Anexo A del manual: identidad por ambiente (develop y local) e íconos develop | Al tocar el favicon, el título, los íconos o lo que distingue develop de producción |
| `tokens.md` | Tokens de diseño y el bloque listo para `src/styles.css` (Tailwind 4) | Al tocar estilos, temas o crear componentes |
| `componentes.md` | Inventario de atomic design (átomos, moléculas, organismos, plantillas) y reglas por nivel | Antes de crear o modificar algo en `src/ui` |
| `pantallas.md` | Índice de mockups: qué pantalla es, para quién y qué plantilla usa | Antes de construir una pantalla |
| `pantallas/` | Mockups en JPEG (celular iOS y Android, tablet, escritorio, ingreso y lienzo de la central) | Referencia visual |
| `mockups-html/` | Código HTML de los mockups (abre en el navegador) | Para medir valores exactos: espaciados, tamaños, colores |

## Prioridad

1. Manual de marca (`marca/GERAB-Manual-de-marca-v1.0.pdf`).
2. Estos documentos (`marca.md`, `tokens.md`, `componentes.md`).
3. Los mockups (`pantallas/`, `mockups-html/`).
4. El código existente.

Si dos fuentes se contradicen, manda la de mayor prioridad y se corrige la otra.

## Cómo se usa al construir una pantalla

1. Ubica la pantalla en `pantallas.md` y abre su JPEG.
2. Identifica la plantilla y los organismos que usa (`componentes.md`).
3. Reutiliza lo que ya existe en `src/ui`; crea solo lo que falte, del nivel más bajo al más alto.
4. Usa solo tokens (`tokens.md`). Si un valor no existe, agrégalo como token primero.
5. Compara el resultado con el mockup en claro y noche, y en iOS y Android cuando aplique.

## Sobre los mockups HTML

Los archivos de `mockups-html/` son referencia visual, no código de producción: están armados con plantillas de JavaScript para generar imágenes. Úsalos para medir y copiar el diseño, y construye los componentes Angular limpios en `src/ui`.

Para verlos: abre `mockups-html/app.html?p=ios&s=home` en el navegador. Parámetros:

- `app.html` (celular): `p` = `ios` | `android`; `s` = `lock`, `alerta`, `home`, `camino`, `sheet`, `oficial`, `bienvenida`, `login`, `codigo`, `perfil`, `permisos`, `prueba`.
- `tablet.html`: `s` = `alarma`, `ruta`, `lugar`, `regreso`, `mando`, `personal`.
- `desktop.html`: `s` = `central`, `nueva`, `reposo`, `material`.
- `onboarding.html`: `s` = `t-vincular`, `t-revision`, `t-maquinista`, `d-login`, `d-2fa`, `d-wizard`, `d-turno`.
