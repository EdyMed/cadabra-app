import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

// Refresca la sesión de Supabase y protege las rutas privadas.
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
  const user = session ? true : null;

  const path = request.nextUrl.pathname;
  // /registro: alta pública del plan Developer (prueba gratis). /conectar/[token]: invitación para que el cliente de un developer conecte su WhatsApp (sin cuenta en el panel).
  const esPublica =
    path === "/login" || path === "/registro" || path === "/reset-password" || path.startsWith("/auth") || path.startsWith("/conectar/");

  // Sin sesión y ruta privada -> a /login
  if (!user && !esPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  // Con sesión y en /login -> al dashboard
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Todo salvo assets estáticos, API interna de Next y /api/* (cada API route valida
  // su propia sesión con getTenant() — si el middleware también intercepta /api/*, un
  // 307 a /login devuelve HTML en vez de JSON y rompe fetch().json() en el cliente,
  // como pasó con "Failed to execute 'json': Unexpected end of JSON input").
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
