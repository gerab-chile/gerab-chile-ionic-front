-- =====================================================================================================================
-- GERAB · Borra el cuerpo de demostración y sus cuentas. SOLO PARA LA BASE DE DEVELOP.
--
-- No modifica la estructura de la base (no borra ni cambia tablas): solo borra las filas del cuerpo de demostración.
-- Deja develop como antes de crear-cuerpo-demo.sql: borra el «Cuerpo de Bomberos de Demostración» con TODO lo que se
-- haya creado en él (emergencias, partes, búsquedas, citaciones, asistencia, configuración…) y las cuentas qa-*-a. No
-- toca otros cuerpos, ni al superadministrador, ni los catálogos globales (roles plantilla, permisos, comunas).
--
-- Cómo correrlo: ábrelo en tu cliente conectado a DEVELOP, reemplaza SIN GUARDAR la línea «EDITAR» con el nombre de la
-- base (lo que responde  SELECT current_database();) y ejecútalo completo. Es un solo bloque: si algo falla, no se
-- borra nada.
--
-- No borra los archivos subidos a S3 (fotos, PDF, videos) ni las sesiones abiertas: esas expiran solas.
-- =====================================================================================================================
DO $$
DECLARE
  v_base text := 'ESCRIBE_AQUI_EL_NOMBRE_DE_LA_BASE_DE_DEVELOP';  -- EDITAR: lo que responde SELECT current_database();

  c_tenant_name constant text := 'Cuerpo de Bomberos de Demostración';
  c_emails constant text[] := ARRAY[
    'qa-admin-a@gerab.cl', 'qa-central-a@gerab.cl', 'qa-comandante-a@gerab.cl', 'qa-capitan-a@gerab.cl',
    'qa-teniente-a@gerab.cl', 'qa-maquinista-a@gerab.cl', 'qa-voluntario-a@gerab.cl', 'qa-voluntario2-a@gerab.cl',
    'qa-tesorero-a@gerab.cl'];

  v_tenants  uuid[];
  v_users    uuid[];
  v_roles    int[];
  v_tenant   uuid;
  v_real     int;
  v_pass     int := 0;
  v_pending  int;
  v_rows     bigint;
  v_total    bigint := 0;
  v_blocked  text;
  t          record;
