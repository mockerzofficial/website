import { can, type Permission, type Role } from "./roles";

/** Kesalahan yang pesannya aman dan berguna untuk ditampilkan ke pemakai. */
export class ErpError extends Error {}

export type Actor = { id: string; name: string; role: Role; branch: string | null };

export function fail(message: string): never {
  throw new ErpError(message);
}

export function requirePermission(actor: Actor, permission: Permission): void {
  if (!can(actor.role, permission)) fail("Peran Anda tidak punya akses untuk tindakan ini.");
}
