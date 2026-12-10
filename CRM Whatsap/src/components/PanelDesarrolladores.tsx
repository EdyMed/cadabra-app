"use client";

import { Fragment, useState } from "react";
import { apiUrl } from "@/lib/api";
import { useEmbeddedSignup } from "@/lib/useEmbeddedSignup";
import LlavesAcceso from "@/components/LlavesAcceso";
import WebhookLinea from "@/components/WebhookLinea";
import type { InvitacionPendiente, LineaDeveloper } from "@/lib/conexionWhatsapp";

// Plan Developer: los números de los clientes del developer. Dos formas de sumar uno:
//   - "Conectar yo": el developer abre la ventana de Meta (necesita el Facebook del dueño del número);
//   - "Crear enlace": se lo manda a su cliente, que conecta su WhatsApp desde su propio Facebook.
//   - por API: su sistema crea el cliente (POST /v1/clientes) y pide el enlace (POST /v1/clientes/{id}/enlace).
// Cada número nuevo se SUMA a los anteriores (aquí no rige "una empresa = una línea").
// Arriba de la tabla va el webhook de la CUENTA: recibe los mensajes de todos los números sin dirección propia.

function fecha(f: string) {
  return new Date(f).toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });
}

export default function PanelDesarrolladores({
  lineasIniciales,
  invitacionesIniciales,
  bloqueo = null,
}: {
  lineasIniciales: LineaDeveloper[];
  invitacionesIniciales: InvitacionPendiente[];
  bloqueo?: string | null; // prueba gratis vencida o tope de números: no puede sumar otro (el servidor igual lo controla)
}) {
  const [lineas, setLineas] = useState(lineasIniciales);
  const [invitaciones, setInvitaciones] = useState(invitacionesIniciales);
  const [nombre, setNombre] = useState("");
  const [enlace, setEnlace] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [editando, setEditando] = useState<{ pnid: string; nombre: string } | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);   // línea con su webhook desplegado
  const meta = useEmbeddedSignup();

  const nombreOk = nombre.trim().length > 0 && nombre.trim().length <= 80;
  const ocupado = meta.estado !== "idle";

  async function recargarInvitaciones() {
    const r = await fetch(apiUrl("/api/developer/invitaciones"));
    if (r.ok) setInvitaciones((await r.json()).invitaciones);
  }

  function conectarYo() {
    if (!nombreOk) return meta.setError("Escribe primero el nombre del cliente.");
    setAvisos([]);
    setEnlace(null);
    const nombreCliente = nombre.trim();
    meta.abrir(async (code, sesion) => {
      const res = await fetch(apiUrl("/api/whatsapp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, ...sesion, nombre_cliente: nombreCliente }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo conectar.");
      setLineas((ls) => [...ls.filter((l) => l.phoneNumberId !== data.linea.phoneNumberId), data.linea]
        .sort((a, b) => a.nombreCliente.localeCompare(b.nombreCliente)));
      setAvisos(data.avisos ?? []);
      setNombre("");
    });
  }

  async function crearEnlace() {
    if (!nombreOk) return meta.setError("Escribe primero el nombre del cliente.");
    meta.setError(null);
    setCopiado(false);
    const res = await fetch(apiUrl("/api/developer/invitaciones"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre_cliente: nombre.trim() }),
    });
    const data = await res.json();
    if (!res.ok) return meta.setError(data.error ?? "No se pudo crear el enlace.");
    setEnlace(data.url);
    setNombre("");
    recargarInvitaciones();
  }

  async function copiar() {
    if (!enlace) return;
    await navigator.clipboard.writeText(enlace).catch(() => {});
    setCopiado(true);
  }

  async function anular(id: string) {
    if (!window.confirm("¿Anular esta invitación? El enlace dejará de funcionar.")) return;
    await fetch(apiUrl(`/api/developer/invitaciones?id=${id}`), { method: "DELETE" });
    recargarInvitaciones();
  }

  async function guardarNombre() {
    if (!editando) return;
    const nuevo = editando.nombre.trim();
    if (!nuevo) return;
    const res = await fetch(apiUrl("/api/developer/lineas"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone_number_id: editando.pnid, nombre_cliente: nuevo }),
    });
    if (res.ok) setLineas((ls) => ls.map((l) => (l.phoneNumberId === editando.pnid ? { ...l, nombreCliente: nuevo } : l)));
    setEditando(null);
  }

  return (
    <div className="flex flex-col gap-4">
    <div className="grid gap-4 items-start xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
    {/* Arriba: sumar un número (izquierda) y las llaves de la API (derecha) */}
    <div className="flex flex-col gap-4 min-w-0">
      {/* Sumar un número */}
      <div className="panel p-5">
        <div className="cabecera-panel">
        <h2 className="titulo-seccion">Conectar el WhatsApp de un cliente</h2>
        <p className="text-[12.5px] text-tinta-3 mt-1">
          Escribe el nombre de tu cliente. Puedes conectar tú su número (necesitas entrar con el Facebook del dueño)
          o crear un enlace para que él lo conecte desde su celular o computador. Puede ser un número nuevo o el que ya
          usa en la app WhatsApp Business, que sigue funcionando.
        </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="campo w-[260px]"
            placeholder="Nombre del cliente (ej. Panadería Juanita)"
            value={nombre}
            maxLength={80}
            onChange={(e) => setNombre(e.target.value)}
          />
          <button className="btn-primario" onClick={crearEnlace} disabled={ocupado || !nombreOk || !!bloqueo}>
            Crear enlace de invitación
          </button>
          <button className="btn-secundario" onClick={conectarYo} disabled={ocupado || !nombreOk || !meta.configurado || !!bloqueo}>
            {meta.estado === "abriendo" ? "Abriendo Meta…" : meta.estado === "conectando" ? "Conectando…" : "Conectar yo"}
          </button>
        </div>

        {bloqueo && (
          <p className="mt-3 text-[11.5px] px-2.5 py-1.5 rounded-[6px]" style={{ background: "var(--alerta-bg)", color: "var(--tinta-2)" }}>
            {bloqueo}
          </p>
        )}

        {enlace && (
          <div className="mt-3 px-3 py-2.5 rounded-[6px]" style={{ background: "var(--card-2)", border: "1px solid var(--linea)" }}>
            <div className="eyebrow">Envíale este enlace a tu cliente · vence en 7 días · sirve una vez</div>
            <div className="mt-1 flex items-center gap-2">
              <code className="text-[12px] text-tinta break-all flex-1">{enlace}</code>
              <button className="btn-secundario" onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar"}</button>
            </div>
          </div>
        )}

        {avisos.length > 0 && (
          <ul className="mt-3 text-[11.5px] px-3 py-2 rounded-[6px] list-disc pl-6" style={{ background: "var(--alerta-bg)", color: "var(--tinta-2)" }}>
            {avisos.map((a) => <li key={a}>{a}</li>)}
          </ul>
        )}
        {meta.error && (
          <p className="mt-3 text-[11.5px] px-2.5 py-1.5 rounded-[6px]" style={{ background: "var(--rojo-bg)", color: "var(--rojo)" }}>
            {meta.error}
          </p>
        )}
      </div>

    </div>

    {/* Columna lateral: llaves de acceso */}
    <div className="flex flex-col gap-4 min-w-0">
      <LlavesAcceso />
    </div>
    </div>

      {/* Números conectados */}
      <div className="panel p-5">
        <div className="cabecera-panel"><h2 className="titulo-seccion">Números de tus clientes ({lineas.length})</h2></div>
        {lineas.length === 0 ? (
          <p className="text-[12.5px] text-tinta-3">Aún no conectas ningún número.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla">
              <thead>
                <tr><th>Cliente</th><th>Número</th><th>Tipo</th><th>Conectó</th><th>Desde</th><th>Estado</th><th></th></tr>
              </thead>
              <tbody>
                {lineas.map((l) => (
                  <Fragment key={l.phoneNumberId}>
                  <tr>
                    <td>
                      {editando?.pnid === l.phoneNumberId ? (
                        <span className="flex gap-1.5">
                          <input className="campo py-1 w-[180px]" value={editando.nombre} maxLength={80} autoFocus
                            onChange={(e) => setEditando({ ...editando, nombre: e.target.value })}
                            onKeyDown={(e) => { if (e.key === "Enter") guardarNombre(); if (e.key === "Escape") setEditando(null); }} />
                          <button className="btn-secundario" onClick={guardarNombre}>Guardar</button>
                        </span>
                      ) : (
                        <button className="text-tinta font-semibold hover:underline" title="Cambiar nombre"
                          onClick={() => setEditando({ pnid: l.phoneNumberId, nombre: l.nombreCliente })}>
                          {l.nombreCliente}
                        </button>
                      )}
                      {l.verifiedName && <div className="text-[11px] text-tinta-3">{l.verifiedName}</div>}
                      {l.idExterno && <div className="text-[11px] text-tinta-3">Tu ID: {l.idExterno}</div>}
                    </td>
                    <td className="tnum">
                      {l.displayPhone ?? "—"}
                      <div className="text-[11px] text-tinta-3">ID {l.phoneNumberId}</div>
                    </td>
                    <td>{l.modo === "coexistencia" ? "Con app WhatsApp Business" : "Solo API"}</td>
                    <td>{l.porInvitacion ? "Tu cliente (enlace)" : "Tú"}</td>
                    <td>{fecha(l.conectadoEn)}</td>
                    <td>
                      {l.ultimoError ? (
                        <span className="pildora" title={l.ultimoError} style={{ background: "var(--alerta-bg)", color: "var(--tinta-2)" }}>
                          Conectado con avisos
                        </span>
                      ) : (
                        <span className="pildora" style={{ background: "var(--exito-bg)", color: "var(--exito)" }}>Conectado</span>
                      )}
                    </td>
                    <td className="text-right">
                      <button className="btn-secundario" onClick={() => setAbierta(abierta === l.phoneNumberId ? null : l.phoneNumberId)}>
                        {abierta === l.phoneNumberId ? "Cerrar" : "Dirección propia"}
                      </button>
                    </td>
                  </tr>
                  {abierta === l.phoneNumberId && (
                    <tr>
                      <td colSpan={7} style={{ background: "var(--card-2)" }}>
                        <div className="py-2"><WebhookLinea linea={l.phoneNumberId} /></div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invitaciones pendientes */}
      {invitaciones.length > 0 && (
        <div className="panel p-5">
          <div className="cabecera-panel"><h2 className="titulo-seccion">Invitaciones pendientes</h2></div>
          <div className="overflow-x-auto"><table className="tabla">
            <thead><tr><th>Cliente</th><th>Creada</th><th>Vence</th><th></th></tr></thead>
            <tbody>
              {invitaciones.map((i) => (
                <tr key={i.id}>
                  <td>{i.nombreCliente}</td>
                  <td>{fecha(i.creadoEn)}</td>
                  <td>{fecha(i.expiraEn)}</td>
                  <td className="text-right"><button className="btn-secundario" onClick={() => anular(i.id)}>Anular</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="text-[11.5px] text-tinta-3 mt-2">Por seguridad, el enlace solo se muestra al crearlo. Si lo perdiste, anula y crea otro.</p>
        </div>
      )}

      {/* Webhook de la cuenta: todos los clientes van a la misma dirección, salvo los que tengan una propia */}
      <div className="panel p-5">
        <div className="cabecera-panel">
        <h2 className="titulo-seccion">Tu sistema (webhook de la cuenta)</h2>
        <p className="text-[12.5px] text-tinta-3 mt-1">
          Una sola dirección para todos tus clientes: cada aviso trae el número y el cliente al que corresponde.
        </p>
        </div>
        <WebhookLinea nombres={Object.fromEntries(lineas.map((l) => [l.phoneNumberId, l.nombreCliente]))} />
      </div>
    </div>
  );
}
