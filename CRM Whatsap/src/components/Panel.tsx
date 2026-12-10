// Contenedor de sección. `plano` lo deja sin caja (para cuando ya vive dentro
// de otra superficie) y así se evita el anidamiento de cards. `accion` es el
// slot de la acción secundaria del bloque, alineada al título.
export default function Panel({
  title,
  sub,
  children,
  className,
  accion,
  plano = false,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
  className?: string;
  accion?: React.ReactNode;
  plano?: boolean;
}) {
  return (
    <section className={(plano ? "" : "panel ") + "p-5 " + (className ?? "")}>
      <div className={(plano ? "mb-4 " : "cabecera-panel ") + "flex items-baseline justify-between gap-3"}>
        <div className="min-w-0">
          <h2 className="titulo-seccion">{title}</h2>
          {sub && <p className="text-[12.5px] text-tinta-3 mt-1">{sub}</p>}
        </div>
        {accion && <div className="flex-shrink-0">{accion}</div>}
      </div>
      {children}
    </section>
  );
}
