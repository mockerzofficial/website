import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { Check, Grid, More, PageHead, Section, SelectField, Tag, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { BRANCH_NAMES } from "@/lib/erp/options";
import { type Role, ROLE_KEYS, ROLES } from "@/lib/erp/roles";
import { createStaffAction, resetPasswordAction, updateStaffAction } from "../../actions";

export const metadata: Metadata = { title: "Pengguna" };

export default async function StaffPage() {
  const user = await requirePage("pengguna.atur");
  const staff = await prisma.staff.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, username: true, role: true, branch: true, active: true, mustChangePassword: true },
  });
  const roles = ROLE_KEYS.filter((r) => r !== "DIREKTUR" || user.role === "DIREKTUR").map((r) => ({ value: r, label: ROLES[r] }));
  return (
    <>
      <PageHead title="Pengguna" note="Satu orang satu akun. Akun bersama menghapus arti paraf." />
      <div className="flex flex-col gap-4">
        <Section title="Akun baru">
          <ActionForm action={createStaffAction} submit="Buat akun" clear>
            <Grid className="lg:grid-cols-4">
              <TextField label="Nama" name="name" required />
              <TextField label="Nama pengguna" name="username" autoCapitalize="none" autoComplete="off" required />
              <SelectField label="Peran" name="role" options={roles} placeholder="Pilih peran" required />
              <SelectField label="Cabang" name="branch" options={BRANCH_NAMES} placeholder="Semua cabang" />
            </Grid>
          </ActionForm>
        </Section>
        <Section title={`Daftar akun (${staff.length})`}>
          <ul className="flex flex-col divide-y divide-border">
            {staff.map((s) => {
              const editable = s.id !== user.id && (s.role !== "DIREKTUR" || user.role === "DIREKTUR");
              return (
                <li key={s.id} className="py-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-ink-soft">
                      {s.username}, {ROLES[s.role as Role]}, {s.branch ?? "semua cabang"}
                    </span>
                    {!s.active && <Tag tone="danger">Nonaktif</Tag>}
                    {s.active && s.mustChangePassword && <Tag tone="warning">Belum ganti kata sandi</Tag>}
                  </div>
                  {editable && (
                    <More title="Ubah">
                      <ActionForm action={updateStaffAction.bind(null, s.id)} submit="Simpan">
                        <Grid className="lg:grid-cols-3">
                          <TextField label="Nama" name="name" defaultValue={s.name} required />
                          <SelectField label="Peran" name="role" options={roles} defaultValue={s.role} />
                          <SelectField label="Cabang" name="branch" options={BRANCH_NAMES} placeholder="Semua cabang" defaultValue={s.branch ?? ""} />
                        </Grid>
                        <Check name="active" defaultChecked={s.active}>
                          Akun aktif
                        </Check>
                      </ActionForm>
                      <div className="mt-4">
                        <ActionForm action={resetPasswordAction.bind(null, s.id)} submit="Reset kata sandi" variant="outline" confirm={`Reset kata sandi ${s.name}?`} />
                      </div>
                    </More>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      </div>
    </>
  );
}
