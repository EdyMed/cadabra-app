import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Latido de la sesión (lo llama components/VigiaSesion.tsx).
//   GET:  ¿sigue vigente? No cuenta como uso.
//   POST: el usuario está usando la página (clics/teclas) sin cambiar de página;
//         el middleware lo cuenta como actividad y extiende el plazo de 2 h.
// Si el límite venció, el middleware responde 401 antes de llegar aquí.
export const dynamic = "force-dynamic";

async function vigente() {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Sin sesión.", sesion_expirada: true }, { status: 401 });
}

export const GET = vigente;
export const POST = vigente;
