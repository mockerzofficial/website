import type { Metadata } from "next";
import { Empty, PageHead, Section, Table } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { staffNames } from "@/lib/erp/service/queries";
import { formatDateTime } from "@/lib/erp/time";

export const metadata: Metadata = { title: "Jejak audit" };

export default async function AuditPage() {
  await requirePage("audit.lihat");
  const [rows, names] = await Promise.all([prisma.auditLog.findMany({ orderBy: { at: "desc" }, take: 200 }), staffNames()]);
  return (
    <>
      <PageHead title="Jejak audit" note="200 kejadian terakhir: akun, stok, standar, pembatalan, dan order DTF. Riwayat paraf ada di halaman tiap JO." />
      <Section title="Kejadian">
        {rows.length === 0 ? (
          <Empty>Belum ada kejadian.</Empty>
        ) : (
          <Table head={["Waktu", "Oleh", "Tindakan", "Objek", "Rincian"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{formatDateTime(r.at)}</td>
                <td>{(r.staffId && names.get(r.staffId)) ?? "Sistem"}</td>
                <td>{r.action}</td>
                <td>{r.target}</td>
                <td>{r.detail}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </>
  );
}
