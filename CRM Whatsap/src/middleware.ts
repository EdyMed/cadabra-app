import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  COOKIE_ACTIVIDAD,
  COOKIE_INICIO,
  INACTIVIDAD_MS,
  MAXIMO_MS,
  MENSAJE_EXPIRADA,
} from "@/lib/sesionLimite";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

// Refresca la sesión de Supabase, protege las rutas privadas y aplica el límite de
// sesión: 2 h sin uso o 12 h desde que se entró (lib/sesionLimite.ts).
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getSession() lee la sesión de la cookie (solo va a Supabase si el token venció y
  // hay que renovarlo). Antes era getUser(): un viaje a Supabase (EE. UU.) en CADA
  // clic, antes incluso de empezar a armar la página. Aquí solo se decide si mandar
  // a /login; la validación real del usuario la hace getTenant() en el servidor.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const path = request.nextUrl.pathname;
  // /api/*: cada ruta valida su propia sesión con getTenant(). Aquí NUNCA se redirige
  // una llamada a la API (un 307 a /login devuelve HTML y rompe fetch().json() en el
  // cliente); solo se aplica el límite de sesión y, si venció, se responde 401 en JSON.
  const esApi = path.startsWith("/api/");
  const ahora = Date.now();
  const opcionesCookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: Math.ceil(MAXIMO_MS / 1000) + 3600,
  };

  if (session) {
    const inicio = Number(request.cookies.get(COOKIE_INICIO)?.value) || 0;
    const actividad = Number(request.cookies.get(COOKIE_ACTIVIDAD)?.value) || inicio;
    const vencida = inicio > 0 && (ahora - inicio > MAXIMO_MS || ahora - actividad > INACTIVIDAD_MS);

    if (vencida) {
      // Anula la sesión también en Supabase (no solo en el navegador): el token de
      // renovación deja de servir. scope "local" = solo este dispositivo.
      await supabase.auth.signOut({ scope: "local" });
      const salida = esApi
        ? NextResponse.json({ error: MENSAJE_EXPIRADA, sesion_expirada: true }, { status: 401 })
        : NextResponse.redirect(urlLogin(request, true));
      response.cookies.getAll().forEach((c) => salida.cookies.set(c));
      salida.cookies.delete(COOKIE_INICIO);
      salida.cookies.delete(COOKIE_ACTIVIDAD);
      return salida;
    }

    // Cuenta como uso: abrir una página o una acción (POST/PATCH/DELETE). Las consultas
    // GET a la API no cuentan, porque Conversaciones sondea cada 10 s y mantendría viva
    // para siempre una pestaña olvidada. Se reescribe como mucho una vez por minuto.
    const esUso = !esApi || request.method !== "GET";
    if (!inicio) {
      response.cookies.set(COOKIE_INICIO, String(ahora), opcionesCookie);
      response.cookies.set(COOKIE_ACTIVIDAD, String(ahora), opcionesCookie);
    } else if (esUso && ahora - actividad > 60_000) {
      response.cookies.set(COOKIE_ACTIVIDAD, String(ahora), opcionesCookie);
    }
  } else if (request.cookies.get(COOKIE_INICIO)) {
    // Sin sesión (salió o la cerró Supabase): borra los relojes para que el próximo
    // ingreso empiece de cero.
    response.cookies.delete(COOKIE_INICIO);
    response.cookies.delete(COOKIE_ACTIVIDAD);
  }

  if (esApi) return response;

  // /registro: alta pública del plan Developer (prueba gratis). /conectar/[token]: invitación para que el cliente de un developer conecte su WhatsApp (sin cuenta en el panel).
  const esPublica =
    path === "/login" || path === "/registro" || path === "/reset-password" || path.startsWith("/auth") || path.startsWith("/conectar/");

  // Sin sesión y ruta privada -> a /login
  if (!session && !esPublica) {
    const salida = NextResponse.redirect(urlLogin(request, false));
    response.cookies.getAll().forEach((c) => salida.cookies.set(c));
    return salida;
  }
  // Con sesión y en /login -> al dashboard
  if (session && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    const salida = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => salida.cookies.set(c));
    return salida;
  }

  return response;
}

function urlLogin(request: NextRequest, expirada: boolean) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = expirada ? "?expirada=1" : "";
  return url;
}

export const config = {
  // Todo salvo assets estáticos e imágenes. /api/* SÍ pasa (para el límite de sesión),
  // pero el middleware nunca lo redirige: ver `esApi` arriba.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
