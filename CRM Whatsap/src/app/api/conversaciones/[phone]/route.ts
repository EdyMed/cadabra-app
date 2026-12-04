import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { getMensajes, getMensajesLinea } from "@/lib/metrics";
import { lineaDelDeveloper } from "@/lib/lineaDeveloper";

export async function GET(req: NextRequest, { params }: { params: { phone: string } }) {
  const tenant = await getTenant();
  if (!tenant) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  // ?linea=<phone_number_id> (plan Developer): el hilo de ese contacto solo en ese número.
  const linea = req.nextUrl.searchParams.get("linea");
  if (linea) {
    if (!(await lineaDelDeveloper(tenant, linea))) return NextResponse.json({ error: "Línea no encontrada" }, { status: 404 });
    return NextResponse.json({ mensajes: await getMensajesLinea(tenant.empresa, linea, params.phone) });
  }

  const mensajes = await getMensajes(tenant.empresa, params.phone);
  return NextResponse.json({ mensajes });
}
