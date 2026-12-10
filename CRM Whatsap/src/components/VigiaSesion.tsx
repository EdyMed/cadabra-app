"use client";

import { useEffect } from "react";
import { apiUrl, BASE_PATH } from "@/lib/api";

// Vigila la sesión desde el navegador:
//  - si la persona está usando la página (clics, teclas, scroll) sin cambiar de
//    página, avisa al servidor cada 5 min para que no se cierre por inactividad;
//  - cada 2 min pregunta si la sesión sigue vigente; si venció (2 h sin uso o
//    12 h en total), lleva a /login con el aviso "Tu sesión expiró".
const CADA_CHEQUEO = 2 * 60 * 1000;
const CADA_LATIDO = 5 * 60 * 1000;

export default function VigiaSesion() {
  useEffect(() => {
    let ultimaInteraccion = Date.now();
    let ultimoLatido = Date.now();
    const marcar = () => { ultimaInteraccion = Date.now(); };
    const eventos = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }));

    const t = setInterval(async () => {
      const ahora = Date.now();
      const usando = ahora - ultimaInteraccion < CADA_LATIDO;
      const metodo = usando && ahora - ultimoLatido >= CADA_LATIDO ? "POST" : "GET";
      try {
        const r = await fetch(apiUrl("/api/sesion"), { method: metodo, cache: "no-store" });
        if (metodo === "POST" && r.ok) ultimoLatido = ahora;
        if (r.status === 401) window.location.href = `${BASE_PATH}/login?expirada=1`;
      } catch {
        // Sin red: se reintenta en el próximo chequeo.
      }
    }, CADA_CHEQUEO);

    return () => {
      clearInterval(t);
      eventos.forEach((e) => window.removeEventListener(e, marcar));
    };
  }, []);

  return null;
}
