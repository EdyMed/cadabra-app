import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { crearTenant, siguienteEmpresaId } from "@/lib/admin";
import { configurarPrueba } from "@/lib/cuentaDeveloper";
import { enviarAvisoRegistro, enviarAvisoTopeRegistros, enviarEmailBienvenidaDeveloper } from "@/lib/email";

// Registro PÚBLICO del plan Developer (página /registro). Crea la cuenta y parte al instante con la prueba gratis
// (14 días, 1 número, 1.000 mensajes). A Cadabra le llega un correo por cada registro (AVISO_REGISTROS_EMAIL).
//
// Anti-abuso (el panel corre en un solo contenedor, así que basta memoria local):
//   - campo trampa "sitio" oculto: si viene lleno es un bot → se responde "ok" sin crear nada;
//   - tiempo mínimo de llenado (3 s);
//   - máximo 3 registros por IP cada hora y 100 registros por día en total (al llegar a 100, aviso a Cadabra);
//   - un correo = una cuenta (Supabase Auth no deja repetir el correo).

const DIAS_PRUEBA = 14;
const MIN_MS_LLENADO = 3000;
const POR_IP_HORA = 3;
const TOTAL_DIA = 100;

const porIp = new Map<string, number[]>();
let delDia: number[] = [];
let avisoTopeEn = 0;

function permitido(ip: string): boolean {
  const ahora = Date.now();
  delDia = delDia.filter((t) => ahora - t < 86_400_000);
  const lista = (porIp.get(ip) ?? []).filter((t) => ahora - t < 3_600_000);
  if (delDia.length >= TOTAL_DIA) {
    // Tope diario alcanzado: puede ser éxito (mucha gente) o abuso. Un aviso a Cadabra cada 24 h como máximo.
    if (ahora - avisoTopeEn > 86_400_000) {
      avisoTopeEn = ahora;
      void enviarAvisoTopeRegistros(TOTAL_DIA);
    }
    return false;
  }
  if (lista.length >= POR_IP_HORA) return false;
  lista.push(ahora);
  porIp.set(ip, lista);
  delDia.push(ahora);
  return true;
}

// Evita que dos registros simultáneos tomen el mismo número de empresa (MAX+1).
let cola: Promise<unknown> = Promise.resolve();
function enSerie<T>(fn: () => Promise<T>): Promise<T> {
  const r = cola.then(fn, fn);
  cola = r.catch(() => undefined);
  return r;
}

const texto = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });

  // Bot: campo trampa lleno o formulario enviado demasiado rápido → respuesta igual a la de éxito.
  if (texto(body.sitio, 200) || Number(body.ms ?? 0) < MIN_MS_LLENADO) {
    return NextResponse.json({ ok: true });
  }

  const nombre = texto(body.nombre, 80);
  const nombreEmpresa = texto(body.empresa, 80);
  const email = texto(body.email, 120).toLowerCase();
  const whatsapp = texto(body.whatsapp, 20).replace(/[^\d+]/g, "");
  const uso = texto(body.uso, 300);

  if (nombre.length < 2) return NextResponse.json({ error: "Escribe tu nombre." }, { status: 400 });
  if (nombreEmpresa.length < 2) return NextResponse.json({ error: "Escribe el nombre de tu empresa." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: "Revisa tu correo, no parece válido." }, { status: 400 });
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "?";
  if (!permitido(ip)) {
    return NextResponse.json(
      { error: "Recibimos muchos registros seguidos. Intenta en una hora o escríbenos a contacto@cadabra.cl." },
      { status: 429 }
    );
  }

  // 1) Usuario Auth (correo ya confirmado: el link para definir contraseña llega a ese correo, así que solo
  //    quien controla el correo puede entrar).
  const admin = createAdminClient();
  const { data: creado, error: errCrear } = await admin.auth.admin.createUser({
    email,
    password: randomBytes(24).toString("base64url"),
    email_confirm: true,
  });
  if (errCrear || !creado?.user) {
    const repetido = errCrear && (errCrear.status === 422 || /already|registered|exists/i.test(errCrear.message));
    if (repetido) {
      return NextResponse.json(
        { error: "Ese correo ya tiene una cuenta. Ingresa al panel o usa “¿Olvidaste tu contraseña?”." },
        { status: 409 }
      );
    }
    console.error("registro: createUser", errCrear);
    return NextResponse.json({ error: "No pudimos crear tu cuenta. Intenta de nuevo en unos minutos." }, { status: 500 });
  }
  const userId = creado.user.id;

  // 2) Link para definir la contraseña (lo enviamos nosotros por Resend).
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { data: linkData, error: errLink } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: `${appUrl}/reset-password` },
  });

  // 3) Empresa con plan Developer. Si falla, se borra el usuario para que pueda reintentar con el mismo correo.
  let empresa: number;
  try {
    if (errLink || !linkData?.properties?.action_link) throw new Error(errLink?.message ?? "sin link");
    empresa = await enSerie(async () => {
      const n = await siguienteEmpresaId();
      await crearTenant({ authUserId: userId, empresa: n, nombreEmpresa, plan: "Developer" });
      return n;
    });
  } catch (e) {
    console.error("registro: crear empresa", e);
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    return NextResponse.json({ error: "No pudimos crear tu cuenta. Intenta de nuevo en unos minutos." }, { status: 500 });
  }

  // 4) Prueba gratis. Si la plataforma no responde, la cuenta queda creada y Cadabra la inicia a mano (va en el aviso).
  let pruebaIniciada = true;
  try {
    await configurarPrueba(empresa, nombreEmpresa, true, email);
  } catch (e) {
    pruebaIniciada = false;
    console.error("registro: iniciar prueba", e);
  }

  // 5) Correos: bienvenida al developer y aviso a Cadabra.
  const enviado = await enviarEmailBienvenidaDeveloper({
    email,
    nombre,
    nombreEmpresa,
    linkDefinirPassword: linkData!.properties!.action_link,
    dias: DIAS_PRUEBA,
  });
  await enviarAvisoRegistro({
    nombre,
    nombreEmpresa,
    email,
    whatsapp: whatsapp || undefined,
    uso: uso || undefined,
    empresa,
    pruebaIniciada,
  });

  return NextResponse.json({ ok: true, emailEnviado: enviado });
}
