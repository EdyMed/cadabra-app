import Link from "next/link";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { getVendedoresLista, getConsumoPlan, getUsoLineasDeveloper } from "@/lib/metrics";
import { esDeveloper, puedeVer, topeVendedores } from "@/lib/plan";
import PlanDeveloper from "@/components/PlanDeveloper";
import GestionVendedores from "@/components/GestionVendedores";
import DatosEmpresa from "@/components/DatosEmpresa";
import ConectarWhatsapp from "@/components/ConectarWhatsapp";
import { getCuentaWhatsapp, getLineaActiva, getLineasDeveloper } from "@/lib/conexionWhatsapp";

export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const tenant = await getTenant();
  if (!tenant) redirect("/login");

  const mostrarVendedores = puedeVer(tenant, "vendedores_config");
  // Developer: sus números (uno por cliente) se conectan en Desarrolladores; aquí no aplica "una empresa = una línea".
  const whatsappUnico = tenant.isAdmin || puedeVer(tenant, "whatsapp_unico");

  const [vendedores, consumo, cuentaWhatsapp, lineaActiva] = await Promise.all([
    mostrarVendedores ? getVendedoresLista(tenant.empresa) : Promise.resolve([]),
    getConsumoPlan(tenant.empresa),
    // Si la tabla aún no existe o la BD falla, la sección se muestra sin conexión.
    whatsappUnico ? getCuentaWhatsapp(tenant.empresa).catch(() => null) : Promise.resolve(null),
    whatsappUnico ? getLineaActiva(tenant.empresa).catch(() => null) : Promise.resolve(null),
  ]);
  const developer = esDeveloper(tenant);
  const [lineasDev, usoDev] = developer
    ? await Promise.all([
        getLineasDeveloper(tenant.empresa).catch(() => []),
        getUsoLineasDeveloper(tenant.empresa).catch(() => null),
      ])
    : [[], null];

  return (
    <main className="px-5 py-5 max-w-[1400px] aparecer">
      <div className="mb-4">
        <h1 className="titulo-pagina">Configuración</h1>
        <p className="text-tinta-2 text-[12px] mt-0.5">Ajustes de {tenant.nombreEmpresa}.</p>
      </div>
      <div className="flex flex-col gap-4">
        <DatosEmpresa
          nombreInicial={tenant.nombreEmpresa}
          consumo={consumo}
          planDeveloper={developer ? <PlanDeveloper lineas={lineasDev} uso={usoDev} compacto /> : undefined}
        />
        {whatsappUnico ? (
          <ConectarWhatsapp cuenta={cuentaWhatsapp} lineaActiva={lineaActiva} nombreEmpresa={tenant.nombreEmpresa} />
        ) : (
          <div className="panel p-4">
            <h2 className="font-semibold text-[12.5px] text-tinta">WhatsApp</h2>
            <p className="text-[12px] text-tinta-2 mt-0.5">
              Los números de tus clientes se conectan en{" "}
              <Link href="/desarrolladores" className="underline" style={{ color: "var(--verde)" }}>Plataforma</Link>,
              uno por cliente. Puedes conectarlos tú o mandarle a tu cliente un enlace de invitación.
            </p>
          </div>
        )}
        {mostrarVendedores && (
          <GestionVendedores
            vendedores={vendedores}
            tope={tenant.isAdmin ? Infinity : topeVendedores(tenant.plan)}
            plan={tenant.plan}
          />
        )}
      </div>
    </main>
  );
}
