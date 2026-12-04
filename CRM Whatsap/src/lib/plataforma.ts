// Llamadas del panel (servidor) a la API de administración de la plataforma Cadabra
// (app/cadabra-ai-platform, encabezado X-Cadabra-Admin). La empresa SIEMPRE la pone quien llama, desde la sesión.

export type RespuestaPlataforma = { status: number; data: any };

export async function plataforma(path: string, init: RequestInit = {}): Promise<RespuestaPlataforma> {
  const clave = process.env.PLATAFORMA_ADMIN_CLAVE;
  if (!clave) return { status: 503, data: { error: "Falta PLATAFORMA_ADMIN_CLAVE en el servidor del panel." } };
  const base = (process.env.PLATAFORMA_URL || "https://plataforma.appcadabra.cl").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", "X-Cadabra-Admin": clave, ...(init.headers ?? {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  } catch (e) {
    console.error("[plataforma]", path, e);
    return { status: 502, data: { error: "No se pudo contactar a la plataforma. Intenta de nuevo en un momento." } };
  }
}

// Mensaje legible a partir de un error de FastAPI ({detail: {mensaje}} o {detail: "..."}) o del panel ({error}).
export function mensajeError(data: any, porDefecto: string): string {
  const d = data?.detail;
  if (typeof d === "string") return d;
  if (d?.mensaje) return d.mensaje;
  if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg);
  return data?.error ?? porDefecto;
}
