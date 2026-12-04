"use client";

import { useEffect, useRef, useState } from "react";

// Embedded Signup de Meta (v5) como hook, para las pantallas del plan Developer (Desarrolladores y la invitación
// pública /conectar/[token]). Misma configuración que components/ConectarWhatsapp.tsx, que no se tocó para no
// arriesgar el flujo de las empresas con agente.
//
// Meta entrega dos cosas por separado: el código (callback de FB.login, vive 30 s) y los IDs de la cuenta y del
// número (postMessage desde facebook.com). Cuando están ambas se llama a `enviar`.

const APP_ID = process.env.NEXT_PUBLIC_META_APP_ID ?? "";
const CONFIG_ID = process.env.NEXT_PUBLIC_META_ES_CONFIG_ID ?? "";
const VERSION = "v23.0";
const EXTRAS = { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3", version: "v5" };

export type SesionMeta = { waba_id: string; phone_number_id?: string; business_id?: string; is_on_biz_app?: boolean };
export type EnviarConexion = (code: string, sesion: SesionMeta) => Promise<void>;

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

function normalizarSesion(data: any): SesionMeta | null {
  const waba = data?.waba_id ?? (Array.isArray(data?.messaging_account_ids) ? data.messaging_account_ids[0] : undefined);
  if (!waba) return null;
  return { waba_id: String(waba), phone_number_id: data?.phone_number_id, business_id: data?.business_id, is_on_biz_app: data?.is_on_biz_app === true };
}

function cargarSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.FB) return resolve();
    window.fbAsyncInit = () => {
      window.FB.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: false, version: VERSION });
      resolve();
    };
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/es_LA/sdk.js";
    s.async = true;
    s.defer = true;
    s.crossOrigin = "anonymous";
    s.onerror = () => reject(new Error("No se pudo cargar la ventana de Meta (¿bloqueador de anuncios? prueba en una ventana de incógnito)."));
    document.body.appendChild(s);
  });
}

export function useEmbeddedSignup() {
  const [estado, setEstado] = useState<"idle" | "abriendo" | "conectando">("idle");
  const [error, setError] = useState<string | null>(null);
  const codigo = useRef<string | null>(null);
  const sesion = useRef<SesionMeta | null>(null);
  const enviar = useRef<EnviarConexion | null>(null);
  const configurado = !!APP_ID && !!CONFIG_ID;

  async function completar() {
    if (!codigo.current || !sesion.current || !enviar.current) return;
    const code = codigo.current, datos = sesion.current, fn = enviar.current;
    codigo.current = null;
    sesion.current = null;
    setEstado("conectando");
    try {
      await fn(code, datos);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo conectar.");
    } finally {
      setEstado("idle");
    }
  }

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (!ev.origin.endsWith("facebook.com")) return;
      let msg: any;
      try {
        msg = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
      } catch {
        return;
      }
      if (msg?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (msg.event === "FINISH" || msg.event === "FINISH_ONLY_WABA" || msg.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        const s = normalizarSesion(msg.data);
        if (!s) { setEstado("idle"); setError("Meta no devolvió la cuenta de WhatsApp."); return; }
        if (msg.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") s.is_on_biz_app = true;
        sesion.current = s;
        completar();
      } else if (msg.event === "CANCEL") {
        setEstado("idle");
        setError(msg.data?.current_step ? "Cerraste la ventana de Meta antes de terminar." : null);
      } else if (msg.event === "ERROR") {
        setEstado("idle");
        setError(msg.data?.error_message ?? "Meta reportó un error en la conexión.");
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function abrir(fn: EnviarConexion) {
    enviar.current = fn;
    setError(null);
    setEstado("abriendo");
    try {
      await cargarSdk();
    } catch (e) {
      setEstado("idle");
      setError(e instanceof Error ? e.message : "No se pudo cargar la ventana de Meta.");
      return;
    }
    window.FB.login(
      (resp: any) => {
        const code = resp?.authResponse?.code;
        if (!code) { setEstado("idle"); return; }
        codigo.current = code;
        completar();
      },
      { config_id: CONFIG_ID, response_type: "code", override_default_response_type: true, extras: EXTRAS }
    );
  }

  return { estado, error, setError, configurado, abrir };
}
