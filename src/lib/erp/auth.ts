import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { can, type Permission } from "./roles";
import { findSession, SESSION_MS } from "./service/staff";

const COOKIE = "erp_session";

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/erp",
    maxAge: SESSION_MS / 1000,
  });
}

export const sessionToken = async () => (await cookies()).get(COOKIE)?.value;

export async function clearSessionCookie() {
  (await cookies()).delete({ name: COOKIE, path: "/erp" });
}

export const currentUser = cache(async () => {
  const token = await sessionToken();
  return token ? findSession(token) : null;
});

export type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** Dipanggil di setiap halaman ERP; layout saja tidak cukup untuk menjaga akses. */
export async function requirePage(permission?: Permission): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/erp/login");
  if (user.mustChangePassword) redirect("/erp/akun");
  if (permission && !can(user.role, permission)) notFound();
  return user;
}
