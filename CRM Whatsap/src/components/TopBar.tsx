"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function TopBar({ nombreEmpresa }: { nombreEmpresa: string }) {
  const router = useRouter();

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const inicial = nombreEmpresa.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex items-center justify-end px-5 md:px-8 pt-5 flex-shrink-0">
      <div className="flex items-center gap-2.5 rounded-full pl-1.5 pr-2 py-1.5" style={{ background: "var(--card)", boxShadow: "var(--shadow)" }}>
        <span
          className="grid place-items-center rounded-full text-[12px] font-semibold flex-shrink-0"
          style={{ width: 30, height: 30, background: "var(--sidebar-bg)", color: "#fff" }}
          aria-hidden
        >
          {inicial}
        </span>
        <span className="text-[13px] text-tinta font-medium truncate max-w-[220px]">{nombreEmpresa}</span>
        <button onClick={logout} className="btn-secundario" style={{ padding: "5px 12px", fontSize: 12.5 }}>
          Salir
        </button>
      </div>
    </div>
  );
}
