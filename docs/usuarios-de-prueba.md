# Usuarios de prueba

Todos los usuarios son del cuerpo de prueba **«Cuerpo A»** y usan la misma contraseña:

```
GerabQA-2026!
```

> **Dónde existen:** los crean los seeds del backend (`gerab-chile-backend/apps/operations/test/local/*.seed.ts`), que
> solo corren contra la **base local** (`DATABASE_URL` en localhost). Funcionan con `ng serve` en local y con el
> teléfono armado con `--configuration local` o `start:android:live`. En **develop** y **producción** no existen salvo que
> se creen a mano.

## Administración y central

| Correo | Rol | PIN | Para qué sirve |
|---|---|---|---|
| `qa-leak-a@gerab.cl` | `OWNER` de «Cuerpo A» | — | Central de alarmas, Administración, configuración, tesorería, catastro de grifos y DEA. Ve los datos sensibles de las búsquedas. No tiene voluntario asociado. |
| `qa-search-basic@gerab.cl` | «Central sin datos sensibles» | — | Central y búsquedas, sin ver los datos sensibles de la persona buscada. |
| `qa-hydrants@gerab.cl` | «Ayudante de grifos» | — | Solo el módulo de grifos (rondas), sin el resto de la configuración. |

## Oficiales

| Correo | Rol | PIN | Para qué sirve |
|---|---|---|---|
| `qa-captain@gerab.cl` | Capitán | `1234` | Oficial a cargo: toma el mando (7-0), tablero de mando, fuerza de tarea, personal y ERA, MAYDAY, parte y firma, búsquedas (`searches:command`). |
| `qa-lieutenant@gerab.cl` | Teniente primero | `4321` | Segundo oficial con mando, para probar traspasos de mando y la tablet de mando. |
| `qa-nopin@gerab.cl` | Capitán **sin PIN** | — | Ver qué pasa cuando un oficial no ha creado su PIN. |
| `qa-commander@gerab.cl` | Comandante | — | Declara la contingencia 9-0 y el evento mayor. Tiene guardias nocturnas (martes y jueves). |
| `qa-fatal-notice@gerab.cl` | Capitán del cuerpo | — | Aviso de hallazgo sin vida en búsquedas (`searches:fatal-notice`). |

## Voluntarios

| Correo | Rol | PIN | Para qué sirve |
|---|---|---|---|
| `qa-firefighter@gerab.cl` | Voluntario | — | Modo voluntario: inicio, alarmas («voy»), hoja de servicios, especialidades (HazMat), cursos, equipo, cuotas, citaciones y actas. Compañía de B-1. |
| `qa-team-leader@gerab.cl` | Voluntario, jefe de equipo | — | Búsquedas en terreno: reportes, hallazgos y relevos de su equipo. |
| `qa-k9-leader@gerab.cl` | Voluntario, jefe del equipo K9-1 | — | Búsquedas: equipo con reporte atrasado. |

### Voluntarios sin cuenta (solo en listas)

Los crea `seed-task-force` en la primera compañía. No inician sesión, pero aparecen en el personal y en la fuerza de
tarea:

- **Forestal Vigente**: con la especialidad forestal vigente y su equipo forestal.
- **Sin Curso**: sin curso ni equipo forestal (debe mostrar «Sin curso forestal»).

## Dispositivos

| Dispositivo | Cómo se prueba |
|---|---|
| Tablet de mando (`/command`) | `seed-command-tablet` deja emparejada «Tablet de mando QA» e imprime su token. Para otra, pide un código en Administración › Marcadores y tablets. Entra con nombre y PIN de `qa-captain` (1234) o `qa-lieutenant` (4321). |
| Tablet del carro (`/unit`) | Se empareja con un código de Administración › Marcadores y tablets para B-1. |
| Marcador del cuartel (`/kiosk`) | `seed-station-kiosk` crea B-1 y su cuartel. |
| Unidad externa (`/x/:code`, `/u/:token`) | Sin cuenta. El código lo crea el oficial en «Fuerza de tarea › Código de ingreso». |

## Seeds útiles

Se corren en el backend con `npx nx run operations:<seed>`. Ninguno crea emergencias para probar: esas se crean a mano
desde la central.

| Seed | Deja listo |
|---|---|
| `seed-station-kiosk` | B-1 y su cuartel (correr primero) |
| `seed-officer-app` | `qa-captain` con PIN 1234 |
| `seed-command-tablet` | `qa-lieutenant`, `qa-nopin` y la tablet de mando |
| `seed-firefighter-home` | `qa-firefighter` |
| `seed-contingency` | `qa-commander` |
| `seed-hydrants-access` | `qa-hydrants` |
| `seed-missing-persons` | `qa-search-basic` |
| `seed-search-shifts` / `seed-search-finding` | `qa-team-leader`, `qa-k9-leader`, `qa-fatal-notice` |
| `seed-task-force` | Relevo (12 h, descanso 60 min), equipo forestal, «Forestal Vigente» y «Sin Curso» |
