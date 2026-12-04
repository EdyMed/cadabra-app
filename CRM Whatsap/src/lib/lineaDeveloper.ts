import { puedeVer } from "@/lib/plan";
import { getLineasDeveloper } from "@/lib/conexionWhatsapp";

// true si `phoneNumberId` es un número conectado por la empresa de la sesión (plan Developer o admin).
export async function lineaDelDeveloper(
  tenant: { empresa: number; isAdmin: boolean; plan: string | null },
  phoneNumberId: string
): Promise<boolean> {
  if (!/^\d{5,25}$/.test(phoneNumberId) || !puedeVer(tenant, "desarrolladores")) return false;
  const lineas = await getLineasDeveloper(tenant.empresa).catch(() => []);
  return lineas.some((l) => l.phoneNumberId === phoneNumberId);
}
