// Prueba gratis del plan Developer (14 días, 1 número). La fuente de verdad es la plataforma (platform.tenants,
// migración 0007): ahí se bloquea la API y la entrega de avisos. El panel la lee para mostrarla y para no abrir la
// ventana de Meta cuando la cuenta no puede conectar otro número.
import { plataforma } from "@/lib/plataforma";

export type CuentaDeveloper = {
  estado: "activa" | "prueba" | "vencida";
  prueba_hasta: string | null;
  dias_restantes: number | null;
  max_lineas: number | null;
  lineas: number;
  puede_conectar: boolean;
  mensajes_prueba?: number | null; // 1.000 enviados por la API durante la prueba (null fuera de prueba)
  enviados_prueba?: number | null;
};

const fmt = (n: number) => n.toLocaleString("es-CL");

// "350 de 1.000 mensajes de prueba enviados" (null si no está en prueba o la plataforma aún no lo informa).
export function textoMensajesPrueba(c: CuentaDeveloper | null): string | null {
  if (!c || c.estado !== "prueba" || c.mensajes_prueba == null) return null;
  return `${fmt(c.enviados_prueba ?? 0)} de ${fmt(c.mensajes_prueba)} mensajes de prueba enviados`;
}

export function sinMensajesDePrueba(c: CuentaDeveloper | null): boolean {
  return !!c && c.estado === "prueba" && c.mensajes_prueba != null && (c.enviados_prueba ?? 0) >= c.mensajes_prueba;
}

export const CONTACTO_CADABRA = "+56 9 9564 9108 o contacto@cadabra.cl";

// null si la plataforma no respondió: en ese caso no se bloquea nada desde el panel (la API igual controla).
export async function getCuentaDeveloper(empresa: number): Promise<CuentaDeveloper | null> {
  const r = await plataforma(`/v1/admin/empresas/${empresa}/cuenta`);
  return r.status === 200 && r.data?.cuenta ? (r.data.cuenta as CuentaDeveloper) : null;
}

// prueba=true: 14 días, 1 número y 1.000 mensajes desde hoy. prueba=false: cuenta activa (pagada), sin plazo; tope de
// 5.000 enviados por número al mes, con avisos al 80 % y 100 % a `correo` (y copia a Cadabra).
export async function configurarPrueba(
  empresa: number,
  nombreEmpresa: string,
  prueba: boolean,
  correo?: string | null
): Promise<CuentaDeveloper> {
  const r = await plataforma(`/v1/admin/empresas/${empresa}/cuenta`, {
    method: "PUT",
    body: JSON.stringify({ prueba, nombre: nombreEmpresa, ...(correo ? { correo } : {}) }),
  });
  if (r.status !== 200) throw new Error(r.data?.detail?.mensaje ?? r.data?.error ?? `La plataforma respondió ${r.status}`);
  return r.data.cuenta as CuentaDeveloper;
}

// Por qué no puede conectar OTRO número (null = sí puede). `yaConectado`: es un número que la empresa ya tiene
// (reconectarlo siempre se permite mientras la prueba no haya vencido).
export function motivoNoConectar(c: CuentaDeveloper | null, yaConectado = false): string | null {
  if (!c) return null;
  if (c.estado === "vencida") {
    return `Tu prueba gratis terminó. Escríbenos al ${CONTACTO_CADABRA} para activar tu plan.`;
  }
  if (!yaConectado && c.max_lineas !== null && c.lineas >= c.max_lineas) {
    return c.estado === "prueba"
      ? `La prueba gratis incluye ${c.max_lineas} número. Escríbenos al ${CONTACTO_CADABRA} para activar tu plan y sumar más.`
      : `Tu plan permite ${c.max_lineas} número(s) conectado(s).`;
  }
  return null;
}
