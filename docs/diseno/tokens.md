# Tokens de diseño

Los tokens son la única fuente de valores visuales. Se definen como variables CSS en `src/theme/tokens.css` (lo importan `src/styles.css` y la landing) y Tailwind 4 los expone como clases (`bg-primary`, `text-muted-foreground`, `rounded-card`, `font-display`). Se mantienen los nombres que ya usa el repo (estilo shadcn) y se agregan los que pide el diseño.

## Ejes

| Eje | Cómo se activa | Valores |
| --- | --- | --- |
| Modo | Clase en `<html>` (ya lo hace `ThemeService`) | sin clase = claro (celular, administración) · `.dark` = noche (central de alarmas, tablets) |
| Plataforma | Clase de Ionic en `<html>` | `.ios` · `.md` (Android y web) |
| Color de marca | `data-theme` (ya existe) | `base` = GERAB |

La central y las tablets deben forzar `.dark` (no dependen de la preferencia del sistema). El celular sigue la preferencia del usuario, con claro por defecto.

## Colores

| Token | Clase | Claro | Noche (`.dark`) | Uso |
| --- | --- | --- | --- | --- |
| `--background` | `bg-background` | #F4F1EA | #161616 | Fondo de pantalla |
| `--foreground` | `text-foreground` | #161616 | #F4F1EA | Texto principal |
| `--card` | `bg-card` | #FFFFFF | #201F1D | Tarjetas |
| `--card-foreground` | `text-card-foreground` | #161616 | #F4F1EA | Texto en tarjetas |
| `--muted` | `bg-muted` | #ECE6DA | #2A2826 | Botón tonal, cuadro de ícono, campos sobre tarjeta |
| `--muted-foreground` | `text-muted-foreground` | #4A4A4A | #B9B2A6 | Texto secundario |
| `--border` | `border-border` | #E3DED3 | #3A3733 | Bordes y separadores |
| `--primary` | `bg-primary` | #B3161B | #B3161B | Acción principal, emergencia en curso |
| `--primary-foreground` | `text-primary-foreground` | #FFFFFF | #FFFFFF | Texto sobre rojo |
| `--primary-muted` | `bg-primary-muted` | #F6DEDB | #3A1A18 | Selección, píldora activa |
| `--primary-muted-foreground` | `text-primary-muted-foreground` | #8E1116 | #FF6A5C | Texto sobre `primary-muted` |
| `--primary-line` | `text-primary-line` | #C42A2C | #C42A2C | Calles del mapa de despacho sobre el panel rojo (`app-dispatch-map`). Token agregado |
| `--primary-line-strong` | `text-primary-line-strong` | #DE5A55 | #DE5A55 | Rutas, cuarteles y ondas del mapa de despacho. Token agregado |
| `--accent` | `text-accent` | #B3161B | #FF6A5C | Rojo para texto e íconos (enlaces, claves de emergencia sobre carbón) |
| `--alarm` | `bg-alarm` | #F2B705 | #F2B705 | «Voy en camino», etiqueta ALARMA (solo fondo, nunca texto sobre claro) |
| `--alarm-foreground` | `text-alarm-foreground` | #161616 | #161616 | Texto sobre amarillo |
| `--success` | `text-success` | #1C7A45 | #4CC27E | 0-9, en el cuartel, hito cumplido |
| `--success-muted` | `bg-success-muted` | #DDEFE3 | #173226 | Fondo de estado disponible |
| `--chart` | `bg-chart`, `stroke-chart` | #1F5FBF | #4F8FEA | Serie de los gráficos (columnas y líneas). Validado con la guía de dataviz: banda de luminosidad y contraste 3:1 sobre `card`. Token agregado |
| `--qr-ink` / `--qr-paper` / `--qr-accent` | `fill-qr-ink`, `bg-qr-paper`, `fill-qr-accent` | #161616 / #FFFFFF / #B3161B | iguales | Códigos QR (`app-qr-code`): siempre oscuro sobre claro, también en modo noche, para que cualquier cámara los lea; las marcas de las esquinas en el rojo GERAB (contraste 6,5:1 sobre blanco). Token agregado |
| `--print-muted` / `--print-rule` / `--print-band` | `text-print-muted`, `border-print-rule`, `bg-print-band` | #5C5A55 / #D6D2CA / #F4F2EE | iguales | Documentos impresos (`app-print-document`: actas, citaciones, asistencia), siempre sobre `qr-paper`: texto secundario (contraste 6,8:1), líneas y bandas de encabezado. Token agregado |
| `--color-triage-{red,yellow,green,black,transported}` y su `-foreground` | `bg-triage-red`, `text-triage-red-foreground`… | #B3161B/#FFF · #F2B705/#161616 · #4CC27E/#062416 · #0D0D0D/#F4F1EA · #1D2B3F/#CFE2FF | iguales | Triage START de víctimas múltiples (T-150, láminas `VictimasTriage` y `VictimasMando`): los colores de la tarjeta y «Trasladadas». Siempre con su nombre (Rojo, Amarillo, Verde, Negro), nunca solo el color; el negro lleva `border-border` sobre el fondo de noche. Token agregado |
| `--warning` | `text-warning` | #7A4F00 | #F2A33A | En ruta, pendiente, falta algo |
| `--warning-muted` | `bg-warning-muted` | #FBEBC4 | #33270F | Fondo de aviso |
| `--info` | `text-info` | #1F5FBF | #6FA8FF | 0-9 fuera del cuartel, mi ubicación, ruta |
| `--info-muted` | `bg-info-muted` | #DDE7F6 | #16253A | Fondo informativo |
| `--inactive` | `text-inactive` | #9A948A | #8E877C | Fuera de servicio, sin reporte |
| `--destructive` | `bg-destructive` | #B3161B | #FF6A5C | Errores y acciones irreversibles |
| `--destructive-foreground` | `text-destructive-foreground` | #FFFFFF | #161616 | Texto sobre `destructive` |

