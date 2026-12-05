import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { lineaDelDeveloper } from "@/lib/lineaDeveloper";
import { puedeVer } from "@/lib/plan";
import { mensajeError, plataforma } from "@/lib/plataforma";

// Últimas entregas de eventos al sistema del developer (log: llegó / falló y por qué): de una línea o, sin `linea`,
// de toda la cuenta.
export async function GET(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const linea = req.nextUrl.searchParams.get("linea") ?? "";
  if (linea ? !(await lineaDelDeveloper(tenant, linea)) : !puedeVer(tenant, "desarrolladores")) {
    return NextResponse.json({ error: "Línea no encontrada" }, { status: 404 });
  }
  const filtro = linea ? `&linea=${linea}` : "";
  const r = await plataforma(`/v1/admin/empresas/${tenant.empresa}/webhook/entregas?limite=20${filtro}`);
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, "No se pudo leer el registro.") }, { status: r.status });
  return NextResponse.json({ entregas: r.data.entregas });
}
