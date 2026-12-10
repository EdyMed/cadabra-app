import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import PanelPlantillas from "@/components/PanelPlantillas";
import { esDeveloper } from "@/lib/plan";
import { getLineasDeveloper } from "@/lib/conexionWhatsapp";

export const dynamic = "force-dynamic";

export default async function PlantillasPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");
  // Plan Developer: plantillas por cliente (cada uno con su cuenta de WhatsApp).
  const lineas = esDeveloper(tenant)
    ? (await getLineasDeveloper(tenant.empresa).catch(() => [])).map((l) => ({
        phoneNumberId: l.phoneNumberId,
        nombreCliente: l.nombreCliente,
      }))
    : undefined;

  return (
    <main className="px-5 md:px-8 pt-2 pb-10 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Plantillas</h1>
        <p className="text-tinta-3 text-[14px] mt-1.5">
          Mensajes aprobados por WhatsApp para escribirle a un cliente fuera de la ventana de 24 horas.
        </p>
      </div>
      <PanelPlantillas lineas={lineas} />
    </main>
  );
}
