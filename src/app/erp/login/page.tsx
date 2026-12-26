import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/erp/action-form";
import { TextField } from "@/components/erp/ui";
import { currentUser } from "@/lib/erp/auth";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/erp");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-12">
      <h1 className="font-display text-2xl font-semibold">ERP Produksi Mockerz</h1>
      <p className="mt-1 mb-6 text-sm text-ink-soft">Masuk dengan akun Anda sendiri. Setiap paraf tercatat atas nama akun ini.</p>
      <ActionForm action={loginAction} submit="Masuk">
        <TextField label="Nama pengguna" name="username" autoComplete="username" autoCapitalize="none" required />
        <TextField label="Kata sandi" name="password" type="password" autoComplete="current-password" required />
      </ActionForm>
      <p className="mt-6 text-sm text-ink-soft">Lupa kata sandi? Minta Human Capital membuatkan yang baru.</p>
    </main>
  );
}
