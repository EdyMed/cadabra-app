"use client";

import { useEffect, useState } from "react";
import { apiUrl, BASE_PATH } from "@/lib/api";
import { useEmbeddedSignup } from "@/lib/useEmbeddedSignup";

// Página PÚBLICA de invitación: el cliente de un developer conecta su WhatsApp desde su propio Facebook, sin
// crear una cuenta en el panel. Solo vale con un enlace vigente (7 días, un uso).

type Info = { nombre_cliente: string; nombre_developer: string };

export default function ConectarPorInvitacion({ params }: { params: { token: string } }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [invalida, setInvalida] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const meta = useEmbeddedSignup();
  const url = apiUrl(`/api/conectar/${encodeURIComponent(params.token)}`);

  useEffect(() => {
    fetch(url)
      .then(async (r) => {
        const d = await r.json();
        if (r.ok) setInfo(d);
        else setInvalida(d.error ?? "Invitación no válida.");
      })
      .catch(() => setInvalida("No se pudo cargar la invitación. Revisa tu conexión e inténtalo de nuevo."));
  }, [url]);

  function conectar() {
    meta.abrir(async (code, sesion) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, ...sesion }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo conectar.");
      setListo(data.numero ?? "tu número");
    });
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="panel p-6 w-full max-w-[520px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${BASE_PATH}/cadabra-logo.png`} alt="Cadabra" className="h-[26px] w-auto mb-5" />

        {!info && !invalida && <p className="text-[13px] text-tinta-2">Cargando invitación…</p>}

        {invalida && (
          <>
            <h1 className="text-[18px] font-semibold text-tinta">Enlace no válido</h1>
            <p className="text-[13px] text-tinta-2 mt-2">{invalida}</p>
          </>
        )}

        {info && listo && (
          <>
            <h1 className="text-[18px] font-semibold text-tinta">¡Listo! Tu WhatsApp quedó conectado ✓</h1>
            <p className="text-[13px] text-tinta-2 mt-2">
              El número {listo} ya está conectado con {info.nombre_developer}. Puedes cerrar esta página.
            </p>
          </>
        )}

        {info && !listo && (
          <>
            <h1 className="text-[18px] font-semibold text-tinta">Conecta el WhatsApp de {info.nombre_cliente}</h1>
            <p className="text-[13px] text-tinta-2 mt-2">
              <b className="text-tinta">{info.nombre_developer}</b> te invitó a conectar tu WhatsApp para atender a tus
              clientes desde su sistema, a través de Cadabra (proveedor tecnológico de Meta).
            </p>
            <ol className="text-[12.5px] text-tinta-2 mt-3 list-decimal pl-5 flex flex-col gap-1">
              <li>Presiona el botón y entra con <b className="text-tinta">tu</b> Facebook (el del dueño del número).</li>
              <li>Elige o crea tu cuenta de empresa y escribe tu número de WhatsApp.</li>
              <li>Si ese número ya usa la app WhatsApp Business, Meta te mostrará un código QR para escanear desde la app: tu app sigue funcionando.</li>
              <li>Agrega un medio de pago en Meta: los mensajes los cobra Meta directamente a tu cuenta.</li>
            </ol>
            <button className="btn-primario mt-4" onClick={conectar} disabled={meta.estado !== "idle" || !meta.configurado}>
              {meta.estado === "abriendo" ? "Abriendo Meta…" : meta.estado === "conectando" ? "Conectando…" : "Conectar mi WhatsApp"}
            </button>
            {meta.error && (
              <p className="mt-3 text-[12px] px-2.5 py-1.5 rounded-[6px]" style={{ background: "var(--rojo-bg)", color: "var(--rojo)" }}>
                {meta.error}
              </p>
            )}
            <p className="text-[11.5px] text-tinta-3 mt-4">
              Este enlace es personal y sirve una sola vez. Si no esperabas esta invitación, no hagas nada.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
