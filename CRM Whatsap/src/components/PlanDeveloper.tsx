import type { LineaDeveloper } from "@/lib/conexionWhatsapp";
import type { UsoLinea } from "@/lib/metrics";
import { textoMensajesPrueba, type CuentaDeveloper } from "@/lib/cuentaDeveloper";
import { MENSAJES_POR_NUMERO, TRAMOS_DEVELOPER, clp, cotizarDeveloper, textoDesglose } from "@/lib/precioDeveloper";

// Plan Developer: cuánto paga (por número conectado, por tramos: ver lib/precioDeveloper) y cuánto lleva usado cada número este mes
// contra los mensajes incluidos. Solo para el plan Developer; los planes con agente usan GaugeConsumo.

function colorUso(pct: number) {
  return pct >= 100 ? "var(--rojo)" : pct >= 80 ? "var(--alerta)" : "var(--verde)";
}

export default function PlanDeveloper({
  lineas,
  uso,
  cuenta = null,
  compacto = false,
}: {
  lineas: LineaDeveloper[];
  uso: UsoLinea[] | null; // null = no se pudo leer el consumo
  cuenta?: CuentaDeveloper | null; // prueba gratis: no se muestra precio a pagar
  compacto?: boolean;
}) {
  const enPrueba = cuenta?.estado === "prueba";
  const vencida = cuenta?.estado === "vencida";
  const conectadas = lineas.filter((l) => l.estado === "conectado");
  const cot = cotizarDeveloper(conectadas.length);
  const porLinea = new Map((uso ?? []).map((u) => [u.phoneNumberId, u]));
  const enviadosTotal = conectadas.reduce((s, l) => s + (porLinea.get(l.phoneNumberId)?.enviados ?? 0), 0);

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-4 datos-plan">
        <div>
          <div className="eyebrow">Plan</div>
          <div className="text-[13px] text-tinta">
            {enPrueba ? `Developer · Prueba gratis (${cuenta?.dias_restantes} día(s))` : vencida ? "Developer · Prueba terminada" : `Developer · ${cot.tramo.nombre}`}
          </div>
        </div>
        <div>
          <div className="eyebrow">Números conectados</div>
          <div className="text-[13px] text-tinta tnum">{conectadas.length}</div>
        </div>
        <div>
          <div className="eyebrow">Cálculo</div>
          <div className="text-[13px] text-tinta tnum">
            {enPrueba ? "Gratis durante la prueba" : conectadas.length ? textoDesglose(cot) : `${clp(cot.precioNumero)} + IVA por número`}
          </div>
        </div>
        <div>
          <div className="eyebrow">Total del mes</div>
          <div className="text-[13px] text-tinta tnum">
            {enPrueba ? "$0" : conectadas.length ? `${clp(cot.neto)} + IVA` : "—"}
          </div>
        </div>
      </div>

      <p className="text-[11.5px] text-tinta-3 mt-2.5">
        {enPrueba && `La prueba incluye ${cuenta?.max_lineas ?? 1} número, ${(cuenta?.mensajes_prueba ?? 1000).toLocaleString("es-CL")} mensajes enviados y todas las funciones${textoMensajesPrueba(cuenta ?? null) ? ` (llevas ${textoMensajesPrueba(cuenta ?? null)})` : ""}. Al activar tu plan, pagas según estos precios. `}
        Incluye {MENSAJES_POR_NUMERO.toLocaleString("es-CL")} mensajes enviados por número al mes (te avisamos por
        correo al 80 % y al 100 %; al llegar al 100 % ese número no envía más hasta el mes siguiente). Meta cobra sus
        mensajes directo en la cuenta de cada cliente; Cadabra no agrega recargo.
        {conectadas.length > 0 && ` Este mes: ${enviadosTotal.toLocaleString("es-CL")} de ${cot.mensajesIncluidos.toLocaleString("es-CL")} enviados.`}
      </p>

      {conectadas.length > 0 && (
        <div className="mt-3.5 flex flex-col gap-2.5">
          {uso === null && <p className="text-[11.5px] text-tinta-3">No fue posible leer el consumo de este mes.</p>}
          {uso !== null &&
            conectadas.map((l) => {
              const u = porLinea.get(l.phoneNumberId);
              const enviados = u?.enviados ?? 0;
              const pct = Math.min(100, Math.round((enviados / MENSAJES_POR_NUMERO) * 100));
              return (
                <div key={l.phoneNumberId}>
                  <div className="flex items-baseline justify-between gap-3 mb-1">
                    <span className="text-[12px] text-tinta truncate">
                      {l.nombreCliente}
                      <span className="text-tinta-3 tnum"> · {l.displayPhone ?? l.phoneNumberId}</span>
                    </span>
                    <span className="text-[11.5px] text-tinta-3 tnum flex-shrink-0">
                      {enviados.toLocaleString("es-CL")} / {MENSAJES_POR_NUMERO.toLocaleString("es-CL")} enviados
                      {u?.recibidos ? ` · ${u.recibidos.toLocaleString("es-CL")} recibidos` : ""}
                    </span>
                  </div>
                  <div className="barra">
                    <span style={{ width: `${pct}%`, background: colorUso(pct) }} />
                  </div>
                  {!enPrueba && enviados >= MENSAJES_POR_NUMERO && (
                    <p className="text-[11px] mt-1" style={{ color: "var(--rojo)" }}>
                      Llegó a los {MENSAJES_POR_NUMERO.toLocaleString("es-CL")} mensajes: la API no envía por este número hasta
                      el 1 del próximo mes (se siguen recibiendo). Para ampliarlo, escríbenos.
                    </p>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {!compacto && (
        <div className="mt-4 pt-3 divisor">
          <div className="eyebrow mb-1.5">Precio por número, por tramos</div>
          <div className="grid gap-2 sm:grid-cols-3">
            {TRAMOS_DEVELOPER.map((t) => (
              <div
                key={t.nombre}
                className="px-3 py-2 rounded-[6px]"
                style={{
                  background: "var(--card-2)",
                  border: `1px solid ${t.nombre === cot.tramo.nombre ? "var(--verde)" : "var(--linea)"}`,
                }}
              >
                <div className="text-[12px] text-tinta">
                  {t.nombre} · {t.hasta ? `números ${t.desde} a ${t.hasta}` : `número ${t.desde} en adelante`}
                </div>
                <div className="text-[12px] text-tinta-2 tnum">{clp(t.precioNumero)} + IVA por número</div>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] text-tinta-3 mt-2">
            Cada número paga el precio de su tramo. Ejemplo: con 7 números pagas 4 × {clp(TRAMOS_DEVELOPER[0].precioNumero)} + 3 ×{" "}
            {clp(TRAMOS_DEVELOPER[1].precioNumero)} = {clp(cotizarDeveloper(7).neto)} + IVA al mes.
          </p>
          <a
            href="https://wa.me/56995649108?text=Hola%2C%20tengo%20dudas%20sobre%20mi%20plan%20Developer"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secundario inline-block mt-3"
          >
            Hablar con Cadabra
          </a>
        </div>
      )}
    </div>
  );
}
