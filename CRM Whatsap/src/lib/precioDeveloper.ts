// Precio del plan Developer (aprobado por Edy el 03-12-2026).
//
// SOLO para developers y agencias que conectan los WhatsApp de SUS clientes a su propio sistema (n8n, Python,
// Node, PHP…). NO aplica a los clientes con agente de Cadabra (Conversa / Convierte / Controla), que tienen sus
// propios precios (ver cadabra-ia/skills/precios-referencia.md).
//
// Se cobra por número conectado, con precio por tramo según cuántos números tenga el developer (todos los números
// pagan el precio del tramo alcanzado). Meta le cobra los mensajes directo al dueño de cada número: Cadabra no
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

export type CotizacionDeveloper = {
  numeros: number;
  tramo: Tramo;
  precioNumero: number;
  neto: number;
  total: number; // con IVA
  mensajesIncluidos: number;
};

export function tramoDeveloper(numeros: number): Tramo {
  return TRAMOS_DEVELOPER.find((t) => numeros >= t.desde && (t.hasta === null || numeros <= t.hasta)) ?? TRAMOS_DEVELOPER[0];
}

export function cotizarDeveloper(numeros: number): CotizacionDeveloper {
  const tramo = tramoDeveloper(numeros);
  const neto = numeros * tramo.precioNumero;
  return {
    numeros,
    tramo,
    precioNumero: tramo.precioNumero,
    neto,
    total: Math.round(neto * (1 + IVA)),
    mensajesIncluidos: numeros * MENSAJES_POR_NUMERO,
  };
}

export function clp(n: number): string {
  return "$" + n.toLocaleString("es-CL");
}
