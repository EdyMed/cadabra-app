"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BASE_PATH, apiUrl } from "@/lib/api";

// Página PÚBLICA (ver middleware.ts): registro del plan Developer con prueba gratis de 14 días y 1 número.
// La landing (sección Plataforma) enlaza aquí: https://panel…/crm/registro
export default function RegistroPage() {
  const inicio = useRef(Date.now());
  const [f, setF] = useState({ nombre: "", empresa: "", email: "", whatsapp: "", uso: "", sitio: "" });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState<string | null>(null);

  useEffect(() => {
    inicio.current = Date.now();
  }, []);

  const cambiar = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((v) => ({ ...v, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const res = await fetch(apiUrl("/api/registro"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, ms: Date.now() - inicio.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No pudimos crear tu cuenta. Intenta de nuevo.");
        return;
      }
      setListo(f.email);
    } catch {
      setError("No pudimos conectar. Revisa tu internet e intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center px-4 py-10 tema-oscuro">
      {/* Fondo y tarjeta oscuros como la landing (clase tema-oscuro); borde cyan en la tarjeta */}
      <div className="w-full flex flex-col items-center gap-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${BASE_PATH}/cadabra-logo.png`} alt="Cadabra" className="h-[34px] w-auto" />
      <div className="w-full max-w-[380px] aparecer panel p-7">

        {listo ? (
          <>
            <h1 className="titulo-pagina mb-2">¡Listo! Revisa tu correo</h1>
            <p className="text-[13px] text-tinta-2 mb-3">
              Te enviamos a <strong>{listo}</strong> un enlace para definir tu contraseña.
            </p>
            <p className="text-[12px] text-tinta-3 mb-5">
              Tu prueba gratis de 14 días, con 1 número y 1.000 mensajes, ya está activa. Al entrar, ve a <strong>Desarrolladores</strong>{" "}
              para conectar tu WhatsApp y crear tu llave de acceso. Si no ves el correo, revisa la carpeta de spam.
            </p>
            <Link href="/login" className="btn-primario w-full text-center">
              Ir al panel
            </Link>
          </>
        ) : (
          <>
            <h1 className="titulo-pagina mb-1">Prueba gratis 14 días</h1>
            <p className="text-[12px] text-tinta-3 mb-6">
              Conecta 1 número de WhatsApp a tu CRM o tu sistema (n8n, Make o tu código), con 1.000 mensajes incluidos. Sin tarjeta.
            </p>

            <form onSubmit={onSubmit} className="flex flex-col gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">Tu nombre</span>
                <input required maxLength={80} autoComplete="name" value={f.nombre} onChange={cambiar("nombre")} className="campo" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">Empresa o nombre comercial</span>
                <input required maxLength={80} autoComplete="organization" value={f.empresa} onChange={cambiar("empresa")} className="campo" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">Correo</span>
                <input
                  required
                  type="email"
                  maxLength={120}
                  autoComplete="email"
                  value={f.email}
                  onChange={cambiar("email")}
                  className="campo"
                  placeholder="tu@correo.cl"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">WhatsApp (opcional)</span>
                <input
                  type="tel"
                  maxLength={20}
                  autoComplete="tel"
                  value={f.whatsapp}
                  onChange={cambiar("whatsapp")}
                  className="campo"
                  placeholder="+56 9 1234 5678"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">¿Para qué lo usarás? (opcional)</span>
                <textarea maxLength={300} rows={2} value={f.uso} onChange={cambiar("uso")} className="campo" />
              </label>

              {/* Campo trampa para bots: invisible para personas. */}
              <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                <label>
                  Sitio web
                  <input tabIndex={-1} autoComplete="off" value={f.sitio} onChange={cambiar("sitio")} />
                </label>
              </div>

              {error && (
                <p className="text-[12px] px-2.5 py-2 rounded-[6px]" style={{ background: "var(--rojo-bg)", color: "var(--rojo)" }}>
                  {error}
                </p>
              )}

              <button type="submit" disabled={enviando} className="btn-primario mt-1 w-full">
                {enviando ? "Creando tu cuenta…" : "Crear mi cuenta gratis"}
              </button>
              <p className="text-[11px] text-tinta-3 text-center">
                ¿Ya tienes cuenta?{" "}
                <Link href="/login" className="underline">
                  Ingresa aquí
                </Link>
              </p>
            </form>
          </>
        )}
      </div>
      </div>
    </main>
  );
}
