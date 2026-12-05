import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { getInvitacionesPendientes, getLineasDeveloper } from "@/lib/conexionWhatsapp";
import { getUsoLineasDeveloper } from "@/lib/metrics";
import PanelDesarrolladores from "@/components/PanelDesarrolladores";
import PlanDeveloper from "@/components/PlanDeveloper";
import Panel from "@/components/Panel";

export const dynamic = "force-dynamic";

export default async function DesarrolladoresPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");
  if (!puedeVer(tenant, "desarrolladores")) redirect("/dashboard");

  // Si sql/13_developers.sql aún no se aplicó, la página se muestra vacía en vez de caerse.
  // Sin la migración 0005 (platform.uso_lineas), el consumo queda en null y la tarjeta lo dice.
  const [lineas, invitaciones, uso] = await Promise.all([
    getLineasDeveloper(tenant.empresa).catch(() => []),
    getInvitacionesPendientes(tenant.empresa).catch(() => []),
    getUsoLineasDeveloper(tenant.empresa).catch(() => null),
  ]);

  return (
    <main className="px-5 py-5 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Plataforma</h1>
        <p className="text-tinta-2 text-[12px] mt-0.5">
          Los WhatsApp de tus clientes, conectados a tu propio sistema. Un número por cliente.
        </p>
      </div>
      <div className="mb-4">
        <Panel title="Tu plan Developer" sub="Se cobra por número conectado; el precio baja mientras más números tengas.">
          <PlanDeveloper lineas={lineas} uso={uso} />
        </Panel>
      </div>
      <PanelDesarrolladores lineasIniciales={lineas} invitacionesIniciales={invitaciones} />
    </main>
  );
}
