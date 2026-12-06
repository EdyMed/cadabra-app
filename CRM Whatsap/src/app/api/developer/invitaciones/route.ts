import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { anularInvitacion, crearInvitacion, getInvitacionesPendientes } from "@/lib/conexionWhatsapp";
import { getCuentaDeveloper, motivoNoConectar } from "@/lib/cuentaDeveloper";

// Enlaces para que el cliente del developer conecte SU WhatsApp desde su propio Facebook.
export async function GET() {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVer(tenant, "desarrolladores")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  return NextResponse.json({ invitaciones: await getInvitacionesPendientes(tenant.empresa) });
}

// Crea una invitación. El enlace completo se devuelve SOLO aquí (en la base queda el hash).
export async function POST(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVer(tenant, "desarrolladores")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const nombreCliente = String(body?.nombre_cliente ?? "").trim();
  if (!nombreCliente || nombreCliente.length > 80) {
    return NextResponse.json({ error: "Escribe el nombre del cliente (máx. 80 caracteres)." }, { status: 400 });
  }
  const bloqueo = motivoNoConectar(await getCuentaDeveloper(tenant.empresa));
  if (bloqueo) return NextResponse.json({ error: bloqueo }, { status: 409 });
  const { token, expiraEn } = await crearInvitacion(tenant.empresa, tenant.nombreEmpresa, nombreCliente, tenant.userId);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return NextResponse.json({ url: `${appUrl}/conectar/${token}`, expira_en: expiraEn });
}

export async function DELETE(req: NextRequest) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!puedeVer(tenant, "desarrolladores")) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "Id inválido." }, { status: 400 });
  await anularInvitacion(tenant.empresa, id);
  return NextResponse.json({ ok: true });
}
