import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { getConversaciones, getConversacionesLinea } from "@/lib/metrics";
import { lineaDelDeveloper } from "@/lib/lineaDeveloper";

// Lista de conversaciones para el sondeo del panel: sin esto, el estado de cada
// hilo (quién espera vendedor, si el bot está activo) solo se refresca al
// recargar la página.
// ?linea=<phone_number_id> (plan Developer): solo las de ese número/cliente.
export async function GET(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const linea = req.nextUrl.searchParams.get("linea");
  if (linea) {
    if (!(await lineaDelDeveloper(tenant, linea))) return NextResponse.json({ error: "Línea no encontrada" }, { status: 404 });
    return NextResponse.json({ conversaciones: await getConversacionesLinea(tenant.empresa, linea) });
  }

  const conversaciones = await getConversaciones(tenant.empresa);
  return NextResponse.json({ conversaciones });
}
