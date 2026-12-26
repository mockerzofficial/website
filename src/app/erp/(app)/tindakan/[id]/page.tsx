import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/erp/action-form";
import { Facts, PageHead, Section, SelectField, TextField } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { can } from "@/lib/erp/roles";
import { type PointKey, POINTS } from "@/lib/erp/service/control";
import { staffNames } from "@/lib/erp/service/queries";
import { formatDay } from "@/lib/erp/time";
import { finishActionLogAction, verifyActionLogAction } from "../../../actions";

export const metadata: Metadata = { title: "Tindakan" };
const ACTION_STATUS: Record<string, string> = { DIBUKA: "Dikerjakan", SELESAI: "Menunggu verifikasi", TERVERIFIKASI: "Terverifikasi" };

export default async function ActionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage();
  const { id } = await params;
  const [log, names] = await Promise.all([prisma.actionLog.findUnique({ where: { id } }), staffNames()]);
  // Penanggung jawab boleh membuka tindakannya walau tidak punya akses titik kontrol.
  if (!log || (log.picId !== user.id && !can(user.role, "kontrol.lihat"))) notFound();
  return (
    <>
      <PageHead title={`Tindakan ${log.point}`} note={POINTS[log.point as PointKey]?.label} />
      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Isi tindakan">
          <Facts
            rows={[
              ["Ditemukan", formatDay(log.foundOn)],
              ["Masalah", log.problem],
              ["Akar masalah", log.rootCause],
              ["Tindakan", log.action],
              ["Penanggung jawab", names.get(log.picId)],
              ["Batas waktu", formatDay(log.dueOn)],
              ["Status", ACTION_STATUS[log.status]],
              ["Hasil", log.result],
              ["Diverifikasi", log.verifiedById && names.get(log.verifiedById)],
            ]}
          />
        </Section>
        {log.status === "DIBUKA" && log.picId === user.id && (
          <Section title="Selesaikan">
            <ActionForm action={finishActionLogAction.bind(null, id)} submit="Kirim untuk diverifikasi">
              <TextField label="Hasil tindakan" name="result" required />
            </ActionForm>
          </Section>
        )}
        {log.status === "SELESAI" && log.picId !== user.id && can(user.role, "tindakan.verifikasi") && (
          <Section title="Verifikasi">
            <ActionForm action={verifyActionLogAction.bind(null, id)} submit="Simpan verifikasi">
              <SelectField
                label="Hasil"
                name="verdict"
                options={[
                  { value: "BERHASIL", label: "Berhasil, masalah selesai" },
                  { value: "ULANG", label: "Belum berhasil, ulangi" },
                ]}
              />
              <TextField label="Catatan" name="note" hint="Wajib bila tindakan diulang" />
            </ActionForm>
          </Section>
        )}
      </div>
    </>
  );
}
