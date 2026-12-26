import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, Facts, Grid, num, PageHead, Section, SelectField, Table, Tag, TextField, TextLink } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { can } from "@/lib/erp/roles";
import { controlPoints, type PointStatus } from "@/lib/erp/service/control";
import { staffNames } from "@/lib/erp/service/queries";
import { getSettings } from "@/lib/erp/settings";
import { formatDateTime, formatDay, isDay, today } from "@/lib/erp/time";
import { checkControlAction, createActionLogAction, fillControlAction } from "../../actions";

export const metadata: Metadata = { title: "Titik kontrol" };

const STATUS: Record<PointStatus, { label: string; tone: "success" | "warning" | "danger" | "ink" }> = {
  HIJAU: { label: "Hijau", tone: "success" },
  KUNING: { label: "Kuning", tone: "warning" },
  MERAH: { label: "Merah", tone: "danger" },
  KOSONG: { label: "Kosong", tone: "ink" },
};
const LOG_STATUS: Record<string, string> = { DIBUKA: "Dikerjakan", SELESAI: "Menunggu verifikasi", TERVERIFIKASI: "Terverifikasi" };

export default async function ControlPage({ searchParams }: { searchParams: Promise<{ tanggal?: string }> }) {
  const user = await requirePage("kontrol.lihat");
  const { tanggal } = await searchParams;
  const date = typeof tanggal === "string" && isDay(tanggal) && tanggal <= today() ? tanggal : today();
  const [points, entry, logs, names, staff] = await Promise.all([
    controlPoints(date, await getSettings()),
    prisma.dailyControl.findUnique({ where: { date } }),
    prisma.actionLog.findMany({
      where: { OR: [{ status: { not: "TERVERIFIKASI" } }, { foundOn: date }] },
      orderBy: { dueOn: "asc" },
    }),
    staffNames(),
    prisma.staff.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const covered = new Set(logs.filter((l) => l.foundOn === date).map((l) => l.point));
  const unanswered = points.filter((p) => p.status === "MERAH" && !covered.has(p.key));
  const isEmpty = points.filter((p) => p.status === "KOSONG").length;

  return (
    <>
      <PageHead title="Titik kontrol" note="Dihitung dari catatan kerja. Kosong berarti tidak ada data, bukan aman.">
        <form className="flex gap-2">
          <Input type="date" name="tanggal" defaultValue={date} max={today()} aria-label="Tanggal" className="h-9 w-40" />
          <Button size="sm" variant="outline" type="submit">
            Tampilkan
          </Button>
        </form>
      </PageHead>
      <div className="flex flex-col gap-4">
        {unanswered.length > 0 && (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {unanswered.map((p) => p.key).join(", ")} merah dan belum punya tindakan. Tindakan wajib ditulis di hari yang sama.
          </p>
        )}
        <Section title={formatDay(date)} aside={isEmpty > 0 && <span className="text-sm text-ink-soft">{isEmpty} titik kosong</span>}>
          <Table head={["Titik", "Hasil", "Target", "Status", "Penanggung jawab", "Pemeriksa"]}>
            {points.map((p) => (
              <tr key={p.key}>
                <td>
                  {p.key} {p.label}
                </td>
                <td className="whitespace-nowrap">{p.value === null ? "-" : `${num(p.value)} ${p.unit}`}</td>
                <td className="whitespace-nowrap">
                  {p.better === "tinggi" ? "min" : "maks"} {num(p.target)} {p.unit}
                </td>
                <td>
                  <Tag tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Tag>
                </td>
                <td>{p.owner}</td>
                <td>{p.checker}</td>
              </tr>
            ))}
          </Table>
        </Section>

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Isian harian SOC">
            {entry ? (
              <Facts
                rows={[
                  ["Form SOC lengkap", `${entry.socForms} dari 5`],
                  ["Barang belum lunas keluar", `${entry.unpaidOut} kasus`],
                  ["Diisi", `${names.get(entry.filledById)}, ${formatDateTime(entry.filledAt)}`],
                  ["Diperiksa", entry.checkedById ? `${names.get(entry.checkedById)}, ${formatDateTime(entry.checkedAt!)}` : "Belum"],
                ]}
              />
            ) : (
              <Empty>Belum diisi Leader.</Empty>
            )}
            <div className="mt-4 flex flex-col gap-4">
              {can(user.role, "kontrol.isi") && !entry?.checkedById && (
                <ActionForm action={fillControlAction} submit={entry ? "Perbaiki isian" : "Simpan isian"}>
                  <input type="hidden" name="date" value={date} />
                  <Grid>
                    <TextField label="Form SOC lengkap dan diparaf" name="socForms" type="number" min={0} max={5} defaultValue={entry?.socForms} hint="Dari 5 form" required />
                    <TextField label="Barang belum lunas keluar" name="unpaidOut" type="number" min={0} defaultValue={entry?.unpaidOut} hint="Tanpa izin tertulis" required />
                  </Grid>
                </ActionForm>
              )}
              {can(user.role, "kontrol.periksa") && entry && !entry.checkedById && (
                <ActionForm action={checkControlAction.bind(null, date)} submit="Sudah saya cocokkan dengan bukti" />
              )}
            </div>
          </Section>

          {can(user.role, "tindakan.tulis") && (
            <Section title="Tulis tindakan">
              <ActionForm action={createActionLogAction} submit="Simpan tindakan" clear>
                <Grid>
                  <SelectField label="Titik kontrol" name="point" placeholder="Pilih titik" options={points.map((p) => ({ value: p.key, label: `${p.key} ${p.label}` }))} required />
                  <SelectField label="Penanggung jawab" name="picId" placeholder="Pilih orang" options={staff.map((s) => ({ value: s.id, label: s.name }))} required />
                  <TextField label="Masalah dan angkanya" name="problem" required />
                  <TextField label="Akar masalah" name="rootCause" required />
                  <TextField label="Tindakan" name="action" required />
                  <TextField label="Batas waktu" name="dueOn" type="date" min={today()} required />
                </Grid>
              </ActionForm>
            </Section>
          )}
        </div>

        <Section title="Log tindakan">
          {logs.length === 0 ? (
            <Empty>Tidak ada tindakan terbuka.</Empty>
          ) : (
            <Table head={["Titik", "Masalah", "Tindakan", "Penanggung jawab", "Batas", "Status"]}>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{l.point}</td>
                  <td>{l.problem}</td>
                  <td>
                    <TextLink href={`/erp/tindakan/${l.id}`}>{l.action}</TextLink>
                  </td>
                  <td>{names.get(l.picId)}</td>
                  <td className={l.status === "DIBUKA" && l.dueOn < today() ? "whitespace-nowrap text-danger" : "whitespace-nowrap"}>{formatDay(l.dueOn)}</td>
                  <td>{LOG_STATUS[l.status]}</td>
                </tr>
              ))}
            </Table>
          )}
        </Section>
      </div>
    </>
  );
}
