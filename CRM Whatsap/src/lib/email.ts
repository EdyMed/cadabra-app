// Envío de correo vía Resend (API directa, mismo patrón que el proyecto LicitaCadabra
// — supabase/functions/procesar-alertas y avisar-vencimiento-plan). Se usa en vez del
// email nativo de Supabase Auth (que depende de tener SMTP configurado, sin confirmar).
export async function enviarEmailBienvenida(params: {
  email: string;
  nombreEmpresa: string;
  linkDefinirPassword: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    console.error("RESEND_API_KEY o RESEND_FROM_EMAIL no configurados");
    return false;
  }

  const { email, nombreEmpresa, linkDefinirPassword } = params;

  const cuerpo = `
    <h2 style="color:#1a7a4c">Bienvenido a Cadabra CRM</h2>
    <p>Se creó el panel de <strong>${nombreEmpresa}</strong> en Cadabra CRM — el sistema que gestiona los leads que capta tu Agente WhatsApp.</p>
    <p>Para entrar, primero define tu contraseña:</p>
    <br>
    <a href="${linkDefinirPassword}"
       style="background:#1a7a4c;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:bold">
      Definir mi contraseña →
    </a>
    <br><br>
    <small style="color:#999">Si no esperabas este correo, puedes ignorarlo.</small>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: email,
        subject: `Bienvenido a Cadabra CRM — ${nombreEmpresa}`,
        html: cuerpo,
      }),
    });
    if (!res.ok) {
      console.error("Error Resend HTTP:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("Error enviando email de bienvenida:", e);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Registro público del plan Developer (página /registro).

function esc(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function enviarResend(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    console.error("RESEND_API_KEY o RESEND_FROM_EMAIL no configurados");
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html }),
    });
    if (!res.ok) {
      console.error("Error Resend HTTP:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("Error enviando email:", e);
    return false;
  }
}

// Bienvenida al developer que se registró solo: link para definir contraseña + prueba gratis.
export async function enviarEmailBienvenidaDeveloper(params: {
  email: string;
  nombre: string;
  nombreEmpresa: string;
  linkDefinirPassword: string;
  dias: number;
}): Promise<boolean> {
  const { email, nombre, nombreEmpresa, linkDefinirPassword, dias } = params;
  const html = `
    <h2 style="color:#0E8C87">Bienvenido a la Plataforma Cadabra</h2>
    <p>Hola ${esc(nombre)}, creamos la cuenta de <strong>${esc(nombreEmpresa)}</strong>.</p>
    <p>Tienes <strong>${dias} días de prueba gratis con 1 número de WhatsApp y 1.000 mensajes</strong>: conéctalo, crea tu llave de
    acceso (API key) y recibe los mensajes en tu propio sistema (n8n, Make, tu código o tu CRM).</p>
    <p>Para entrar, primero define tu contraseña:</p>
    <br>
    <a href="${linkDefinirPassword}"
       style="background:#0E8C87;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:bold">
      Definir mi contraseña →
    </a>
    <br><br>
    <p>Luego, en el panel, entra a <strong>Desarrolladores</strong> para conectar tu número y crear tu llave.</p>
    <p>¿Dudas? Escríbenos al +56 9 9564 9108 o a contacto@cadabra.cl.</p>
    <small style="color:#999">Si no te registraste en Cadabra, puedes ignorar este correo.</small>
  `;
  return enviarResend(email, `Tu prueba gratis de Cadabra — ${nombreEmpresa}`, html);
}

// Aviso interno a Cadabra por cada registro nuevo. Destino: AVISO_REGISTROS_EMAIL (por defecto contacto@cadabra.cl).
export async function enviarAvisoRegistro(params: {
  nombre: string;
  nombreEmpresa: string;
  email: string;
  whatsapp?: string;
  uso?: string;
  empresa: number;
  pruebaIniciada: boolean;
}): Promise<boolean> {
  const destino = process.env.AVISO_REGISTROS_EMAIL || "contacto@cadabra.cl";
  const p = params;
  const fila = (k: string, v: string) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#666">${k}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`;
  const html = `
    <h3 style="color:#0E8C87">Nuevo registro en la Plataforma (plan Developer)</h3>
    <table>
      ${fila("Nombre", p.nombre)}
      ${fila("Empresa", p.nombreEmpresa)}
      ${fila("Correo", p.email)}
      ${p.whatsapp ? fila("WhatsApp", p.whatsapp) : ""}
      ${p.uso ? fila("Para qué lo usará", p.uso) : ""}
      ${fila("N° empresa en el panel", String(p.empresa))}
      ${fila("Prueba de 14 días", p.pruebaIniciada ? "iniciada" : "NO se pudo iniciar — iníciala en Empresas")}
    </table>
    <p>Lo puedes ver en el panel → Empresas.</p>
  `;
  return enviarResend(destino, `Nuevo registro Developer: ${p.nombreEmpresa}`, html);
}

// Aviso a Cadabra: se llegó al máximo de registros del día y los siguientes están viendo "intenta más tarde".
export async function enviarAvisoTopeRegistros(tope: number): Promise<boolean> {
  const destino = process.env.AVISO_REGISTROS_EMAIL || "contacto@cadabra.cl";
  const html = `
    <h3 style="color:#B4232A">Se alcanzó el máximo de ${tope} registros en 24 horas</h3>
    <p>Desde ahora, quien intente registrarse en la prueba gratis ve "intenta en una hora". Puede ser una buena
    noticia (mucho interés) o un intento de abuso: revisa los registros recientes en el panel → Empresas.</p>
    <p>Si es interés real, se puede subir el tope (TOTAL_DIA en app/api/registro/route.ts).</p>
  `;
  return enviarResend(destino, `⚠️ Tope de registros diarios alcanzado (${tope})`, html);
}
