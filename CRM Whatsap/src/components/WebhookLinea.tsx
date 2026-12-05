"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";

// Dirección del sistema del developer: guardar, ver el secreto de firma, probar, rotar el secreto y ver las últimas
// entregas (llegó / falló y por qué). Sin `linea` es el webhook de la CUENTA (todos los números sin dirección propia,
// más el aviso cliente.conectado); con `linea`, la dirección propia de ese número.
type Webhook = { url: string; activo: boolean; secreto: string; eventos: string[] };
type Entrega = { phone_number_id: string | null; evento_id: string; tipo: string; intento: number; estado: string; http_status: number | null; ms: number | null; error: string | null; creado_en: string };

function hora(f: string) {
  return new Date(f).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function WebhookLinea({ linea, nombres }: { linea?: string; nombres?: Record<string, string> }) {
  const consulta = linea ? `?linea=${linea}` : "";
  const [webhook, setWebhook] = useState<Webhook | null>(null);
  const [cargado, setCargado] = useState(false);
  const [url, setUrl] = useState("");
  const [verSecreto, setVerSecreto] = useState(false);
  const [entregas, setEntregas] = useState<Entrega[]>([]);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function cargarEntregas() {
    const r = await fetch(apiUrl(`/api/developer/entregas${consulta}`));
    if (r.ok) setEntregas((await r.json()).entregas ?? []);
  }

  useEffect(() => {
    (async () => {
      const r = await fetch(apiUrl(`/api/developer/webhook${consulta}`));
      const d = await r.json().catch(() => ({}));
      if (r.ok) { setWebhook(d.webhook); setUrl(d.webhook?.url ?? ""); }
      else setMensaje({ ok: false, texto: d.error ?? "No se pudo leer la configuración." });
      setCargado(true);
      cargarEntregas();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linea]);

  async function llamar(metodo: "PUT" | "POST", cuerpo: object): Promise<any | null> {
    setOcupado(true);
    setMensaje(null);
    try {
      const r = await fetch(apiUrl("/api/developer/webhook"), {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(linea ? { linea } : {}), ...cuerpo }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "No se pudo completar.");
      return d;
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : "No se pudo completar." });
      return null;
    } finally {
      setOcupado(false);
    }
  }

  async function guardar() {
    const d = await llamar("PUT", { url: url.trim() });
    if (d) { setWebhook(d); setMensaje({ ok: true, texto: "Dirección guardada. Copia el secreto en tu sistema y envía una prueba." }); }
  }

  async function probar() {
    const d = await llamar("POST", { accion: "prueba" });
    if (d) {
      setMensaje(d.ok
        ? { ok: true, texto: `Tu sistema recibió la prueba ✓ (respondió ${d.http_status} en ${d.ms} ms)` }
        : { ok: false, texto: `Tu sistema no aceptó la prueba: ${d.error ?? `respondió ${d.http_status}`}` });
      cargarEntregas();
    }
  }

  async function rotar() {
    if (!window.confirm("¿Cambiar el secreto? El actual deja de valer al instante: tendrás que poner el nuevo en tu sistema.")) return;
    const d = await llamar("POST", { accion: "rotar" });
    if (d) { setWebhook(d); setVerSecreto(true); setMensaje({ ok: true, texto: "Secreto nuevo listo. Actualízalo en tu sistema." }); }
  }

  if (!cargado) return <p className="text-[12px] text-tinta-3">Cargando…</p>;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="eyebrow">{linea ? "Dirección propia de este número (opcional)" : "Dirección de tu sistema (webhook)"}</div>
        <p className="text-[11.5px] text-tinta-3 mb-1">
          {linea
            ? "Solo si este cliente va a otro sistema. Si la dejas vacía, usa la dirección de tu cuenta."
            : "Recibe los mensajes de todos tus clientes y el aviso cuando uno conecta su WhatsApp."}{" "}
          Debe empezar con https:// y estar en internet. En n8n, la "Production URL" del nodo Webhook.
        </p>
        <div className="flex flex-wrap gap-2">
          <input className="campo flex-1 min-w-[280px]" placeholder="https://mi-servidor.cl/cadabra" value={url}
            onChange={(e) => setUrl(e.target.value)} />
          <button className="btn-primario" onClick={guardar} disabled={ocupado || !url.trim() || url.trim() === webhook?.url}>
            Guardar
          </button>
        </div>
      </div>

      {webhook && (
        <>
          {!webhook.activo && (
            <p className="text-[11.5px] px-2.5 py-1.5 rounded-[6px]" style={{ background: "var(--alerta-bg)", color: "var(--alerta)" }}>
              Pausado por muchas fallas seguidas. Revisa tu sistema y vuelve a guardar la dirección para reactivarlo.
            </p>
          )}
          <div>
            <div className="eyebrow">Secreto de firma</div>
            <p className="text-[11.5px] text-tinta-3 mb-1">
              Con él tu sistema comprueba que cada aviso viene de Cadabra (encabezado X-Cadabra-Firma).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="text-[12px] text-tinta break-all">{verSecreto ? webhook.secreto : "whsec_••••••••••••••••••••"}</code>
              <button className="btn-secundario" onClick={() => setVerSecreto((v) => !v)}>{verSecreto ? "Ocultar" : "Mostrar"}</button>
              <button className="btn-secundario" onClick={() => navigator.clipboard.writeText(webhook.secreto).catch(() => {})}>Copiar</button>
              <button className="btn-secundario" onClick={rotar} disabled={ocupado}>Cambiar secreto</button>
            </div>
          </div>
          <div>
            <button className="btn-primario" onClick={probar} disabled={ocupado}>{ocupado ? "Enviando…" : "Enviar prueba"}</button>
          </div>
        </>
      )}

      {mensaje && (
        <p className="text-[11.5px] px-2.5 py-1.5 rounded-[6px]"
          style={mensaje.ok ? { background: "var(--exito-bg)", color: "var(--exito)" } : { background: "var(--rojo-bg)", color: "var(--rojo)" }}>
          {mensaje.texto}
        </p>
      )}

      {entregas.length > 0 && (
        <div>
          <div className="flex items-center justify-between">
            <div className="eyebrow">Últimas entregas a tu sistema</div>
            <button className="text-[11.5px] text-tinta-3 hover:underline" onClick={cargarEntregas}>Actualizar</button>
          </div>
          <table className="tabla mt-1">
            <thead><tr><th>Hora</th>{!linea && <th>Cliente</th>}<th>Evento</th><th>Intento</th><th>Resultado</th><th>Detalle</th></tr></thead>
            <tbody>
              {entregas.map((e) => (
                <tr key={`${e.evento_id}-${e.intento}`}>
                  <td className="tnum">{hora(e.creado_en)}</td>
                  {!linea && <td>{(e.phone_number_id && nombres?.[e.phone_number_id]) || e.phone_number_id || "—"}</td>}
                  <td>{e.tipo}</td>
                  <td className="tnum">{e.intento}</td>
                  <td>
                    <span className="pildora" style={e.estado === "ok"
                      ? { background: "var(--exito-bg)", color: "var(--exito)" }
                      : { background: "var(--rojo-bg)", color: "var(--rojo)" }}>
                      {e.estado === "ok" ? "Llegó" : e.estado === "fallido" ? "Falló (sin más intentos)" : "Falló, se reintenta"}
                    </span>
                  </td>
                  <td className="text-tinta-3">{e.error ?? (e.http_status ? `${e.http_status} · ${e.ms} ms` : "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
