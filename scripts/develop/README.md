# Scripts de develop

Scripts SQL para correr **a mano y solo en la base de develop**. No modifican la estructura de la base (no crean, cambian ni
borran tablas): solo agregan o borran filas, como lo haría la app. Ningún proceso los ejecuta solo: no los llama el
backend, ni el despliegue, ni un comando de `package.json`. Así nunca llegan a producción.

| Script | Qué hace |
|---|---|
| `crear-cuerpo-demo.sql` | Crea el «Cuerpo de Bomberos de Demostración» con sus cuentas listas para probar. Se puede correr varias veces: no duplica y vuelve a dejar contraseñas, PIN y roles. |
| `borrar-cuerpo-demo.sql` | Borra ese cuerpo con todo lo que se haya creado en él (emergencias, partes, búsquedas…) y sus cuentas. Deja develop limpio. |

Los dos se detienen sin hacer nada si:
- la base no se llama como escribiste en la línea «EDITAR»;
- el nombre de la base contiene «prod»;
- hay cuentas que no son de `@gerab.cl` (fuera del superadministrador), señal de que hay usuarios reales.

Cada script es un solo bloque: si algo falla, no queda nada a medias.

## Cómo crear el cuerpo de demostración

1. **La contraseña de todas las cuentas.** Genera su hash en tu terminal. La contraseña no queda guardada en ningún
   lado:

   ```sh
   htpasswd -bnBC 12 "" 'TuContraseña' | tr -d ':\n' | sed 's/^\$2y/\$2b/'; echo
   ```

   Sale algo como `$2b$12$…` (60 caracteres).
2. **Abre `crear-cuerpo-demo.sql`** en tu cliente de base de datos (TablePlus, DBeaver, pgAdmin o `psql`) conectado a
   **develop**.
3. **Sin guardar el archivo**, reemplaza las dos líneas marcadas «EDITAR»: el nombre de la base y el hash.
4. **Ejecuta el archivo completo.** En los mensajes sale «Listo: …».

Para volver a dejar todo como dice el script (por ejemplo, después de una demostración), córrelo otra vez.

## Las cuentas

Todas con la contraseña que elegiste, activas y con el correo validado.

| Correo | Perfil | PIN |
|---|---|---|
| `qa-admin-a@gerab.cl` | Dueño del cuerpo (`OWNER`): administración, ajustes, central | — |
| `qa-central-a@gerab.cl` | Operador de central (`DISPATCHER`) | — |
| `qa-comandante-a@gerab.cl` | Comandante: mando de cuerpo, contingencia | — |
| `qa-capitan-a@gerab.cl` | Capitán de la 1.ª: panel del oficial, mando (7-0), tablet de mando | `1234` |
| `qa-teniente-a@gerab.cl` | Teniente primero de la 2.ª | `4321` |
| `qa-maquinista-a@gerab.cl` | Voluntario maquinista de la 1.ª, habilitado para B-1 y BX-1 | — |
| `qa-voluntario-a@gerab.cl` | Voluntario de la 1.ª | — |
| `qa-voluntario2-a@gerab.cl` | Voluntario maquinista de la 2.ª, habilitado para BX-2 y R-2 | — |
| `qa-tesorero-a@gerab.cl` | Tesorero general | — |

**Estructura:**
- **Compañías y cuarteles:** 1.ª Compañía (B-1 y BX-1) y 2.ª Compañía (BX-2 y R-2), cada una con su cuartel en
  Santiago centro.
- **Catálogos iniciales de un cuerpo nuevo:** claves, plantillas de parte, especialidades, primeras medidas,
  instrucciones y búsquedas.
- **Sin emergencias:** se crean a mano desde la central.

## Cómo borrarlo

Abre `borrar-cuerpo-demo.sql` conectado a develop. Reemplaza sin guardar la línea «EDITAR» con el nombre de la base y
ejecútalo completo.

Borra el cuerpo de demostración con todo lo suyo y las cuentas `qa-*-a`. No toca otros cuerpos, al superadministrador
ni los catálogos globales.

No borra los archivos subidos a S3; las sesiones abiertas expiran solas.
