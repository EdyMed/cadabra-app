-- ============================================================
-- 14_developers_clientes.sql (03-12-2026) — Plan Developer: clientes con ID propio y enlace por API
-- Ejecutar UNA vez en Supabase → SQL Editor (como postgres), DESPUÉS de 13_developers.sql y de la migración 0006
-- de la plataforma.
--
-- Permite que el sistema del developer haga por API lo que hoy se hace en el panel:
--   POST /v1/clientes              crea un cliente con su id_externo (el ID del cliente en el sistema del developer)
--   POST /v1/clientes/{id}/enlace  genera el enlace /conectar/… para que ese cliente conecte su WhatsApp
--   GET  /v1/clientes              lista clientes con su número y estado
-- y que reciba el aviso "cliente.conectado" cuando el cliente termina con Meta.
--
-- 1) developer_clientes: un cliente del developer (creado por API o desde el panel). Al conectar, guarda su número.
-- 2) cliente_id en invitaciones y líneas, para saber de qué cliente es cada enlace y cada número.
-- 3) La plataforma (rol platform_app) lee/escribe SOLO las filas de la empresa de la llave (app.tenant_id),
--    igual que con el resto de las tablas públicas. De developer_lineas lee solo columnas sin secretos (nunca el
--    token ni el PIN).
-- No toca agente_whatsapp_cuentas ni agente_lineas_whatsapp.
-- ============================================================

-- 1) Clientes del developer
CREATE TABLE IF NOT EXISTS public.developer_clientes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa          integer NOT NULL,
  nombre           text NOT NULL,
  id_externo       text,                       -- NULL si se creó desde el panel sin ID
  phone_number_id  text,                       -- se llena al conectar
  creado_en        timestamptz NOT NULL DEFAULT now(),
  conectado_en     timestamptz,
  UNIQUE (empresa, id_externo)
);
CREATE INDEX IF NOT EXISTS developer_clientes_empresa ON public.developer_clientes (empresa);
ALTER TABLE public.developer_clientes ENABLE ROW LEVEL SECURITY;

-- 2) De qué cliente es cada enlace y cada número
ALTER TABLE public.developer_invitaciones ADD COLUMN IF NOT EXISTS cliente_id uuid;
ALTER TABLE public.developer_lineas ADD COLUMN IF NOT EXISTS cliente_id uuid;

-- Panel (Embedded Signup / Desarrolladores)
GRANT SELECT, INSERT, UPDATE ON public.developer_clientes TO dashboard_whatsapp;
DROP POLICY IF EXISTS dashboard_whatsapp_dev_clientes ON public.developer_clientes;
CREATE POLICY dashboard_whatsapp_dev_clientes ON public.developer_clientes
  FOR ALL TO dashboard_whatsapp USING (true) WITH CHECK (true);

-- 3) Plataforma: solo filas de la empresa de la llave
GRANT SELECT, INSERT, UPDATE ON public.developer_clientes TO platform_app;
GRANT SELECT, INSERT, UPDATE ON public.developer_invitaciones TO platform_app;
GRANT SELECT (phone_number_id, empresa, cliente_id, nombre_cliente, display_phone, verified_name, estado, conectado_en)
  ON public.developer_lineas TO platform_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.developer_clientes', 'public.developer_invitaciones', 'public.developer_lineas'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS platform_app_tenant ON %s', t);
    EXECUTE format(
      'CREATE POLICY platform_app_tenant ON %s TO platform_app '
      'USING (empresa = nullif(current_setting(''app.tenant_id'', true), '''')::int) '
      'WITH CHECK (empresa = nullif(current_setting(''app.tenant_id'', true), '''')::int)', t);
  END LOOP;
END $$;

-- Verificación:
-- SELECT count(*) FROM public.developer_clientes;                                   -- 0
-- SELECT column_name FROM information_schema.columns
--  WHERE table_name IN ('developer_invitaciones','developer_lineas') AND column_name = 'cliente_id';  -- 2 filas
