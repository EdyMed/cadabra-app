import { NextRequest, NextResponse } from "next/server";
import { conectarLineaDeveloper, leerInvitacion } from "@/lib/conexionWhatsapp";
import { MetaError } from "@/lib/whatsapp";
import { getCuentaDeveloper, motivoNoConectar } from "@/lib/cuentaDeveloper";

// PÚBLICA (sin sesión): la usa el cliente de un developer desde el enlace de invitación. Lo único que autoriza
// es el token del enlace (vigente 7 días, un solo uso). La empresa sale de la invitación, nunca del navegador.

const NO_VALIDA = "Esta invitación no existe, ya se usó o venció. Pide un enlace nuevo a quien te la envió.";

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const inv = await leerInvitacion(params.token);
  if (!inv) return NextResponse.json({ error: NO_VALIDA }, { status: 404 });
  // Al cliente del developer no se le habla de planes ni pruebas: solo que pida un enlace nuevo.
  if (motivoNoConectar(await getCuentaDeveloper(inv.empresa))) {
    return NextResponse.json({ error: `Este enlace ya no está disponible. Pide uno nuevo a ${inv.nombreDeveloper}.` }, { status: 410 });
  }
  return NextResponse.json({ nombre_cliente: inv.nombreCliente, nombre_developer: inv.nombreDeveloper });
}

export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  const inv = await leerInvitacion(params.token);
  if (!inv) return NextResponse.json({ error: NO_VALIDA }, { status: 404 });

  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? "").trim();
  const wabaId = String(body?.waba_id ?? "").trim();
  const phoneNumberId = body?.phone_number_id ? String(body.phone_number_id).trim() : null;
  const businessId = body?.business_id ? String(body.business_id).trim() : null;
  if (!code || code.length > 2048) return NextResponse.json({ error: "Falta el código de Meta." }, { status: 400 });
  if (!/^\d{5,25}$/.test(wabaId)) return NextResponse.json({ error: "ID de cuenta de WhatsApp inválido." }, { status: 400 });
  if (phoneNumberId && !/^\d{5,25}$/.test(phoneNumberId)) return NextResponse.json({ error: "ID de número inválido." }, { status: 400 });
  if (businessId && !/^\d{5,25}$/.test(businessId)) return NextResponse.json({ error: "ID de portafolio inválido." }, { status: 400 });

  try {
    const { linea } = await conectarLineaDeveloper({
      empresa: inv.empresa, nombreEmpresa: inv.nombreDeveloper, nombreCliente: inv.nombreCliente,
      authUserId: null, invitacionId: inv.id, code, wabaId, phoneNumberId, businessId,
      coexistencia: body?.is_on_biz_app === true,
    });
    // Al cliente solo se le confirma su número: los avisos técnicos los ve el developer en su panel.
    return NextResponse.json({ ok: true, numero: linea.displayPhone });
  } catch (e) {
    const status = e instanceof MetaError ? 502 : 500;
    const mensaje = e instanceof Error ? e.message : "No se pudo conectar.";
    // Límite de la prueba / del plan del developer: al cliente final, un mensaje neutro (no le corresponde).
    if (/prueba gratis|Tu plan permite/.test(mensaje)) {
      return NextResponse.json({ error: `Este enlace ya no está disponible. Pide uno nuevo a ${inv.nombreDeveloper}.` }, { status: 410 });
    }
    return NextResponse.json({ error: mensaje }, { status });
  }
}
