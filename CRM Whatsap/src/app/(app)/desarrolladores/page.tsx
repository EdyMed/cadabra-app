import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { getInvitacionesPendientes, getLineasDeveloper } from "@/lib/conexionWhatsapp";
import { getUsoLineasDeveloper } from "@/lib/metrics";
import PanelDesarrolladores from "@/components/PanelDesarrolladores";
import PlanDeveloper from "@/components/PlanDeveloper";
import Panel from "@/components/Panel";
import { CONTACTO_CADABRA, getCuentaDeveloper, motivoNoConectar, type CuentaDeveloper, textoMensajesPrueba, sinMensajesDePrueba } from "@/lib/cuentaDeveloper";

function fechaLarga(f: string) {
  return new Date(f).toLocaleDateString("es-CL", { day: "numeric", month: "long", timeZone: "America/Santiago" });
}

// Aviso de la prueba gratis (14 días, 1 número). Con la cuenta activa no se muestra nada.
function AvisoPrueba({ cuenta }: { cuenta: CuentaDeveloper | null }) {
  if (!cuenta || cuenta.estado === "activa" || !cuenta.prueba_hasta) return null;
  const vencida = cuenta.estado === "vencida";
  return (
    <div className="mb-4 px-5 py-3.5 rounded-2xl text-[13px]"
      style={vencida ? { background: "var(--rojo-bg)", color: "var(--rojo)" } : { background: "var(--alerta-bg)", color: "var(--tinta)" }}>
      {vencida ? (
        <>
          <strong>Tu prueba gratis terminó el {fechaLarga(cuenta.prueba_hasta)}.</strong> Tu sistema ya no recibe los
          mensajes ni puede enviar por la API (todo sigue guardado aquí). Escríbenos al {CONTACTO_CADABRA} para activar tu plan.
        </>
      ) : (
        <>
          <strong>Prueba gratis: te quedan {cuenta.dias_restantes} día(s)</strong> (hasta el {fechaLarga(cuenta.prueba_hasta)}).
          Incluye {cuenta.max_lineas ?? 1} número conectado, {(cuenta.mensajes_prueba ?? 1000).toLocaleString("es-CL")} mensajes enviados y todas las funciones.
          {textoMensajesPrueba(cuenta) && <> Llevas {textoMensajesPrueba(cuenta)}.</>}
          {sinMensajesDePrueba(cuenta) && <strong> Ya usaste todos: tu sistema sigue recibiendo mensajes, pero no puede enviar.</strong>}
          {" "}Para seguir después, escríbenos al {CONTACTO_CADABRA}.
        </>
      )}
    </div>
  );
}

export const dynamic = "force-dynamic";

export default async function DesarrolladoresPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");
  if (!puedeVer(tenant, "desarrolladores")) redirect("/dashboard");

  // Si sql/13_developers.sql aún no se aplicó, la página se muestra vacía en vez de caerse.
  // Sin la migración 0005 (platform.uso_lineas), el consumo queda en null y la tarjeta lo dice.
  const [lineas, invitaciones, uso, cuenta] = await Promise.all([
    getLineasDeveloper(tenant.empresa).catch(() => []),
    getInvitacionesPendientes(tenant.empresa).catch(() => []),
    getUsoLineasDeveloper(tenant.empresa).catch(() => null),
    getCuentaDeveloper(tenant.empresa).catch(() => null),
  ]);

  return (
    <main className="px-5 md:px-8 pt-2 pb-10 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Desarrolladores</h1>
        <p className="text-tinta-3 text-[14px] mt-1.5">
          Los WhatsApp de tus clientes, conectados a tu propio sistema. Un número por cliente.
        </p>
      </div>
      <AvisoPrueba cuenta={cuenta} />
      <div className="mb-4">
        <Panel title="Tu plan Developer" sub="Se cobra por número conectado; el precio baja mientras más números tengas.">
          <PlanDeveloper lineas={lineas} uso={uso} cuenta={cuenta} />
        </Panel>
      </div>
      <PanelDesarrolladores lineasIniciales={lineas} invitacionesIniciales={invitaciones} bloqueo={motivoNoConectar(cuenta)} />
    </main>
  );
}
