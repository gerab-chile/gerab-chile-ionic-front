-- =====================================================================================================================
-- GERAB · Cuerpo de demostración con cuentas listas para probar. SOLO PARA LA BASE DE DEVELOP.
--
-- No modifica la estructura de la base (no crea ni cambia tablas): solo agrega filas, como lo haría la app.
-- Crea (o deja como dice este archivo, si ya existe) el «Cuerpo de Bomberos de Demostración» con dos compañías, sus
-- cuarteles, B-1, BX-1, BX-2 y R-2, y una cuenta por perfil con el correo validado, una contraseña conocida y, para los
-- oficiales, PIN. Se puede correr varias veces: no duplica nada y vuelve a dejar contraseñas, PIN y roles. No crea
-- emergencias. Para borrarlo todo: borrar-cuerpo-demo.sql.
--
-- Cómo correrlo (ver README.md):
--   1. Genera el hash de la contraseña en tu terminal (no queda guardada en ningún lado):
--        htpasswd -bnBC 12 "" 'TuContraseña' | tr -d ':\n' | sed 's/^\$2y/\$2b/'; echo
--   2. Abre este archivo en tu cliente de base de datos conectado a DEVELOP y, SIN GUARDAR el archivo, reemplaza en
--      las dos líneas marcadas «EDITAR» el nombre de la base (lo que responde  SELECT current_database();) y el hash.
--   3. Ejecútalo completo. Es un solo bloque: si algo falla, no queda nada a medias.
--
-- Protecciones: se detiene si la base no se llama como escribiste, si su nombre contiene «prod», o si encuentra
-- cuentas que no son de @gerab.cl (señal de que hay usuarios reales).
-- =====================================================================================================================
DO $$
DECLARE
  v_base   text := 'ESCRIBE_AQUI_EL_NOMBRE_DE_LA_BASE_DE_DEVELOP';  -- EDITAR: lo que responde SELECT current_database();
  v_hash   text := 'PEGA_AQUI_EL_HASH_DE_LA_CONTRASENA';            -- EDITAR: el resultado del paso 1 ($2b$12$…)

  c_tenant_name constant text := 'Cuerpo de Bomberos de Demostración';
  -- PIN de servicio de los oficiales (bcrypt, costo 10): 1234 el capitán y 4321 el teniente.
  c_pin_1234 constant text := '$2b$10$Y6uxwxbpP9lqVWrrhue8PeM.PqQ8oE8U9ck4m0v6XXjZqiyoKVGIK';
  c_pin_4321 constant text := '$2b$10$PxOahCETHWUJnh89tsilgeCK6SNbRimFIYs8cwr7ekyLlm4VeSstq';

  v_tenant   uuid;
  v_new      boolean := false;
  v_active   int;
  v_code     uuid;
  v_utenant  uuid;
  v_company  uuid;
  v_station  uuid;
  v_role     int;
  v_scope_id uuid;
  v_ff       uuid;
  v_vehicle  uuid;
  v_real     int;
  r          record;
