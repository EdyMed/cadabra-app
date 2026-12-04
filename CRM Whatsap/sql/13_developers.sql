-- ============================================================
-- 13_developers.sql (03-12-2026) — Plan Developer: varios números por empresa (uno por cliente del developer)
-- Ejecutar UNA vez en Supabase → SQL Editor (como postgres), DESPUÉS de aplicar la migración 0004 de la
-- plataforma (app/cadabra-ai-platform), porque el punto 3 da permiso sobre funciones que crea esa migración.
--
-- No toca nada de lo actual: agente_whatsapp_cuentas y agente_lineas_whatsapp (una empresa = una línea, las
-- usan n8n y las empresas con agente) siguen igual. Las líneas de developer viven aparte.
--
-- 1) developer_lineas: cada número conectado por un developer, con el nombre de SU cliente y el token del
--    negocio de ese cliente (cifrado, igual que agente_whatsapp_cuentas).
-- 2) developer_invitaciones: enlace para que el cliente del developer conecte su WhatsApp desde su propio
--    Facebook. Se guarda solo el hash del enlace; vence a los 7 días y sirve una vez.
-- 3) dashboard_ro puede leer el historial POR LÍNEA (filtro por cliente en Conversaciones) solo a través de
--    dos funciones de la plataforma, que aíslan por empresa.
-- ============================================================

-- 1) Líneas de developers
CREATE TABLE IF NOT EXISTS public.developer_lineas (
  phone_number_id      text PRIMARY KEY,
  empresa              integer NOT NULL,
  nombre_cliente       text NOT NULL,
  waba_id              text NOT NULL,
  business_id          text,
  display_phone        text,
  verified_name        text,
  token_cifrado        text,
  pin_cifrado          text,
  modo                 text NOT NULL DEFAULT 'nuevo' CHECK (modo IN ('nuevo', 'coexistencia')),
  system_user_asignado boolean NOT NULL DEFAULT false,
  estado               text NOT NULL DEFAULT 'conectado',
  ultimo_error         text,
  conectado_por        uuid,          -- usuario del panel; NULL si lo conectó el cliente con una invitación
  invitacion_id        uuid,
  conectado_en         timestamptz NOT NULL DEFAULT now(),
  actualizado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS developer_lineas_empresa ON public.developer_lineas (empresa);
ALTER TABLE public.developer_lineas ENABLE ROW LEVEL SECURITY;   -- sin políticas para anon/authenticated

-- 2) Invitaciones
CREATE TABLE IF NOT EXISTS public.developer_invitaciones (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash       text NOT NULL UNIQUE,      -- sha256 del token del enlace
  empresa          integer NOT NULL,
  nombre_cliente   text NOT NULL,
  nombre_developer text NOT NULL,             -- lo ve el cliente en la página de la invitación
  creado_por       uuid,
  creado_en        timestamptz NOT NULL DEFAULT now(),
  expira_en        timestamptz NOT NULL DEFAULT now() + interval '7 days',
  usado_en         timestamptz,
  phone_number_id  text
);
CREATE INDEX IF NOT EXISTS developer_invitaciones_empresa ON public.developer_invitaciones (empresa);
ALTER TABLE public.developer_invitaciones ENABLE ROW LEVEL SECURITY;

-- El rol del Embedded Signup (lib/conexionWhatsapp.ts) maneja ambas tablas, siempre filtrando por empresa.
GRANT SELECT, INSERT, UPDATE ON public.developer_lineas, public.developer_invitaciones TO dashboard_whatsapp;
DROP POLICY IF EXISTS dashboard_whatsapp_dev_lineas ON public.developer_lineas;
CREATE POLICY dashboard_whatsapp_dev_lineas ON public.developer_lineas
  FOR ALL TO dashboard_whatsapp USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS dashboard_whatsapp_dev_invitaciones ON public.developer_invitaciones;
CREATE POLICY dashboard_whatsapp_dev_invitaciones ON public.developer_invitaciones
  FOR ALL TO dashboard_whatsapp USING (true) WITH CHECK (true);

-- 3) Historial por línea (requiere la migración 0004 de la plataforma)
GRANT USAGE ON SCHEMA platform TO dashboard_ro;
GRANT EXECUTE ON FUNCTION platform.contactos_linea(int, text) TO dashboard_ro;
GRANT EXECUTE ON FUNCTION platform.mensajes_linea(int, text, text) TO dashboard_ro;

-- Verificación:
-- SELECT * FROM public.developer_lineas;          -- 0 filas
-- SELECT * FROM public.developer_invitaciones;    -- 0 filas
-- SET ROLE dashboard_ro; SELECT * FROM platform.contactos_linea(4, '0'); RESET ROLE;   -- 0 filas, sin error
