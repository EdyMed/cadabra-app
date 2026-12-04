import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { lineaDelDeveloper } from "@/lib/lineaDeveloper";
import { mensajeError, plataforma } from "@/lib/plataforma";

// Últimas entregas de eventos al sistema del developer para una línea (log: llegó / falló y por qué).
export async function GET(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const linea = req.nextUrl.searchParams.get("linea") ?? "";
  if (!(await lineaDelDeveloper(tenant, linea))) return NextResponse.json({ error: "Línea no encontrada" }, { status: 404 });
  const r = await plataforma(`/v1/admin/empresas/${tenant.empresa}/webhook/entregas?limite=20&linea=${linea}`);
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, "No se pudo leer el registro.") }, { status: r.status });
  return NextResponse.json({ entregas: r.data.entregas });
}
