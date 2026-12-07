import { NextRequest, NextResponse } from "next/server";
import { PLANES } from "@/lib/plan";
import { getTenant } from "@/lib/tenant";
import { cambiarPlan, correoDeEmpresa, setActivo } from "@/lib/admin";
import { configurarPrueba } from "@/lib/cuentaDeveloper";

const PLANES_VALIDOS: string[] = PLANES;

export async function PATCH(req: NextRequest, { params }: { params: { empresa: string } }) {
  const tenant = await getTenant();
  if (!tenant) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!tenant.isAdmin) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const empresa = Number(params.empresa);
  if (!Number.isInteger(empresa) || empresa <= 0) {
    return NextResponse.json({ error: "empresa inválida" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);

  if (typeof body?.plan === "string") {
    if (!PLANES_VALIDOS.includes(body.plan)) {
      return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
    }
    await cambiarPlan(empresa, body.plan);
  }

  if (typeof body?.activo === "boolean") {
    await setActivo(empresa, body.activo);
  }

  // Plan Developer: true = prueba gratis de 14 días con 1 número desde hoy; false = plan activo (pagado).
  if (typeof body?.prueba === "boolean") {
    try {
      // El correo del developer va a la plataforma para los avisos de consumo (80 % y 100 %).
      const correo = await correoDeEmpresa(empresa).catch(() => null);
      await configurarPrueba(empresa, String(body?.nombre_empresa ?? ""), body.prueba, correo);
    } catch (e) {
      return NextResponse.json({ error: `No se pudo cambiar la prueba: ${e instanceof Error ? e.message : "error"}` }, { status: 502 });
    }
  }

  return NextResponse.json({ ok: true });
}