Todas las combinaciones de texto cumplen 4,5:1 (el ámbar de texto pequeño en claro es #7A4F00).

**Identidad por ambiente (Anexo A, solo develop y local; iguales en claro y noche).** Tokens agregados:

| Token | Clase | Valor | Uso |
| --- | --- | --- | --- |
| `--color-env-develop` | `bg-env-develop` | #1F5FA6 | Azul develop: theme-color e íconos de develop. No es de la paleta de marca |
| `--color-env-hazard` / `--color-env-hazard-2` | `bg-hazard` (utilidad) | #F2B705 / #DDA600 | Diagonales amarillas de la banda de ambiente |
| `--color-env-hazard-ink` | `text-env-hazard-ink` | #161616 | Texto de la banda sobre el amarillo (contraste mayor a 9:1) |

## Tipografía

| Token | Clase | Valor |
| --- | --- | --- |
| `--font-display` | `font-display` | 'Big Shoulders' (400, 700) |
| `--font-sans` | `font-sans` | 'Work Sans' (400, 700, 400 italic) |
| `--font-mono` | `font-mono` | 'IBM Plex Mono' (400) |

| Estilo | Clase | Tamaño / interlineado | Familia |
| --- | --- | --- | --- |
| Clave de alarma | `text-alarm-code` | 112 / 100 px | display, bold |
| Título de alarma | `text-alarm-title` | 38 / 40 px | display, bold |
| Título de pantalla | `text-screen-title` | 30 / 32 px | display, bold |
| Título de tarjeta | `text-card-title` | 24 / 28 px | display, bold |
| Clave de estado | `text-status-code` | 30 / 34 px | mono |
| Cuerpo grande (tablet, botones) | `text-body-lg` | 17 / 24 px | sans |
| Cuerpo | `text-body` | 15 / 21 px | sans |
| Secundario | `text-caption` | 13 / 18 px | sans |
| Etiqueta de sección | `text-label` | 13 / 16 px, mayúsculas, espaciado 0,6 px | sans, bold |
| Mínimo | `text-micro` | 12 / 16 px | sans |

Reglas: `font-synthesis: none` en `body` (no se inventan negritas), las claves y horas no se cortan (`whitespace-nowrap`), nada operativo por debajo de 15 px.

## Radios, medidas y elevación

| Token | Clase | `.md` / web | `.ios` |
| --- | --- | --- | --- |
| `--radius-card` | `rounded-card` | 20 px (celular) · 16 px (tablet y escritorio) | 16 px |
| `--radius-button` | `rounded-button` | píldora (celular) · 14 px (tablet y escritorio) | 12 px |
| `--radius-tile` | `rounded-tile` | 18 px | 14 px |
| `--radius-sheet` | `rounded-sheet` | 28 px | 12 px |
| `--radius-field` | `rounded-field` | 8 px (celular) · 10 px | 12 px |
| `--spacing-touch` | `min-h-touch` | 48 px | 44 px |

Grilla base de 4 px (escala de Tailwind). Márgenes de pantalla 16 px en celular, 20 a 24 px en tablet y escritorio; 14 px entre tarjetas. Tarjetas en iOS con borde de 1 px y sin sombra; en Android sin borde y sombra mínima.

## Bloque de `src/theme/tokens.css`

Reemplaza los valores provisorios del repo. Las fuentes se copian desde `marca/fuentes/` a `src/assets/fonts/`.

```css
@font-face { font-family: 'Big Shoulders'; src: url('/assets/fonts/BigShoulders-Regular.ttf') format('truetype'); font-weight: 400; font-display: swap; }
@font-face { font-family: 'Big Shoulders'; src: url('/assets/fonts/BigShoulders-Bold.ttf') format('truetype'); font-weight: 700; font-display: swap; }
@font-face { font-family: 'Work Sans'; src: url('/assets/fonts/WorkSans-Regular.ttf') format('truetype'); font-weight: 400; font-display: swap; }
@font-face { font-family: 'Work Sans'; src: url('/assets/fonts/WorkSans-Bold.ttf') format('truetype'); font-weight: 700; font-display: swap; }
@font-face { font-family: 'Work Sans'; src: url('/assets/fonts/WorkSans-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
@font-face { font-family: 'IBM Plex Mono'; src: url('/assets/fonts/IBMPlexMono-Regular.ttf') format('truetype'); font-weight: 400; font-display: swap; }

@theme {
  --font-sans: 'Work Sans', system-ui, sans-serif;
  --font-display: 'Big Shoulders', 'Arial Narrow', sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, monospace;

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-border: var(--border);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary-muted: var(--primary-muted);
  --color-primary-muted-foreground: var(--primary-muted-foreground);
  --color-accent: var(--accent);
  --color-alarm: var(--alarm);
  --color-alarm-foreground: var(--alarm-foreground);
  --color-success: var(--success);
  --color-success-muted: var(--success-muted);
  --color-warning: var(--warning);
  --color-warning-muted: var(--warning-muted);
  --color-info: var(--info);
  --color-info-muted: var(--info-muted);
  --color-inactive: var(--inactive);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);

  --text-alarm-code: 112px;   --text-alarm-code--line-height: 100px;
  --text-alarm-title: 38px;   --text-alarm-title--line-height: 40px;
  --text-screen-title: 30px;  --text-screen-title--line-height: 32px;
  --text-card-title: 24px;    --text-card-title--line-height: 28px;
  --text-status-code: 30px;   --text-status-code--line-height: 34px;
  --text-body-lg: 17px;       --text-body-lg--line-height: 24px;
  --text-body: 15px;          --text-body--line-height: 21px;
  --text-caption: 13px;       --text-caption--line-height: 18px;
  --text-label: 13px;         --text-label--line-height: 16px;
  --text-micro: 12px;         --text-micro--line-height: 16px;

  --radius-card: var(--radius-card-value);
  --radius-button: var(--radius-button-value);
  --radius-tile: var(--radius-tile-value);
  --radius-sheet: var(--radius-sheet-value);
  --radius-field: var(--radius-field-value);
  --spacing-touch: var(--touch-value);
}

@layer base {
  :root {
    --background: #F4F1EA; --foreground: #161616;
    --card: #FFFFFF; --card-foreground: #161616;
    --muted: #ECE6DA; --muted-foreground: #4A4A4A;
    --border: #E3DED3;
    --primary: #B3161B; --primary-foreground: #FFFFFF;
    --primary-muted: #F6DEDB; --primary-muted-foreground: #8E1116;
    --accent: #B3161B;
    --alarm: #F2B705; --alarm-foreground: #161616;
    --success: #1C7A45; --success-muted: #DDEFE3;
    --warning: #7A4F00; --warning-muted: #FBEBC4;
    --info: #1F5FBF; --info-muted: #DDE7F6;
    --inactive: #9A948A;
    --destructive: #B3161B; --destructive-foreground: #FFFFFF;

    /* Plataforma: Android y web por defecto */
    --radius-card-value: 20px; --radius-button-value: 9999px; --radius-tile-value: 18px;
    --radius-sheet-value: 28px; --radius-field-value: 8px; --touch-value: 48px;
  }

  .ios {
    --radius-card-value: 16px; --radius-button-value: 12px; --radius-tile-value: 14px;
    --radius-sheet-value: 12px; --radius-field-value: 12px; --touch-value: 44px;
  }

  /* Modo noche: central de alarmas y tablets */
  .dark {
    --background: #161616; --foreground: #F4F1EA;
    --card: #201F1D; --card-foreground: #F4F1EA;
    --muted: #2A2826; --muted-foreground: #B9B2A6;
    --border: #3A3733;
    --primary-muted: #3A1A18; --primary-muted-foreground: #FF6A5C;
    --accent: #FF6A5C;
    --success: #4CC27E; --success-muted: #173226;
    --warning: #F2A33A; --warning-muted: #33270F;
    --info: #6FA8FF; --info-muted: #16253A;
    --inactive: #8E877C;
    --destructive: #FF6A5C; --destructive-foreground: #161616;
  }

  /* Ionic usa sus propias variables: se enlazan a los tokens. */
  :root {
    --ion-font-family: var(--font-sans);
    --ion-background-color: var(--background);
    --ion-text-color: var(--foreground);
    --ion-color-primary: var(--primary);
    --ion-color-primary-contrast: var(--primary-foreground);
    --ion-color-danger: var(--destructive);
    --ion-border-color: var(--border);
  }

  body { font-synthesis: none; }
}
```

En tablet y escritorio (vistas de la central), las plantillas `ops-3col`, `tablet-unit` y `command-3col` fijan `--radius-card-value: 16px`, `--radius-button-value: 14px` y `--radius-field-value: 10px` en su contenedor.

Las utilidades `glass`, `glass-card`, `glass-input`, `glass-header`, `glass-overlay`, `glass-row` y `glass-footer` se eliminan de `src/styles.css`. Si la landing las necesita, viven en `projects/landing/src/styles.css`.
