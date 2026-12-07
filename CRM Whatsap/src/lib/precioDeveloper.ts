// Precio del plan Developer (aprobado por Edy el 03-12-2026).
//
// SOLO para developers y agencias que conectan los WhatsApp de SUS clientes a su propio sistema (n8n, Python,
// Node, PHP…). NO aplica a los clientes con agente de Cadabra (Conversa / Convierte / Controla), que tienen sus
// propios precios (ver cadabra-ia/skills/precios-referencia.md).
//
// Se cobra por número conectado, POR TRAMOS (decisión de Edy, 06-12-2026): los números 1 a 4 pagan $14.990, del 5 al
// 19 pagan $11.990 y del 20 en adelante $8.990 (como los tramos del impuesto a la renta). Así el total nunca baja al
// agregar un número (con "todos al precio del tramo alcanzado", 19 números costaban más que 20). Meta le cobra los mensajes directo al dueño de cada número: Cadabra no
// pone recargo. Referencia de mercado (03-12-2026): Wuaps ~US$20 por conexión, 360dialog €49 por número,
// Chattigo desde US$195 + 10% sobre Meta, Treble desde US$399.

export const MENSAJES_POR_NUMERO = 5000; // enviados vía API por número al mes, incluidos en el plan
export const IVA = 0.19;

export type Tramo = { nombre: string; desde: number; hasta: number | null; precioNumero: number };

export const TRAMOS_DEVELOPER: Tramo[] = [
  { nombre: "Inicio", desde: 1, hasta: 4, precioNumero: 14990 },
  { nombre: "Agencia", desde: 5, hasta: 19, precioNumero: 11990 },
  { nombre: "Volumen", desde: 20, hasta: null, precioNumero: 8990 },
];

export type LineaDesglose = { tramo: Tramo; cantidad: number; subtotal: number };

export type CotizacionDeveloper = {
  numeros: number;
  tramo: Tramo; // tramo al que llegó (el del último número)
  precioNumero: number; // precio de cada número nuevo que agregue (el del tramo alcanzado)
  desglose: LineaDesglose[]; // cuántos números caen en cada tramo
  neto: number;
  total: number; // con IVA
  mensajesIncluidos: number;
};

export function tramoDeveloper(numeros: number): Tramo {
  return TRAMOS_DEVELOPER.find((t) => numeros >= t.desde && (t.hasta === null || numeros <= t.hasta)) ?? TRAMOS_DEVELOPER[0];
}

export function cotizarDeveloper(numeros: number): CotizacionDeveloper {
  const tramo = tramoDeveloper(numeros);
  const desglose: LineaDesglose[] = [];
  for (const t of TRAMOS_DEVELOPER) {
    const cantidad = Math.max(0, Math.min(numeros, t.hasta ?? Infinity) - t.desde + 1);
    if (cantidad > 0) desglose.push({ tramo: t, cantidad, subtotal: cantidad * t.precioNumero });
  }
  const neto = desglose.reduce((s, d) => s + d.subtotal, 0);
  return {
    numeros,
    tramo,
    precioNumero: tramo.precioNumero,
    desglose,
    neto,
    total: Math.round(neto * (1 + IVA)),
    mensajesIncluidos: numeros * MENSAJES_POR_NUMERO,
  };
}

// "4 × $14.990 + 3 × $11.990" (para mostrar cómo se llegó al total).
export function textoDesglose(c: CotizacionDeveloper): string {
  return c.desglose.map((d) => `${d.cantidad} × ${clp(d.tramo.precioNumero)}`).join(" + ");
}

export function clp(n: number): string {
  return "$" + n.toLocaleString("es-CL");
}
