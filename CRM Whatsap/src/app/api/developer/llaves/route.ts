import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { mensajeError, plataforma } from "@/lib/plataforma";

// Llaves de acceso (API keys) de la empresa de la sesión. La llave completa solo viaja en la respuesta del POST.
async function autorizado() {
  const tenant = await getTenant();
  if (!tenant) return { error: NextResponse.json({ error: "No autenticado" }, { status: 401 }) };
  if (!puedeVer(tenant, "desarrolladores")) return { error: NextResponse.json({ error: "No autorizado" }, { status: 403 }) };
  return { tenant };
}

export async function GET() {
  const { tenant, error } = await autorizado();
  if (error) return error;
  const r = await plataforma(`/v1/admin/empresas/${tenant.empresa}/api-keys`);
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, "No se pudieron leer las llaves.") }, { status: r.status });
  return NextResponse.json({ llaves: r.data.llaves });
}

export async function POST(req: NextRequest) {
  const { tenant, error } = await autorizado();
  if (error) return error;
  const body = await req.json().catch(() => null);
  const nombre = String(body?.nombre ?? "").trim();
  const modo = body?.modo === "test" ? "test" : "live";
  if (!nombre || nombre.length > 100) return NextResponse.json({ error: "Ponle un nombre a la llave (ej. n8n producción)." }, { status: 400 });
  const r = await plataforma("/v1/admin/api-keys", {
    method: "POST",
    body: JSON.stringify({ empresa: tenant.empresa, nombre, modo }),
  });
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, "No se pudo crear la llave.") }, { status: r.status });
  return NextResponse.json({ llave: r.data.llave, prefijo: r.data.prefijo, modo: r.data.modo });
}

export async function DELETE(req: NextRequest) {
  const { tenant, error } = await autorizado();
  if (error) return error;
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Id inválido." }, { status: 400 });
  const r = await plataforma(`/v1/admin/empresas/${tenant.empresa}/api-keys/${id}`, { method: "DELETE" });
  if (r.status !== 200) return NextResponse.json({ error: mensajeError(r.data, "No se pudo revocar.") }, { status: r.status });
  return NextResponse.json({ ok: true });
}
