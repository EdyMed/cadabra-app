import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Tenant = {
  userId: string;
  email: string;
  empresa: number;
  nombreEmpresa: string;
  isAdmin: boolean;
  plan: string | null;
};

/**
 * Resuelve la empresa del usuario autenticado.
 * Lee la sesión de Supabase y consulta la tabla de mapeo `dashboard_usuarios`
 * (auth_user_id -> empresa, nombre_empresa). Devuelve null si no hay sesión o mapeo.
 *
 * Envuelta en React cache(): dentro de una misma petición el layout y la página
 * comparten el resultado (antes cada uno hacía su propio getUser + consulta a Supabase).
 */
export const getTenant = cache(async (): Promise<Tenant | null> => {
  const supabase = createClient();

  // El id del usuario se lee del token de la cookie (sin red) para lanzar EN PARALELO
  // la validación con Supabase Auth (getUser) y la consulta de su empresa. Antes iban
  // una tras otra: dos viajes a EE. UU. seguidos por cada cambio de página.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const idDelToken = idDeToken(session?.access_token);
  if (!idDelToken) return null;

  const [{ data: { user } }, { data, error }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("dashboard_usuarios")
      .select("empresa, nombre_empresa, is_admin, activo, plan")
      .eq("auth_user_id", idDelToken)
      .single(),
  ]);
  // getUser() valida el token contra Supabase Auth: si no coincide, no hay sesión.
  if (!user || user.id !== idDelToken) return null;

  if (error || !data) return null;
  if (data.activo === false) return null; // cliente suspendido -> tratar como sin sesión

  return {
    userId: user.id,
    email: user.email ?? "",
    empresa: data.empresa,
    nombreEmpresa: data.nombre_empresa ?? "tu negocio",
    isAdmin: data.is_admin === true,
    plan: data.plan,
  };
});

/** `sub` del JWT de la sesión, sin verificarlo (lo verifica getUser en paralelo). */
function idDeToken(token?: string): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(Buffer.from(payload, "base64").toString("utf8"));
    return typeof json.sub === "string" ? json.sub : null;
  } catch {
    return null;
  }
}
