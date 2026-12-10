// Límite de la sesión del panel (decisión de Edy, 09-12-2026):
//   - 2 horas sin uso  -> se cierra;
//   - 12 horas desde que se ingresó -> se cierra aunque se esté usando.
// Lo aplica el middleware con dos cookies httpOnly (inicio y última actividad) y, al
// vencer, anula la sesión también en Supabase. Este archivo corre en el middleware
// (edge) y en el navegador: sin imports de Node.
export const INACTIVIDAD_MS = 2 * 60 * 60 * 1000;
export const MAXIMO_MS = 12 * 60 * 60 * 1000;

export const COOKIE_INICIO = "cbr_sesion_inicio";
export const COOKIE_ACTIVIDAD = "cbr_sesion_actividad";

export const MENSAJE_EXPIRADA = "Tu sesión expiró. Vuelve a ingresar.";