BEGIN
  -- ---------- Protecciones ----------
  IF v_base LIKE 'ESCRIBE_AQUI%' THEN
    RAISE EXCEPTION 'Completa la línea «EDITAR» con el nombre de la base de develop antes de ejecutarlo.';
  END IF;
  IF current_database() <> v_base THEN
    RAISE EXCEPTION 'Estás conectado a la base «%», no a «%». No se borró nada.', current_database(), v_base;
  END IF;
  IF current_database() ILIKE '%prod%' THEN
    RAISE EXCEPTION 'La base «%» parece de producción. Este script es solo para develop.', current_database();
  END IF;
  SELECT count(*) INTO v_real
    FROM auth.users u
   WHERE u.deleted_at IS NULL
     AND lower(u.email) NOT LIKE '%@gerab.cl'
     AND NOT EXISTS (SELECT 1 FROM auth.users_roles ur JOIN auth.roles ro ON ro.id = ur.role_id
                      WHERE ur.user_code = u.code AND ro.code = 'SUPERADMIN');
  IF v_real > 0 THEN
    RAISE EXCEPTION 'Hay % cuentas que no son de @gerab.cl ni superadministrador: esta base tiene usuarios reales. No se borró nada.', v_real;
  END IF;

  -- ---------- Qué se borra ----------
  SELECT array_agg(id) INTO v_tenants FROM auth.tenants WHERE name = c_tenant_name;
  -- Las cuentas de la lista y cualquier otra del cuerpo de demostración, nunca un superadministrador.
  SELECT array_agg(u.code) INTO v_users
    FROM auth.users u
   WHERE (lower(u.email) = ANY (c_emails) OR u.tenant_id = ANY (coalesce(v_tenants, '{}')))
     AND NOT EXISTS (SELECT 1 FROM auth.users_roles ur JOIN auth.roles ro ON ro.id = ur.role_id
                      WHERE ur.user_code = u.code AND ro.code = 'SUPERADMIN');
  IF v_tenants IS NULL AND v_users IS NULL THEN
    RAISE NOTICE 'No hay cuerpo de demostración ni cuentas qa-*-a. No había nada que borrar.';
    RETURN;
  END IF;
  v_tenants := coalesce(v_tenants, '{}');
  v_users := coalesce(v_users, '{}');
  SELECT array_agg(id) INTO v_roles FROM auth.roles WHERE tenant_id = ANY (v_tenants);
  v_roles := coalesce(v_roles, '{}');

  -- Lo que cuelga de los roles y las cuentas, sin columna de cuerpo.
  DELETE FROM auth.users_roles WHERE user_code = ANY (v_users) OR role_id = ANY (v_roles);
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;
  DELETE FROM auth.roles_permissions WHERE role_id = ANY (v_roles);
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;
  UPDATE auth.tenants SET created_by = NULL WHERE id = ANY (v_tenants);

  -- ---------- Todas las tablas con columna tenant_id, en el orden que permitan las llaves foráneas ----------
  -- Se borra tabla por tabla y se repite: lo que falla por una llave foránea se reintenta en la vuelta siguiente,
  -- cuando ya se borró lo que lo referenciaba. Si no termina, se detiene sin borrar nada.
  LOOP
    v_pass := v_pass + 1;
    v_pending := 0;
    v_blocked := NULL;
    FOREACH v_tenant IN ARRAY v_tenants LOOP
      PERFORM set_config('app.tenant_id', v_tenant::text, true);
      FOR t IN
        SELECT c.table_schema, c.table_name
          FROM information_schema.columns c
          JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
         WHERE c.column_name = 'tenant_id' AND c.table_schema IN ('auth', 'operations')
           AND tb.table_type = 'BASE TABLE'
           AND NOT (c.table_schema = 'auth' AND c.table_name IN ('tenants', 'users'))
         ORDER BY c.table_schema, c.table_name
      LOOP
        BEGIN
          EXECUTE format('DELETE FROM %I.%I WHERE tenant_id = $1', t.table_schema, t.table_name) USING v_tenant;
          GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;
        EXCEPTION WHEN foreign_key_violation THEN
          v_pending := v_pending + 1;
          v_blocked := t.table_schema || '.' || t.table_name || ': ' || SQLERRM;
        END;
      END LOOP;
    END LOOP;

    -- Las filas de tablas sin tenant_id que apuntan a las cuentas (por ejemplo, contraseñas temporales).
    FOR t IN
      SELECT n.nspname AS table_schema, cl.relname AS table_name, a.attname AS column_name
        FROM pg_constraint k
        JOIN pg_class cl ON cl.oid = k.conrelid
        JOIN pg_namespace n ON n.oid = cl.relnamespace
        JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
       WHERE k.contype = 'f' AND k.confrelid = 'auth.users'::regclass AND array_length(k.conkey, 1) = 1
         AND NOT EXISTS (SELECT 1 FROM information_schema.columns x
                          WHERE x.table_schema = n.nspname AND x.table_name = cl.relname AND x.column_name = 'tenant_id')
         AND NOT (n.nspname = 'auth' AND cl.relname IN ('users', 'tenants', 'users_roles'))
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM %I.%I WHERE %I = ANY ($1)', t.table_schema, t.table_name, t.column_name) USING v_users;
        GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;
      EXCEPTION WHEN foreign_key_violation THEN
        v_pending := v_pending + 1;
        v_blocked := t.table_schema || '.' || t.table_name || ': ' || SQLERRM;
      END;
    END LOOP;

    -- Las cuentas, al final de cada vuelta (fallan mientras algo las referencie).
    BEGIN
      DELETE FROM auth.users WHERE code = ANY (v_users);
      GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;
    EXCEPTION WHEN foreign_key_violation THEN
      v_pending := v_pending + 1;
      v_blocked := 'auth.users: ' || SQLERRM;
    END;

    EXIT WHEN v_pending = 0;
    IF v_pass >= 40 THEN
      RAISE EXCEPTION 'No se pudo borrar todo (algo sigue referenciado). No se borró nada. Último bloqueo: %', v_blocked;
    END IF;
  END LOOP;

  DELETE FROM auth.tenants WHERE id = ANY (v_tenants);
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_total := v_total + v_rows;

  RAISE NOTICE 'Listo: % cuerpo(s) de demostración y % cuenta(s) borrados, % filas en total (% vueltas).',
    cardinality(v_tenants), cardinality(v_users), v_total, v_pass;
END $$;
