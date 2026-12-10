"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";

// Llaves de acceso (API keys) del developer. La llave completa se muestra UNA vez, al crearla.
type Llave = { id: string; nombre: string; prefijo: string; modo: "live" | "test"; creado_en: string; ultimo_uso: string | null };

const API_BASE = "https://plataforma.appcadabra.cl";

function fecha(f: string | null) {
  return f ? new Date(f).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "Nunca";
}

export default function LlavesAcceso() {
  const [llaves, setLlaves] = useState<Llave[] | null>(null);
  const [nombre, setNombre] = useState("");
  const [modo, setModo] = useState<"live" | "test">("test");
  const [nueva, setNueva] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function cargar() {
    const r = await fetch(apiUrl("/api/developer/llaves"));
    const d = await r.json().catch(() => ({}));
    if (r.ok) setLlaves(d.llaves);
    else { setLlaves([]); setError(d.error ?? "No se pudieron leer las llaves."); }
  }
  useEffect(() => { cargar(); }, []);

  async function crear() {
    setOcupado(true);
    setError(null);
    setCopiado(false);
    try {
      const r = await fetch(apiUrl("/api/developer/llaves"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nombre.trim(), modo }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "No se pudo crear la llave.");
      setNueva(d.llave);
      setNombre("");
      cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear la llave.");
    } finally {
      setOcupado(false);
    }
  }

  async function revocar(l: Llave) {
    if (!window.confirm(`¿Revocar la llave "${l.nombre}"? Los sistemas que la usen dejarán de funcionar al instante.`)) return;
    const r = await fetch(apiUrl(`/api/developer/llaves?id=${l.id}`), { method: "DELETE" });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? "No se pudo revocar.");
    cargar();
  }

  return (
    <div className="panel p-5">
      <div className="cabecera-panel">
      <h2 className="titulo-seccion">Llaves de acceso (API)</h2>
      <p className="text-[12.5px] text-tinta-3 mt-1">
        Tu sistema usa una llave para pedirle a Cadabra que envíe mensajes:{" "}
        <code className="text-tinta">Authorization: Bearer cbr_…</code> contra <code className="text-tinta">{API_BASE}</code>.
        Una llave sirve para todos los números de tus clientes. Las de <b className="text-tinta">prueba</b> simulan los
        envíos sin mandar nada a WhatsApp.
      </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input className="campo flex-1 min-w-[180px]" placeholder="Nombre (ej. n8n producción)" value={nombre} maxLength={100}
          onChange={(e) => setNombre(e.target.value)} />
        <select className="campo w-auto cursor-pointer" value={modo} onChange={(e) => setModo(e.target.value as "live" | "test")}>
          <option value="test">De prueba (cbr_test_)</option>
          <option value="live">Real (cbr_live_)</option>
        </select>
        <button className="btn-primario" onClick={crear} disabled={ocupado || !nombre.trim()}>
          {ocupado ? "Creando…" : "Crear llave"}
        </button>
      </div>

      {nueva && (
        <div className="mt-3 px-3 py-2.5 rounded-[6px]" style={{ background: "var(--alerta-bg)", border: "1px solid var(--linea)" }}>
          <div className="eyebrow" style={{ color: "var(--alerta)" }}>Cópiala ahora: no se vuelve a mostrar</div>
          <div className="mt-1 flex items-center gap-2">
            <code className="text-[12px] text-tinta break-all flex-1">{nueva}</code>
            <button className="btn-secundario" onClick={async () => { await navigator.clipboard.writeText(nueva).catch(() => {}); setCopiado(true); }}>
              {copiado ? "Copiada ✓" : "Copiar"}
            </button>
            <button className="btn-secundario" onClick={() => setNueva(null)}>Listo</button>
          </div>
        </div>
      )}

      {error && (
        <p className="mt-3 text-[11.5px] px-2.5 py-1.5 rounded-[6px]" style={{ background: "var(--rojo-bg)", color: "var(--rojo)" }}>{error}</p>
      )}

      {llaves === null ? (
        <p className="text-[12px] text-tinta-3 mt-3">Cargando…</p>
      ) : llaves.length > 0 && (
        <div className="overflow-x-auto mt-3"><table className="tabla">
          <thead><tr><th>Nombre</th><th>Llave</th><th>Tipo</th><th>Último uso</th><th></th></tr></thead>
          <tbody>
            {llaves.map((l) => (
              <tr key={l.id}>
                <td className="font-semibold text-tinta">{l.nombre}</td>
                <td><code>{l.prefijo}</code></td>
                <td>{l.modo === "test" ? "Prueba" : "Real"}</td>
                <td>{fecha(l.ultimo_uso)}</td>
                <td className="text-right"><button className="btn-secundario" onClick={() => revocar(l)}>Revocar</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </div>
  );
}
