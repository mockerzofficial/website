import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/erp/action-form";
import { Facts, PageHead, Section, TextField } from "@/components/erp/ui";
import { currentUser } from "@/lib/erp/auth";
import { MIN_PASSWORD } from "@/lib/erp/password";
import { ROLES } from "@/lib/erp/roles";
import { changePasswordAction } from "../../actions";

export const metadata: Metadata = { title: "Akun saya" };

export default async function AccountPage() {
  const user = await currentUser(); // bukan requirePage: halaman ini tujuan ganti kata sandi sementara
  if (!user) redirect("/erp/login");
  return (
    <>
      <PageHead title="Akun saya" note={user.mustChangePassword ? "Ganti kata sandi sementara dulu sebelum mulai bekerja." : undefined} />
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Ganti kata sandi">
          <ActionForm action={changePasswordAction} submit="Simpan kata sandi" clear>
            <TextField label="Kata sandi lama" name="lama" type="password" autoComplete="current-password" required />
            <TextField label="Kata sandi baru" name="baru" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} hint={`Minimal ${MIN_PASSWORD} karakter`} required />
            <TextField label="Ulangi kata sandi baru" name="ulang" type="password" autoComplete="new-password" required />
          </ActionForm>
        </Section>
        <Section title="Profil">
          <Facts rows={[["Nama", user.name], ["Nama pengguna", user.username], ["Peran", ROLES[user.role]], ["Cabang", user.branch ?? "Semua cabang"]]} />
        </Section>
      </div>
    </>
  );
}
