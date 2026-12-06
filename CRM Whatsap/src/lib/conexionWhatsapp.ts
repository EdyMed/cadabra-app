import { whatsappPool } from "@/lib/db";
import { cifrar, descifrar } from "@/lib/cifrado";
import { graph, GRAPH_VERSION, MetaError } from "@/lib/whatsapp";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { CONTACTO_CADABRA, getCuentaDeveloper, motivoNoConectar } from "@/lib/cuentaDeveloper";

// Embedded Signup: el cliente conecta SU cuenta de WhatsApp Business desde el
// panel. Meta devuelve un código (canjeable una sola vez por un token del
// negocio) y los IDs de la WABA y del número que eligió. Aquí se completa la
// conexión, se registra la línea en la plataforma (motor de código) y, si no se
// puede, queda en n8n.

export type CuentaWhatsapp = {
  empresa: number;
  wabaId: string;
  businessId: string | null;
  phoneNumberId: string | null;
  displayPhone: string | null;
  verifiedName: string | null;
  systemUserAsignado: boolean;
  estado: string;
  ultimoError: string | null;
  conectadoEn: string;
  modo: "nuevo" | "coexistencia";
};

export async function getCuentaWhatsapp(empresa: number): Promise<CuentaWhatsapp | null> {
  const res = await whatsappPool.query(
    `SELECT empresa, waba_id, business_id, phone_number_id, display_phone, verified_name,
            system_user_asignado, estado, ultimo_error, conectado_en::text AS conectado_en,
            COALESCE(to_jsonb(c) ->> 'modo', 'nuevo') AS modo
       FROM public.agente_whatsapp_cuentas c WHERE empresa = $1`,
    [empresa]
  );
  const r = res.rows[0];
  if (!r) return null;
  return {
    empresa: r.empresa,
    wabaId: r.waba_id,
    businessId: r.business_id,
    phoneNumberId: r.phone_number_id,
    displayPhone: r.display_phone,
    verifiedName: r.verified_name,
    systemUserAsignado: r.system_user_asignado,
    estado: r.estado,
    ultimoError: r.ultimo_error,
    conectadoEn: r.conectado_en,
    modo: r.modo === "coexistencia" ? "coexistencia" : "nuevo",
  };
}

// Número que el agente atiende hoy para la empresa (agente_lineas_whatsapp activo). Puede existir sin fila en
// agente_whatsapp_cuentas: p. ej. Sofía, cuya línea se configuró a mano antes del Embedded Signup.
export type LineaActiva = { phoneNumberId: string; numero: string | null };

