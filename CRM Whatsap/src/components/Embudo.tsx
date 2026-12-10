// Etapas del embudo en tonos de cyan (de claro a oscuro según avanzan);
// las que piden acción conservan su color de estado.
const COLORS: Record<string, string> = {
  "Nuevo Lead": "#a6ebe7",
  "En Conversación": "#6fdfd9",
  "Cotización Enviada": "#42d6d0",
  "Primer Pedido": "#1fa9a3",
  "Cliente Activo": "#0e7c78",
  "Cliente Recurrente": "#080a0d",
  "Requiere Vendedor": "#c4553f",
  "Sin Respuesta": "#d79a2b",
  "Inactivo": "#b8b2aa",
};

export default function Embudo({ data }: { data: { estado: string; cantidad: number }[] }) {
  const total = data.reduce((s, d) => s + d.cantidad, 0) || 1;
  const max = Math.max(1, ...data.map((d) => d.cantidad));

  return (
    <div className="flex flex-col gap-2.5">
      {data.map((d) => {
        const color = COLORS[d.estado] ?? "var(--verde)";
        const pctDelTotal = Math.round((d.cantidad / total) * 100);
        return (
          <div
            key={d.estado}
            className="grid items-center gap-2.5"
            style={{ gridTemplateColumns: "128px 1fr 44px" }}
          >
            <span className="text-[11.5px] text-tinta-2 truncate" title={d.estado}>
              {d.estado}
            </span>
            {/* Carril de fondo + barra: el ancho compara contra el estado más
                poblado, la pastilla muestra el peso sobre el total. */}
            <span className="barra" style={{ height: 10 }}>
              <span
                style={{ width: `${Math.round((d.cantidad / max) * 100)}%`, background: color }}
              />
            </span>
            <span
              className="text-[11px] font-medium text-center tnum rounded-full py-0.5"
              style={{ color: "var(--tinta)", background: "var(--card-3)" }}
              title={`${d.cantidad} de ${total}`}
            >
              {pctDelTotal}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
