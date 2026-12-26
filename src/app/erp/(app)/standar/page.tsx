import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { num, PageHead, Section, SelectField, Table, Tag, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { can } from "@/lib/erp/roles";
import { getSettings, type SettingKey, SETTINGS } from "@/lib/erp/settings";
import { machineAction, settingAction } from "../../actions";

export const metadata: Metadata = { title: "Standar dan mesin" };

export default async function StandardsPage() {
  const user = await requirePage("rencana.lihat");
  const [settings, machines] = await Promise.all([getSettings(), prisma.machine.findMany({ orderBy: { name: "asc" } })]);
  const edit = can(user.role, "standar.atur");
  const editMachine = can(user.role, "mesin.atur");
  const money = can(user.role, "jo.nilai");
  const keys = (Object.keys(SETTINGS) as SettingKey[]).filter((k) => money || SETTINGS[k].unit !== "Rp");
  return (
    <>
      <PageHead title="Standar dan mesin" note="Kolom sumber menunjukkan asal angka. Yang bertanda asumsi atau usulan belum disahkan." />
      <div className="flex flex-col gap-4">
        <Section title="Mesin DTF">
          <ul className="flex flex-col divide-y divide-border">
            {machines.map((m) => (
              <li key={m.id} className="py-3">
                <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                  <b className="font-medium">{m.name}</b> {num(m.metersPerHour)} m/jam
                  <Tag tone={m.status === "SIAP" ? "success" : "danger"}>{m.status === "SIAP" ? "Siap" : "Perbaikan"}</Tag>
                  {m.statusNote && <span className="text-ink-soft">{m.statusNote}</span>}
                </p>
                {editMachine && (
                  <ActionForm action={machineAction.bind(null, m.id)} submit="Simpan status" variant="outline" className="sm:flex-row sm:items-end">
                    <SelectField label="Status" name="status" defaultValue={m.status} options={[{ value: "SIAP", label: "Siap" }, { value: "PERBAIKAN", label: "Perbaikan" }]} />
                    <TextField label="Gejala dan perkiraan selesai" name="statusNote" defaultValue={m.statusNote ?? ""} className="sm:w-80" />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Standar dan target">
          <Table head={["Standar", "Nilai", "Satuan", "Sumber"]}>
            {keys.map((key) => (
              <tr key={key}>
                <td>{SETTINGS[key].label}</td>
                <td>
                  {edit ? (
                    <ActionForm action={settingAction.bind(null, key)} submit="Simpan" variant="outline" className="flex-row flex-wrap items-center gap-2">
                      <input name="value" type="number" step="any" min="0" defaultValue={settings[key]} aria-label={SETTINGS[key].label} className="h-9 w-24 rounded-lg border border-border bg-paper px-2" />
                    </ActionForm>
                  ) : (
                    num(settings[key], 2)
                  )}
                </td>
                <td className="whitespace-nowrap">{SETTINGS[key].unit}</td>
                <td>{/asumsi|usulan/i.test(SETTINGS[key].status) ? <Tag tone="warning">{SETTINGS[key].status}</Tag> : SETTINGS[key].status}</td>
              </tr>
            ))}
          </Table>
        </Section>
      </div>
    </>
  );
}