export async function getLineaActiva(empresa: number): Promise<LineaActiva | null> {
  const res = await whatsappPool.query(
    `SELECT phone_number_id, whatsapp_display FROM public.agente_lineas_whatsapp
      WHERE empresa = $1 AND activo ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
    [empresa]
  );
  const r = res.rows[0];
  if (!r) return null;
  const d = String(r.whatsapp_display ?? "").replace(/\D/g, "");
  const numero = /^569\d{8}$/.test(d) ? `+56 9 ${d.slice(3, 7)} ${d.slice(7)}` : d ? `+${d}` : null;
  return { phoneNumberId: r.phone_number_id, numero };
}

// Token del negocio (descifrado) para llamar a la Graph API sobre SU WABA.
export async function getTokenCuenta(empresa: number): Promise<{ wabaId: string; token: string } | null> {
  const res = await whatsappPool.query(
    `SELECT waba_id, token_cifrado FROM public.agente_whatsapp_cuentas
      WHERE empresa = $1 AND estado = 'conectado' AND token_cifrado IS NOT NULL`,
    [empresa]
  );
  const r = res.rows[0];
  return r ? { wabaId: r.waba_id, token: descifrar(r.token_cifrado) } : null;
}

async function canjearCodigo(code: string): Promise<string> {
  const appId = process.env.NEXT_PUBLIC_META_APP_ID;
  const secret = process.env.META_APP_SECRET;
  if (!appId || !secret) throw new Error("Falta NEXT_PUBLIC_META_APP_ID o META_APP_SECRET en el servidor");
  const url =
    `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token` +
    `?client_id=${appId}&client_secret=${encodeURIComponent(secret)}&code=${encodeURIComponent(code)}`;
  const res = await fetch(url, { cache: "no-store" });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    throw new MetaError(data?.error?.message ?? "Meta no aceptó el código de conexión", res.status);
  }
  return data.access_token as string;
}

// Da acceso a la WABA del cliente al usuario del sistema de Cadabra (el token que
// usa n8n), para que un solo token sirva para enviar por todos los clientes. Si
// Meta lo rechaza no se bloquea la conexión: queda el token propio del cliente.
async function asignarSystemUser(wabaId: string): Promise<boolean> {
  const token = process.env.META_WA_TOKEN;
  if (!token) return false;
  try {
    const yo = await graph<{ id: string }>(`/me?fields=id`, token);
    await graph(
      `/${wabaId}/assigned_users?user=${yo.id}&tasks=${encodeURIComponent('["MANAGE"]')}`,
      token,
      { method: "POST" }
    );
    return true;
  } catch {
    return false;
  }
}

type NumeroPreparado = {
  token: string;
  display: string | null;
  verifiedName: string | null;
  pin: string | null;
  systemUser: boolean;
  syncContactos: boolean;
  syncHistorial: boolean;
  syncNotas: string[];
};

// Pasos con Meta comunes a toda conexión (empresa con agente o línea de developer). Agrega a `avisos` lo que no
// impide conectar pero conviene revisar.
async function prepararNumero(
  code: string,
  wabaId: string,
  phoneNumberId: string | null,
  coexistencia: boolean,
  avisos: string[]
): Promise<NumeroPreparado> {
  // 1) Código → token del negocio (vale una sola vez y caduca en minutos).
  const token = await canjearCodigo(code);

  // 2) Suscribir nuestra app a la WABA: sin esto los mensajes del cliente no
  //    llegan al webhook (n8n).
  await graph(`/${wabaId}/subscribed_apps`, token, { method: "POST" });

  // 3) Datos del número y registro en la Cloud API con un PIN de 2 pasos propio.
  let display: string | null = null;
  let verifiedName: string | null = null;
  let pin: string | null = null;
  if (phoneNumberId) {
    const info = await graph<{ display_phone_number?: string; verified_name?: string }>(
      `/${phoneNumberId}?fields=display_phone_number,verified_name`,
      token
    );
    display = info.display_phone_number ?? null;
    verifiedName = info.verified_name ?? null;

    if (coexistencia) {
      // Coexistencia: Meta indica NO registrar ("the number is already registered").
      // Solo se verifica que quedó en ambos lados (app + Cloud API).
      try {
        const st = await graph<{ is_on_biz_app?: boolean; platform_type?: string }>(
          `/${phoneNumberId}?fields=is_on_biz_app,platform_type`, token);
        if (st.is_on_biz_app !== true) avisos.push("Meta no reporta el número como coexistencia (is_on_biz_app distinto de true).");
      } catch (e) {
        avisos.push(`No se pudo verificar la coexistencia: ${e instanceof Error ? e.message : e}`);
      }
    } else {
      pin = String(randomInt(0, 1_000_000)).padStart(6, "0");
      try {
        await graph(`/${phoneNumberId}/register`, token, {
          method: "POST",
          body: JSON.stringify({ messaging_product: "whatsapp", pin }),
        });
      } catch (e) {
        // Un número que ya estaba en la Cloud API puede rechazar el registro o pedir
        // su PIN anterior: la conexión sigue, pero se avisa para revisarlo.
        avisos.push(`No se pudo registrar el número en la Cloud API: ${e instanceof Error ? e.message : e}`);
        pin = null;
      }
    }
  } else {
    avisos.push("Se conectó la cuenta de WhatsApp Business, pero sin un número. Agrégalo desde el WhatsApp Manager.");
  }

  // 4) Acceso para el token de Cadabra (n8n).
  const systemUser = await asignarSystemUser(wabaId);
  if (!systemUser) {
    avisos.push("El usuario del sistema de Cadabra no quedó asignado a la cuenta: el envío desde n8n usará el token propio del cliente.");
  }

  // 4b) Coexistencia: pedir a Meta la sincronización de contactos e historial.
  //     Hay 24 h para hacerlo y cada una se puede pedir UNA sola vez; los datos llegan
  //     después por webhooks (smb_app_state_sync / history) al workflow "Coexistencia".
  let syncContactos = false, syncHistorial = false;
  const syncNotas: string[] = [];
  if (coexistencia && phoneNumberId) {
    for (const tipo of ["smb_app_state_sync", "history"] as const) {
      try {
        await graph(`/${phoneNumberId}/smb_app_data`, token, {
          method: "POST",
          body: JSON.stringify({ messaging_product: "whatsapp", sync_type: tipo }),
        });
        if (tipo === "history") syncHistorial = true; else syncContactos = true;
      } catch (e) {
        syncNotas.push(`${tipo === "history" ? "historial" : "contactos"}: ${e instanceof Error ? e.message : e}`);
      }
    }
    if (syncNotas.length) avisos.push(`No se pudo pedir la sincronización (${syncNotas.join("; ")}).`);
  }

  return { token, display, verifiedName, pin, systemUser, syncContactos, syncHistorial, syncNotas };
}

export type ResultadoConexion = { cuenta: CuentaWhatsapp; avisos: string[] };

export async function conectarCuenta(params: {
  empresa: number;
  nombreEmpresa: string;
  authUserId: string;
  code: string;
  wabaId: string;
  phoneNumberId: string | null;
  businessId: string | null;
  // true = el número sigue en la app WhatsApp Business del cliente (coexistencia)
  coexistencia?: boolean;
}): Promise<ResultadoConexion> {
  const { empresa, nombreEmpresa, authUserId, code, wabaId, phoneNumberId, businessId } = params;
  const coexistencia = params.coexistencia === true;
  const avisos: string[] = [];

  const { token, display, verifiedName, pin, systemUser, syncContactos, syncHistorial, syncNotas } =
    await prepararNumero(code, wabaId, phoneNumberId, coexistencia, avisos);

  // 5) Guardar. Cuenta + línea para n8n en una transacción.
  const cliente = await whatsappPool.connect();
  try {
    await cliente.query("BEGIN");
    await cliente.query(
      `INSERT INTO public.agente_whatsapp_cuentas
         (empresa, waba_id, business_id, phone_number_id, display_phone, verified_name,
          token_cifrado, pin_cifrado, system_user_asignado, estado, ultimo_error, conectado_por,
          conectado_en, actualizado_en, modo, sync_contactos_en, sync_historial_en, sync_mensaje)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'conectado',$10,$11, now(), now(), $12,
               CASE WHEN $13 THEN now() END, CASE WHEN $14 THEN now() END, $15)
       ON CONFLICT (empresa) DO UPDATE SET
         modo = EXCLUDED.modo, sync_contactos_en = EXCLUDED.sync_contactos_en,
         sync_historial_en = EXCLUDED.sync_historial_en, sync_mensaje = EXCLUDED.sync_mensaje,
         waba_id = EXCLUDED.waba_id, business_id = EXCLUDED.business_id,
         phone_number_id = EXCLUDED.phone_number_id, display_phone = EXCLUDED.display_phone,
         verified_name = EXCLUDED.verified_name, token_cifrado = EXCLUDED.token_cifrado,
         pin_cifrado = COALESCE(EXCLUDED.pin_cifrado, public.agente_whatsapp_cuentas.pin_cifrado),
         system_user_asignado = EXCLUDED.system_user_asignado, estado = 'conectado',
         ultimo_error = EXCLUDED.ultimo_error, conectado_por = EXCLUDED.conectado_por,
         conectado_en = now(), actualizado_en = now()`,
      [
        empresa, wabaId, businessId, phoneNumberId, display, verifiedName,
        cifrar(token), pin ? cifrar(pin) : null, systemUser,
        avisos.length ? avisos.join(" | ") : null, authUserId,
        coexistencia ? "coexistencia" : "nuevo", syncContactos, syncHistorial,
        syncNotas.length ? syncNotas.join(" | ") : null,
      ]
    );

    if (phoneNumberId) {
      const digitos = display ? display.replace(/\D/g, "") : null;
      // El nombre del asistente se definió en el alta (agente_empresas_config, sql/04);
      // n8n lo lee de la línea, así que se copia aquí.
      await cliente.query(
        `INSERT INTO public.agente_lineas_whatsapp
           (phone_number_id, empresa, nombre_empresa, nombre_asistente, whatsapp_display, activo)
         VALUES ($1, $2, $3,
                 COALESCE((SELECT nombre_asistente FROM public.agente_empresas_config WHERE empresa = $2), 'Sofía'),
                 $4, true)
         ON CONFLICT (phone_number_id) DO UPDATE SET
           empresa = $2, nombre_empresa = $3, whatsapp_display = $4, activo = true,
           nombre_asistente = COALESCE(
             (SELECT nombre_asistente FROM public.agente_empresas_config WHERE empresa = $2),
             public.agente_lineas_whatsapp.nombre_asistente, 'Sofía')`,
        [phoneNumberId, empresa, nombreEmpresa, digitos]
      );
      // Una empresa = una línea activa: las anteriores dejan de enrutar.
      await cliente.query(
        `UPDATE public.agente_lineas_whatsapp SET activo = false
          WHERE empresa = $1 AND phone_number_id <> $2 AND activo = true`,
        [empresa, phoneNumberId]
      );
    }
    await cliente.query("COMMIT");
  } catch (e) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }

  // 6) Plataforma Cadabra: registra la línea y, si va al motor de código, le pone su
  //    webhook propio en Meta. Si no se puede, la línea sigue en n8n (que responde igual).
  if (phoneNumberId) {
    const nota = await registrarEnPlataforma(empresa, nombreEmpresa, phoneNumberId);
    if (nota) avisos.push(nota);
  }

  const cuenta = await getCuentaWhatsapp(empresa);
  return { cuenta: cuenta!, avisos };
}

// POST /v1/lineas de la plataforma (app/cadabra-ai-platform/src/cadabra/administration/lineas.py).
// Sin PLATAFORMA_ADMIN_CLAVE no hace nada: la línea queda en n8n como antes.
// Devuelve un aviso solo si algo no salió como se esperaba.
async function registrarEnPlataforma(
  empresa: number,
  nombreEmpresa: string,
  phoneNumberId: string,
  motor?: "webhook",
  cliente?: { id: string; id_externo: string | null; nombre: string; numero: string | null }
): Promise<string | null> {
  const clave = process.env.PLATAFORMA_ADMIN_CLAVE;
  if (!clave) return null;
  const base = (process.env.PLATAFORMA_URL || "https://plataforma.appcadabra.cl").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/v1/lineas`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Cadabra-Admin": clave },
      body: JSON.stringify({ empresa, phone_number_id: phoneNumberId, nombre_empresa: nombreEmpresa, ...(motor ? { motor } : {}), ...(cliente ? { cliente } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      console.error("[plataforma] alta de línea rechazada", res.status, data);
      return `La línea quedó atendida por el motor anterior (la plataforma respondió ${res.status}).`;
    }
    console.info("[plataforma] alta de línea", data);
    return data?.aviso ? `La línea quedó atendida por el motor anterior: ${data.aviso}` : null;
  } catch (e) {
    console.error("[plataforma] no se pudo registrar la línea", e);
    return "La línea quedó atendida por el motor anterior (no se pudo contactar a la plataforma).";
  }
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════
// Plan Developer: varios números por empresa, uno por cliente del developer (sql/13_developers.sql).
// No toca agente_whatsapp_cuentas ni agente_lineas_whatsapp: las empresas con agente siguen con una línea.
// La línea queda en la plataforma con motor 'webhook' (la responde el sistema del developer).
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════

export type LineaDeveloper = {
  phoneNumberId: string;
  nombreCliente: string;
  displayPhone: string | null;
  verifiedName: string | null;
  modo: "nuevo" | "coexistencia";
  estado: string;
  ultimoError: string | null;
  porInvitacion: boolean;
  conectadoEn: string;
  clienteId: string | null;
  idExterno: string | null; // el ID del cliente en el sistema del developer (si lo creó por API)
};

export async function getLineasDeveloper(empresa: number): Promise<LineaDeveloper[]> {
  const res = await whatsappPool.query(
    `SELECT l.phone_number_id, l.nombre_cliente, l.display_phone, l.verified_name, l.modo, l.estado, l.ultimo_error,
            l.invitacion_id IS NOT NULL AS por_invitacion, l.conectado_en::text AS conectado_en,
            l.cliente_id, c.id_externo
       FROM public.developer_lineas l
       LEFT JOIN public.developer_clientes c ON c.id = l.cliente_id AND c.empresa = l.empresa
      WHERE l.empresa = $1 ORDER BY l.nombre_cliente`,
    [empresa]
  );
  return res.rows.map((r) => ({
    phoneNumberId: r.phone_number_id,
    nombreCliente: r.nombre_cliente,
    displayPhone: r.display_phone,
    verifiedName: r.verified_name,
    modo: r.modo === "coexistencia" ? "coexistencia" : "nuevo",
    estado: r.estado,
    ultimoError: r.ultimo_error,
    porInvitacion: r.por_invitacion,
    conectadoEn: r.conectado_en,
    clienteId: r.cliente_id ?? null,
    idExterno: r.id_externo ?? null,
  }));
}

export async function renombrarLineaDeveloper(empresa: number, phoneNumberId: string, nombre: string): Promise<boolean> {
  const res = await whatsappPool.query(
    `UPDATE public.developer_lineas SET nombre_cliente = $3, actualizado_en = now()
      WHERE empresa = $1 AND phone_number_id = $2`,
    [empresa, phoneNumberId, nombre]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function conectarLineaDeveloper(params: {
  empresa: number;
  nombreEmpresa: string;
  nombreCliente: string;
  authUserId: string | null;
  invitacionId?: string | null;
  code: string;
  wabaId: string;
  phoneNumberId: string | null;
  businessId: string | null;
  coexistencia?: boolean;
}): Promise<{ linea: LineaDeveloper; avisos: string[] }> {
  const { empresa, nombreEmpresa, nombreCliente, authUserId, code, wabaId, phoneNumberId, businessId } = params;
  if (!phoneNumberId) {
    throw new Error("Meta no devolvió un número. Vuelve a conectar y elige o agrega un número de WhatsApp.");
  }
  const coexistencia = params.coexistencia === true;
  const avisos: string[] = [];

  // Un número que ya atiende el agente de otra empresa no se puede tomar desde aquí.
  const ajena = await whatsappPool.query(
    `SELECT empresa FROM public.agente_lineas_whatsapp WHERE phone_number_id = $1 AND activo`,
    [phoneNumberId]
  );
  if (ajena.rows.length) {
    throw new Error("Ese número ya está conectado a un agente de Cadabra. Escríbenos para traspasarlo.");
  }

  // Un número ya conectado alguna vez en OTRA cuenta developer sigue siendo de esa cuenta (también evita repetir la
  // prueba gratis con el mismo número y otro correo). Se revisa antes de tocar el número en Meta.
  const deOtra = await whatsappPool.query(
    `SELECT 1 FROM public.developer_lineas WHERE phone_number_id = $1 AND empresa <> $2`,
    [phoneNumberId, empresa]
  );
  if (deOtra.rows.length) {
    throw new Error(`Ese número ya se usó en otra cuenta de Cadabra. Escríbenos al ${CONTACTO_CADABRA} si necesitas traspasarlo.`);
  }

  // Prueba gratis (14 días, 1 número): antes de tocar el número en Meta. Reconectar uno que ya es de la empresa
  // siempre se permite mientras la prueba esté vigente.
  const propia = await whatsappPool.query(
    `SELECT 1 FROM public.developer_lineas WHERE empresa = $1 AND phone_number_id = $2 AND estado = 'conectado'`,
    [empresa, phoneNumberId]
  );
  const bloqueo = motivoNoConectar(await getCuentaDeveloper(empresa), propia.rows.length > 0);
  if (bloqueo) throw new Error(bloqueo);

  const p = await prepararNumero(code, wabaId, phoneNumberId, coexistencia, avisos);

  // Cliente del developer dueño del número (developer_clientes, sql/14): el de la invitación (creado por API o
  // desde el panel), o el que ya tenía el número; si no hay ninguno, se crea con el nombre escrito.
  let clienteDev: { id: string; id_externo: string | null; nombre: string } | null = null;
  const cliente = await whatsappPool.connect();
  try {
    await cliente.query("BEGIN");
    const previa = await cliente.query(
      `SELECT empresa, cliente_id FROM public.developer_lineas WHERE phone_number_id = $1 FOR UPDATE`,
      [phoneNumberId]
    );
    if (previa.rows.length && previa.rows[0].empresa !== empresa) {
      throw new Error("Ese número ya está conectado en otra cuenta de developer.");
    }
    await cliente.query(
      `INSERT INTO public.developer_lineas
         (phone_number_id, empresa, nombre_cliente, waba_id, business_id, display_phone, verified_name,
          token_cifrado, pin_cifrado, modo, system_user_asignado, estado, ultimo_error, conectado_por,
          invitacion_id, conectado_en, actualizado_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'conectado',$12,$13,$14, now(), now())
       ON CONFLICT (phone_number_id) DO UPDATE SET
         nombre_cliente = EXCLUDED.nombre_cliente, waba_id = EXCLUDED.waba_id, business_id = EXCLUDED.business_id,
         display_phone = EXCLUDED.display_phone, verified_name = EXCLUDED.verified_name,
         token_cifrado = EXCLUDED.token_cifrado,
         pin_cifrado = COALESCE(EXCLUDED.pin_cifrado, public.developer_lineas.pin_cifrado),
         modo = EXCLUDED.modo, system_user_asignado = EXCLUDED.system_user_asignado, estado = 'conectado',
         ultimo_error = EXCLUDED.ultimo_error, conectado_por = EXCLUDED.conectado_por,
         invitacion_id = EXCLUDED.invitacion_id, conectado_en = now(), actualizado_en = now()`,
      [
        phoneNumberId, empresa, nombreCliente, wabaId, businessId, p.display, p.verifiedName,
        cifrar(p.token), p.pin ? cifrar(p.pin) : null, coexistencia ? "coexistencia" : "nuevo", p.systemUser,
        avisos.length ? avisos.join(" | ") : null, authUserId, params.invitacionId ?? null,
      ]
    );
    let clienteId: string | null = previa.rows[0]?.cliente_id ?? null;
    if (params.invitacionId) {
      const usada = await cliente.query(
        `UPDATE public.developer_invitaciones SET usado_en = now(), phone_number_id = $2
          WHERE id = $1 AND usado_en IS NULL AND expira_en > now() RETURNING cliente_id`,
        [params.invitacionId, phoneNumberId]
      );
      if (!usada.rowCount) throw new Error("Esta invitación ya se usó o venció.");
      clienteId = usada.rows[0].cliente_id ?? clienteId;
    }
    if (!clienteId) {
      const nuevo = await cliente.query(
        `INSERT INTO public.developer_clientes (empresa, nombre) VALUES ($1, $2) RETURNING id`,
        [empresa, nombreCliente]
      );
      clienteId = nuevo.rows[0].id;
    }
    // Un número pertenece a un solo cliente: si antes era de otro cliente de esta empresa, se le quita.
    await cliente.query(
      `UPDATE public.developer_clientes SET phone_number_id = NULL
        WHERE empresa = $1 AND phone_number_id = $2 AND id <> $3`,
      [empresa, phoneNumberId, clienteId]
    );
    const dueño = await cliente.query(
      `UPDATE public.developer_clientes SET phone_number_id = $3, conectado_en = now()
        WHERE empresa = $1 AND id = $2 RETURNING id, id_externo, nombre`,
      [empresa, clienteId, phoneNumberId]
    );
    if (!dueño.rowCount) throw new Error("No se encontró el cliente de esta invitación.");
    clienteDev = dueño.rows[0];
    await cliente.query(
      `UPDATE public.developer_lineas SET cliente_id = $3 WHERE empresa = $1 AND phone_number_id = $2`,
      [empresa, phoneNumberId, clienteId]
    );
    await cliente.query("COMMIT");
  } catch (e) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }

  // La plataforma avisa "cliente.conectado" al webhook del developer con estos datos.
  const nota = await registrarEnPlataforma(
    empresa, nombreEmpresa, phoneNumberId, "webhook",
    clienteDev ? { ...clienteDev, numero: p.display ?? null } : undefined
  );
  if (nota) {
    avisos.push(nota.replace("atendida por el motor anterior", "sin conexión a tu sistema"));
    await whatsappPool.query(
      `UPDATE public.developer_lineas SET ultimo_error = $3 WHERE empresa = $1 AND phone_number_id = $2`,
      [empresa, phoneNumberId, avisos.join(" | ")]
    );
  }

  const linea = (await getLineasDeveloper(empresa)).find((l) => l.phoneNumberId === phoneNumberId)!;
  return { linea, avisos };
}

// ── Invitaciones: el cliente del developer conecta su WhatsApp desde su propio Facebook ─────────────────────

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function crearInvitacion(
  empresa: number,
  nombreDeveloper: string,
  nombreCliente: string,
  creadoPor: string
): Promise<{ token: string; expiraEn: string }> {
  const token = randomBytes(24).toString("base64url");
  const res = await whatsappPool.query(
    `INSERT INTO public.developer_invitaciones (token_hash, empresa, nombre_developer, nombre_cliente, creado_por)
     VALUES ($1, $2, $3, $4, $5) RETURNING expira_en::text AS expira_en`,
    [hashToken(token), empresa, nombreDeveloper, nombreCliente, creadoPor]
  );
  return { token, expiraEn: res.rows[0].expira_en };
}

export type InvitacionPendiente = { id: string; nombreCliente: string; creadoEn: string; expiraEn: string };

export async function getInvitacionesPendientes(empresa: number): Promise<InvitacionPendiente[]> {
  const res = await whatsappPool.query(
    `SELECT id, nombre_cliente, creado_en::text AS creado_en, expira_en::text AS expira_en
       FROM public.developer_invitaciones
      WHERE empresa = $1 AND usado_en IS NULL AND expira_en > now()
      ORDER BY creado_en DESC`,
    [empresa]
  );
  return res.rows.map((r) => ({ id: r.id, nombreCliente: r.nombre_cliente, creadoEn: r.creado_en, expiraEn: r.expira_en }));
}

export async function anularInvitacion(empresa: number, id: string): Promise<void> {
  await whatsappPool.query(
    `UPDATE public.developer_invitaciones SET expira_en = now() WHERE empresa = $1 AND id = $2 AND usado_en IS NULL`,
    [empresa, id]
  );
}

// Para la página pública /conectar/[token]: datos mínimos de una invitación vigente (o null).
export async function leerInvitacion(
  token: string
): Promise<{ id: string; empresa: number; nombreCliente: string; nombreDeveloper: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const res = await whatsappPool.query(
    `SELECT id, empresa, nombre_cliente, nombre_developer FROM public.developer_invitaciones
      WHERE token_hash = $1 AND usado_en IS NULL AND expira_en > now()`,
    [hashToken(token)]
  );
  const r = res.rows[0];
  return r ? { id: r.id, empresa: r.empresa, nombreCliente: r.nombre_cliente, nombreDeveloper: r.nombre_developer } : null;
}

// Cuenta de WhatsApp (WABA) y token de UN cliente del developer, para gestionar SUS plantillas. Solo si la línea es
// de esta empresa.
export async function getTokenLineaDeveloper(
  empresa: number,
  phoneNumberId: string
): Promise<{ wabaId: string; token: string } | null> {
  const res = await whatsappPool.query(
    `SELECT waba_id, token_cifrado FROM public.developer_lineas
      WHERE empresa = $1 AND phone_number_id = $2 AND estado = 'conectado' AND token_cifrado IS NOT NULL`,
    [empresa, phoneNumberId]
  );
  const r = res.rows[0];
  return r ? { wabaId: r.waba_id, token: descifrar(r.token_cifrado) } : null;
}
