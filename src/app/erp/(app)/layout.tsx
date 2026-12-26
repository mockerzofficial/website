import { redirect } from "next/navigation";
import { currentUser } from "@/lib/erp/auth";
import { can, type Permission, ROLES } from "@/lib/erp/roles";
import { logoutAction } from "../actions";
import { Nav } from "./nav";

const LINKS: { href: string; label: string; permission?: Permission }[] = [
  { href: "/erp", label: "Tugas saya" },
  { href: "/erp/jo", label: "Job order", permission: "jo.lihat" },
  { href: "/erp/dtf", label: "DTF Express", permission: "dtf.lihat" },
  { href: "/erp/rencana", label: "Rencana", permission: "rencana.lihat" },
  { href: "/erp/gudang", label: "Gudang", permission: "stok.lihat" },
  { href: "/erp/kontrol", label: "Titik kontrol", permission: "kontrol.lihat" },
  { href: "/erp/standar", label: "Standar & mesin", permission: "rencana.lihat" },
  { href: "/erp/pengguna", label: "Pengguna", permission: "pengguna.atur" },
  { href: "/erp/akses", label: "Hak akses" },
  { href: "/erp/audit", label: "Jejak audit", permission: "audit.lihat" },
  { href: "/erp/akun", label: "Akun saya" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/erp/login");
  const links = user.mustChangePassword ? [] : LINKS.filter((l) => !l.permission || can(user.role, l.permission));
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="flex flex-col gap-3 border-b border-border bg-paper-raised p-4 lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 print:hidden">
        <div className="flex items-start justify-between gap-3 lg:flex-col">
          <div>
            <p className="font-display font-semibold">ERP Produksi</p>
            <p className="text-sm">{user.name}</p>
            <p className="text-xs text-ink-soft">
              {ROLES[user.role]}, {user.branch ?? "semua cabang"}
            </p>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink">
              Keluar
            </button>
          </form>
        </div>
        <Nav links={links.map(({ href, label }) => ({ href, label }))} />
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">{children}</main>
    </div>
  );
}