BEGIN
  -- ---------- Protecciones ----------
  IF v_base LIKE 'ESCRIBE_AQUI%' OR v_hash LIKE 'PEGA_AQUI%' THEN
    RAISE EXCEPTION 'Completa las dos líneas «EDITAR» (nombre de la base y hash de la contraseña) antes de ejecutarlo.';
  END IF;
  IF current_database() <> v_base THEN
    RAISE EXCEPTION 'Estás conectado a la base «%», no a «%». No se hizo nada.', current_database(), v_base;
  END IF;
  IF current_database() ILIKE '%prod%' THEN
    RAISE EXCEPTION 'La base «%» parece de producción. Este script es solo para develop.', current_database();
  END IF;
  IF v_hash !~ '^\$2[aby]\$1[0-4]\$.{53}$' THEN
    RAISE EXCEPTION 'El hash no parece bcrypt ($2b$12$ y 53 caracteres más). Genéralo con el comando del paso 1.';
  END IF;
  SELECT count(*) INTO v_real
    FROM auth.users u
   WHERE u.deleted_at IS NULL
     AND lower(u.email) NOT LIKE '%@gerab.cl'
     AND NOT EXISTS (SELECT 1 FROM auth.users_roles ur JOIN auth.roles ro ON ro.id = ur.role_id
                      WHERE ur.user_code = u.code AND ro.code = 'SUPERADMIN');
  IF v_real > 0 THEN
    RAISE EXCEPTION 'Hay % cuentas que no son de @gerab.cl ni superadministrador: esta base tiene usuarios reales. No se hizo nada.', v_real;
  END IF;

  SELECT id INTO v_active FROM auth.status_user WHERE code = 'ACTIVE';

  -- ---------- El cuerpo (como POST /tenants: roles propios y catálogos iniciales) ----------
  SELECT id INTO v_tenant FROM auth.tenants WHERE name = c_tenant_name AND deleted_at IS NULL;
  IF v_tenant IS NULL THEN
    INSERT INTO auth.tenants (name, time_zone, dispatch_mode)
    VALUES (c_tenant_name, 'America/Santiago', 'CENTRAL_DISPATCH')
    RETURNING id INTO v_tenant;
    v_new := true;
  END IF;

  -- Las copias de los roles plantilla (todos menos SUPERADMIN y OWNER) con sus permisos (role-rules.service.ts).
  INSERT INTO auth.roles (code, name, scope_level, tenant_id, position_group, description, unique_holder, sort)
  SELECT t.code, t.name, t.scope_level, v_tenant, t.position_group, t.description, t.unique_holder, t.sort
    FROM auth.roles t
   WHERE t.tenant_id IS NULL AND t.deleted_at IS NULL AND t.code NOT IN ('SUPERADMIN', 'OWNER')
     AND NOT EXISTS (SELECT 1 FROM auth.roles c WHERE c.tenant_id = v_tenant AND c.code = t.code AND c.deleted_at IS NULL);
  INSERT INTO auth.roles_permissions (role_id, permission_id, scope)
  SELECT c.id, rp.permission_id, rp.scope
    FROM auth.roles c
    JOIN auth.roles t ON t.code = c.code AND t.tenant_id IS NULL AND t.deleted_at IS NULL
    JOIN auth.roles_permissions rp ON rp.role_id = t.id
   WHERE c.tenant_id = v_tenant AND c.deleted_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM auth.roles_permissions x WHERE x.role_id = c.id)
  ON CONFLICT DO NOTHING;

  -- Claves, plantillas de parte, especialidades, primeras medidas, instrucciones y búsquedas: solo la primera vez.
  IF v_new AND to_regprocedure('operations.initialize_tenant(uuid)') IS NOT NULL THEN
    PERFORM operations.initialize_tenant(v_tenant);
  END IF;

  -- Desde aquí, las tablas de operations (seguridad por cuerpo) ven solo este cuerpo.
  PERFORM set_config('app.tenant_id', v_tenant::text, true);

  -- ---------- Compañías y cuarteles ----------
  FOR r IN SELECT * FROM (VALUES
      (1, 'Primera Compañía', 'Cuartel Primera Compañía', 'Av. Libertador Bernardo O''Higgins 1000, Santiago', -33.444200::numeric, -70.653900::numeric),
      (2, 'Segunda Compañía', 'Cuartel Segunda Compañía', 'Av. Matta 500, Santiago',                           -33.456600::numeric, -70.645800::numeric)
    ) AS x(number, company_name, station_name, address, lat, lng)
  LOOP
    SELECT id INTO v_company FROM operations.companies WHERE tenant_id = v_tenant AND number = r.number AND deleted_at IS NULL;
    IF v_company IS NULL THEN
      INSERT INTO operations.companies (number, name) VALUES (r.number, r.company_name) RETURNING id INTO v_company;
    END IF;
    SELECT id INTO v_station FROM operations.stations WHERE tenant_id = v_tenant AND name = r.station_name AND deleted_at IS NULL;
    IF v_station IS NULL THEN
      INSERT INTO operations.stations (name, address, latitude, longitude)
      VALUES (r.station_name, r.address, r.lat, r.lng) RETURNING id INTO v_station;
    END IF;
    INSERT INTO operations.station_companies (station_id, company_id) VALUES (v_station, v_company) ON CONFLICT DO NOTHING;
  END LOOP;

  -- ---------- Carros ----------
  FOR r IN SELECT * FROM (VALUES ('B-1', 'PUMP', 1), ('BX-1', 'LADDER', 1), ('BX-2', 'LADDER', 2), ('R-2', 'RESCUE', 2)) AS x(code, type, company_number)
  LOOP
    SELECT c.id, sc.station_id INTO v_company, v_station
      FROM operations.companies c JOIN operations.station_companies sc ON sc.company_id = c.id
     WHERE c.tenant_id = v_tenant AND c.number = r.company_number AND c.deleted_at IS NULL
     LIMIT 1;
    IF NOT EXISTS (SELECT 1 FROM operations.vehicles WHERE tenant_id = v_tenant AND upper(code) = r.code AND deleted_at IS NULL) THEN
      INSERT INTO operations.vehicles (code, type, company_id, station_id) VALUES (r.code, r.type, v_company, v_station);
    END IF;
  END LOOP;

  -- ---------- El asistente de configuración, ya completo ----------
  INSERT INTO operations.tenant_setup_steps (step)
  SELECT s FROM unnest(ARRAY['TENANT', 'COMPANIES_AND_STATIONS', 'VEHICLES', 'FIREFIGHTERS', 'ROLES', 'INCIDENT_TYPES', 'INVITATIONS']) AS s
   WHERE NOT EXISTS (SELECT 1 FROM operations.tenant_setup_steps t WHERE t.tenant_id = v_tenant AND t.step = s);

  -- ---------- Las cuentas (activas y con el correo validado: no pasan por el correo de activación) ----------
  FOR r IN SELECT * FROM (VALUES
      ('qa-admin-a@gerab.cl',       'Andrea',    'Morales',   NULL::text),
      ('qa-central-a@gerab.cl',     'Carlos',    'Reyes',     NULL),
      ('qa-comandante-a@gerab.cl',  'Jorge',     'Saavedra',  NULL),
      ('qa-capitan-a@gerab.cl',     'Pablo',     'Herrera',   c_pin_1234),
      ('qa-teniente-a@gerab.cl',    'Daniela',   'Rojas',     c_pin_4321),
      ('qa-maquinista-a@gerab.cl',  'Luis',      'Contreras', NULL),
      ('qa-voluntario-a@gerab.cl',  'Camila',    'Torres',    NULL),
      ('qa-voluntario2-a@gerab.cl', 'Matías',    'Vega',      NULL),
      ('qa-tesorero-a@gerab.cl',    'Francisca', 'Núñez',     NULL)
    ) AS x(email, name, last_name, pin)
  LOOP
    v_code := NULL;
    SELECT code, tenant_id INTO v_code, v_utenant FROM auth.users WHERE lower(email) = r.email;
    IF v_code IS NOT NULL AND v_utenant IS NOT NULL AND v_utenant <> v_tenant THEN
      RAISE EXCEPTION 'La cuenta % ya existe en otro cuerpo. No se hizo nada.', r.email;
    END IF;
    IF v_code IS NULL THEN
      INSERT INTO auth.users (name, father_last_name, email, password, email_verified_at, status_id, tenant_id, service_staff_pin)
      VALUES (r.name, r.last_name, r.email, v_hash, now(), v_active, v_tenant, r.pin);
    ELSE
      UPDATE auth.users
         SET password = v_hash, status_id = v_active, email_verified_at = coalesce(email_verified_at, now()),
             tenant_id = v_tenant, service_staff_pin = r.pin, deleted_at = NULL, updated_at = now()
       WHERE code = v_code;
    END IF;
  END LOOP;
  UPDATE auth.tenants SET created_by = (SELECT code FROM auth.users WHERE email = 'qa-admin-a@gerab.cl') WHERE id = v_tenant AND created_by IS NULL;

  -- ---------- Las fichas de bombero (la del capitán y el teniente las usa su PIN en el marcador y la tablet) ----------
  FOR r IN SELECT * FROM (VALUES
      ('qa-comandante-a@gerab.cl',  '15111203-K', 1, '+56 9 5111 1203'),
      ('qa-capitan-a@gerab.cl',     '15111204-8', 1, '+56 9 5111 1204'),
      ('qa-teniente-a@gerab.cl',    '15111205-6', 2, '+56 9 5111 1205'),
      ('qa-maquinista-a@gerab.cl',  '15111206-4', 1, '+56 9 5111 1206'),
      ('qa-voluntario-a@gerab.cl',  '15111207-2', 1, '+56 9 5111 1207'),
      ('qa-voluntario2-a@gerab.cl', '15111208-0', 2, '+56 9 5111 1208'),
      ('qa-tesorero-a@gerab.cl',    '15111209-9', 1, '+56 9 5111 1209')
    ) AS x(email, rut, company_number, phone)
  LOOP
    SELECT code INTO v_code FROM auth.users WHERE email = r.email;
    SELECT id INTO v_company FROM operations.companies WHERE tenant_id = v_tenant AND number = r.company_number AND deleted_at IS NULL;
    IF NOT EXISTS (SELECT 1 FROM operations.firefighters WHERE user_code = v_code) THEN
      INSERT INTO operations.firefighters (user_code, name, father_last_name, rut, phone, company_id, membership_type)
      SELECT v_code, u.name, u.father_last_name, r.rut, r.phone, v_company, 'ACTIVE' FROM auth.users u WHERE u.code = v_code;
    ELSE
      UPDATE operations.firefighters SET company_id = v_company, active = true, deactivated_at = NULL, updated_at = now()
       WHERE user_code = v_code;
    END IF;
  END LOOP;

  -- ---------- Roles y cargos (como Administración › Cargos: capitán y teniente con alcance de su compañía) ----------
  FOR r IN SELECT * FROM (VALUES
      ('qa-admin-a@gerab.cl',       'OWNER',             'TENANT',  NULL::int),
      ('qa-central-a@gerab.cl',     'DISPATCHER',        'TENANT',  NULL),
      ('qa-comandante-a@gerab.cl',  'COMMANDER',         'TENANT',  NULL),
      ('qa-comandante-a@gerab.cl',  'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-capitan-a@gerab.cl',     'CAPTAIN',           'COMPANY', 1),
      ('qa-capitan-a@gerab.cl',     'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-teniente-a@gerab.cl',    'FIRST_LIEUTENANT',  'COMPANY', 2),
      ('qa-teniente-a@gerab.cl',    'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-maquinista-a@gerab.cl',  'DRIVER',            'TENANT',  NULL),
      ('qa-maquinista-a@gerab.cl',  'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-voluntario-a@gerab.cl',  'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-voluntario2-a@gerab.cl', 'DRIVER',            'TENANT',  NULL),
      ('qa-voluntario2-a@gerab.cl', 'FIREFIGHTER',       'TENANT',  NULL),
      ('qa-tesorero-a@gerab.cl',    'GENERAL_TREASURER', 'TENANT',  NULL),
      ('qa-tesorero-a@gerab.cl',    'FIREFIGHTER',       'TENANT',  NULL)
    ) AS x(email, role_code, scope_type, company_number)
  LOOP
    SELECT code INTO v_code FROM auth.users WHERE email = r.email;
    -- OWNER es global (como lo asigna POST /tenants); los demás, la copia de este cuerpo.
    SELECT id INTO v_role FROM auth.roles
     WHERE code = r.role_code AND deleted_at IS NULL
       AND ((r.role_code = 'OWNER' AND tenant_id IS NULL) OR (r.role_code <> 'OWNER' AND tenant_id = v_tenant));
    IF v_role IS NULL THEN
      RAISE EXCEPTION 'No se encontró el rol % para este cuerpo.', r.role_code;
    END IF;
    v_scope_id := NULL;
    IF r.scope_type = 'COMPANY' THEN
      SELECT id INTO v_scope_id FROM operations.companies WHERE tenant_id = v_tenant AND number = r.company_number AND deleted_at IS NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.users_roles ur
                    WHERE ur.user_code = v_code AND ur.role_id = v_role AND ur.scope_type = r.scope_type
                      AND ur.scope_id IS NOT DISTINCT FROM v_scope_id
                      AND ur.valid_from <= now() AND (ur.valid_to IS NULL OR ur.valid_to > now())) THEN
      INSERT INTO auth.users_roles (user_code, role_id, scope_type, scope_id) VALUES (v_code, v_role, r.scope_type, v_scope_id);
    END IF;
  END LOOP;

  -- ---------- Maquinistas habilitados por carro ----------
  FOR r IN SELECT * FROM (VALUES
      ('qa-maquinista-a@gerab.cl', 'B-1'), ('qa-maquinista-a@gerab.cl', 'BX-1'),
      ('qa-voluntario2-a@gerab.cl', 'BX-2'), ('qa-voluntario2-a@gerab.cl', 'R-2')
    ) AS x(email, vehicle_code)
  LOOP
    SELECT f.id INTO v_ff FROM operations.firefighters f JOIN auth.users u ON u.code = f.user_code WHERE u.email = r.email;
    SELECT id INTO v_vehicle FROM operations.vehicles WHERE tenant_id = v_tenant AND upper(code) = r.vehicle_code AND deleted_at IS NULL;
    IF NOT EXISTS (SELECT 1 FROM operations.driver_qualifications
                    WHERE firefighter_id = v_ff AND vehicle_id = v_vehicle AND (valid_to IS NULL OR valid_to > current_date)) THEN
      INSERT INTO operations.driver_qualifications (firefighter_id, vehicle_id) VALUES (v_ff, v_vehicle);
    END IF;
  END LOOP;

  RAISE NOTICE 'Listo: «%» (%). % cuentas activas con la contraseña indicada; PIN 1234 el capitán y 4321 el teniente.%',
    c_tenant_name, v_tenant, 9, CASE WHEN v_new THEN ' Cuerpo creado.' ELSE ' El cuerpo ya existía: se dejó como dice el script.' END;
END $$;
