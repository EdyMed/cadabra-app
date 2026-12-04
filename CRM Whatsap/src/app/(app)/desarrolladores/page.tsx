import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { puedeVer } from "@/lib/plan";
import { getInvitacionesPendientes, getLineasDeveloper } from "@/lib/conexionWhatsapp";
import PanelDesarrolladores from "@/components/PanelDesarrolladores";

export const dynamic = "force-dynamic";

export default async function DesarrolladoresPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");
  if (!puedeVer(tenant, "desarrolladores")) redirect("/dashboard");

  // Si sql/13_developers.sql aún no se aplicó, la página se muestra vacía en vez de caerse.
  const [lineas, invitaciones] = await Promise.all([
    getLineasDeveloper(tenant.empresa).catch(() => []),
    getInvitacionesPendientes(tenant.empresa).catch(() => []),
  ]);

  return (
    <main className="px-5 py-5 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Desarrolladores</h1>
        <p className="text-tinta-2 text-[12px] mt-0.5">
          Los WhatsApp de tus clientes, conectados a tu propio sistema. Un número por cliente.
        </p>
      </div>
      <PanelDesarrolladores lineasIniciales={lineas} invitacionesIniciales={invitaciones} />
    </main>
  );
}
