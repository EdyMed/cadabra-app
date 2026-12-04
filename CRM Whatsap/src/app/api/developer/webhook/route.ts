import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { lineaDelDeveloper } from "@/lib/lineaDeveloper";
import { mensajeError, plataforma } from "@/lib/plataforma";

// Dirección (webhook) del sistema del developer para UNA de sus líneas: ver, guardar, probar y rotar el secreto.
// La línea se valida contra developer_lineas de la empresa de la sesión antes de llamar a la plataforma.
async function contexto(linea: string) {
  const tenant = await getTenant();
  if (!tenant) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  if (!(await lineaDelDeveloper(tenant, linea))) return { error: NextResponse.json({ error: "Línea no encontrada" }, { status: 404 }) };
  return { ruta: `/v1/admin/empresas/${tenant.empresa}/lineas/${linea}/webhook` };
}

function responder(r: { status: number; data: any }, porDefecto: string) {
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, porDefecto) }, { status: r.status });
  return NextResponse.json(r.data);
}

export async function GET(req: NextRequest) {
  const { ruta, error } = await contexto(req.nextUrl.searchParams.get("linea") ?? "");
  if (error) return error;
  return responder(await plataforma(ruta), "No se pudo leer la configuración.");
}

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { ruta, error } = await contexto(String(body?.linea ?? ""));
  if (error) return error;
  const url = String(body?.url ?? "").trim();
  if (!url.startsWith("https://") || url.length > 2000) {
    return NextResponse.json({ error: "La dirección debe empezar con https://" }, { status: 400 });
  }
  return responder(await plataforma(ruta, { method: "PUT", body: JSON.stringify({ url }) }), "No se pudo guardar.");
}

// { linea, accion: "prueba" | "rotar" }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const { ruta, error } = await contexto(String(body?.linea ?? ""));
  if (error) return error;
  if (body?.accion === "prueba") return responder(await plataforma(`${ruta}/prueba`, { method: "POST" }), "No se pudo enviar la prueba.");
  if (body?.accion === "rotar") return responder(await plataforma(`${ruta}/rotar-secreto`, { method: "POST" }), "No se pudo cambiar el secreto.");
  return NextResponse.json({ error: "Acción inválida." }, { status: 400 });
}
