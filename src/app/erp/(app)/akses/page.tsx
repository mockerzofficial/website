import type { Metadata } from "next";
import { PageHead, Section, Table } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { can, type Permission, PERMISSIONS, ROLE_KEYS, ROLES } from "@/lib/erp/roles";
import { STEP_KEYS, stepRoles, STEPS } from "@/lib/erp/workflow";

export const metadata: Metadata = { title: "Hak akses" };

export default async function AccessPage() {
  await requirePage();
  return (
    <>
      <PageHead title="Hak akses" note="Tabel ini dibaca langsung dari aturan yang dipakai sistem. Perubahannya lewat pembaruan aplikasi, bukan dari layar ini." />
      <div className="flex flex-col gap-4">
        <Section title="Pemegang tiap tahap JO">
          <Table head={["Tahap", "Boleh memaraf dan mengisi"]}>
            {STEP_KEYS.map((key) => (
              <tr key={key}>
                <td className="whitespace-nowrap">{STEPS[key]}</td>
                <td>
                  {key === "SERAH"
                    ? "Sales (diambil), Kurir (dikirim)"
                    : stepRoles(key, "Diambil").map((r) => ROLES[r]).join(", ")}
                </td>
              </tr>
            ))}
          </Table>
        </Section>
        <Section title="Izin lain">
          <Table head={["Izin", "Peran"]}>
            {(Object.keys(PERMISSIONS) as Permission[]).map((p) => (
              <tr key={p}>
                <td>{PERMISSIONS[p].label}</td>
                <td>{ROLE_KEYS.filter((r) => can(r, p)).map((r) => ROLES[r]).join(", ")}</td>
              </tr>
            ))}
          </Table>
        </Section>
      </div>
    </>
  );
}
