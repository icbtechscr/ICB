import { rewriteMediaUrl } from "./image-url";

// Autoridad administrada en auth.users.app_metadata. user_metadata es editable por el usuario.

export type UserRole = "admin" | "colaborador" | "dev";

type MetadataCarrier = {
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
};

export function getUserRole(user: MetadataCarrier | null | undefined): UserRole {
  const raw = user?.app_metadata?.role;
  return raw === "admin" || raw === "dev" ? raw : "colaborador";
}

/** ¿Tiene acceso al panel admin? (admin o dev) */
export function isAdminLike(role: UserRole): boolean {
  return role === "admin" || role === "dev";
}

/** Marcaje independiente de permisos: un admin puede marcar sin perder su rol. */
export function mustClockIn(userOrRole: MetadataCarrier | UserRole | null | undefined): boolean {
  const role = typeof userOrRole === "string" ? userOrRole : getUserRole(userOrRole);
  return role === "colaborador" || role === "dev" ||
    (typeof userOrRole === "object" && userOrRole?.app_metadata?.clock_in_required === true);
}

/** ¿Puede usar el panel de vendedor (publicar productos en Facebook)?
 *  Por ahora: colaboradores, devs y admins. */
export function canSell(role: UserRole): boolean {
  return role === "colaborador" || role === "dev" || role === "admin";
}

/** Sedes asignadas. Soporta `branch_ids` (array) y `branch_id` (legacy). */
export function getUserBranchIds(
  user: MetadataCarrier | null | undefined
): string[] {
  const arr = user?.app_metadata?.branch_ids;
  if (Array.isArray(arr)) return arr.filter((x): x is string => typeof x === "string");
  const single = user?.app_metadata?.branch_id as string | undefined;
  return typeof single === "string" && single ? [single] : [];
}

/** Primera sede asignada (compatibilidad con código que espera una). */
export function getUserBranchId(
  user: MetadataCarrier | null | undefined
): string | null {
  return getUserBranchIds(user)[0] ?? null;
}

export function getUserFullName(
  user: (MetadataCarrier & { email?: string | null }) | null | undefined
): string {
  const full = user?.user_metadata?.full_name as string | undefined;
  return full || user?.email?.split("@")[0] || "";
}

/** URL de la foto de perfil del colaborador (si subió una). */
export function getUserAvatar(
  user: MetadataCarrier | null | undefined
): string | null {
  const url =
    (user?.user_metadata?.avatar_url as string | undefined) ??
    (user?.user_metadata?.avatar as string | undefined);
  return typeof url === "string" && url.length > 0 ? rewriteMediaUrl(url) : null;
}

/** Etiqueta legible del rol para mostrar en la interfaz. */
export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Administrador",
  colaborador: "Colaborador",
  dev: "Desarrollador",
};

/** Iniciales para el avatar cuando no hay foto. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
