import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { getLineasDeveloper, renombrarLineaDeveloper } from "@/lib/conexionWhatsapp";

// Números de los clientes del developer (plan Developer). Siempre de la empresa de la sesión.
export async function GET() {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVer(tenant, "desarrolladores")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  return NextResponse.json({ lineas: await getLineasDeveloper(tenant.empresa) });
}

// Cambia el nombre del cliente de una línea.
export async function PATCH(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVer(tenant, "desarrolladores")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const pnid = String(body?.phone_number_id ?? "");
  const nombre = String(body?.nombre_cliente ?? "").trim();
  if (!/^\d{5,25}$/.test(pnid) || !nombre || nombre.length > 80) {
    return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const ok = await renombrarLineaDeveloper(tenant.empresa, pnid, nombre);
  return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: "Línea no encontrada." }, { status: 404 });
}
