import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { getConversaciones } from "@/lib/metrics";
import { getFicha } from "@/lib/agenteConfig";
import PanelConversaciones from "@/components/PanelConversaciones";
import { esDeveloper } from "@/lib/plan";
import { getLineasDeveloper } from "@/lib/conexionWhatsapp";

export const dynamic = "force-dynamic";

export default async function ConversacionesPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");

  const developer = esDeveloper(tenant);
  const [conversaciones, ficha, lineas] = await Promise.all([
    getConversaciones(tenant.empresa),
    developer ? Promise.resolve(null) : getFicha(tenant.empresa).catch(() => null),
    developer ? getLineasDeveloper(tenant.empresa).catch(() => []) : Promise.resolve(undefined),
  ]);

  return (
    <main className="px-5 py-5 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Conversaciones</h1>
        <p className="text-tinta-2 text-[12px] mt-0.5">Historial de mensajes con tus leads.</p>
      </div>
      <PanelConversaciones
        conversaciones={conversaciones}
        asistente={developer ? "Tu sistema" : ficha?.nombreAsistente ?? "Asistente"}
        lineas={lineas?.map((l) => ({ phoneNumberId: l.phoneNumberId, nombreCliente: l.nombreCliente }))}
        soloLectura={developer}
      />
    </main>
  );
}
