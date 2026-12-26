import type { Metadata } from "next";
import { ActionForm } from "@/components/erp/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, Facts, More, num, PageHead, Section, Table, Tag, TextField, TextLink } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { can } from "@/lib/erp/roles";
import { planForDay, staffNames } from "@/lib/erp/service/queries";
import { formatDateTime, formatDay, isDay, today } from "@/lib/erp/time";
import { lockPlanAction, rescheduleAction } from "../../actions";
import { Deadline, Positions } from "../job-list";

export const metadata: Metadata = { title: "Rencana produksi" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ tanggal?: string }> }) {
  const user = await requirePage("rencana.lihat");
  const { tanggal } = await searchParams;
  const date = typeof tanggal === "string" && isDay(tanggal) ? tanggal : today();
  const [plan, names] = await Promise.all([planForDay(date), staffNames()]);
  const manage = can(user.role, "rencana.atur");
  const { settings, locked } = plan;
  const ready = plan.machines.filter((m) => m.status === "SIAP");
  const filmFull = plan.meters > settings.kapasitasDtfHarian;
  const present = locked?.operatorsPresent;
  const pressFull = present !== undefined && plan.minutes > present * settings.menitEfektifShift;
  const planned = locked?.items.filter((i) => i.jobOrder.status !== "BATAL") ?? [];
  const done = planned.filter((i) => i.jobOrder.steps.some((s) => s.key === "QC" && s.status === "SELESAI"));

  return (
    <>
      <PageHead title="Rencana produksi" note="Rencana dikunci sebelum pukul 08.00. JO yang belum selesai kemarin ikut ke hari ini.">
        <form className="flex gap-2">
          <Input type="date" name="tanggal" defaultValue={date} aria-label="Tanggal" className="h-9 w-40" />
          <Button size="sm" variant="outline" type="submit">
            Tampilkan
          </Button>
        </form>
      </PageHead>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Section title={`Beban ${formatDay(date)}`}>
            <Facts
              rows={[
                ["JO", `${plan.jobs.length}`],
                ["Press dan sablon", `${num(plan.minutes, 0)} menit, butuh ${plan.operatorsNeeded} operator`],
                [
                  "Film DTF untuk JO",
                  <span key="film" className={filmFull ? "font-medium text-danger" : undefined}>
                    {num(plan.meters)} dari {num(settings.kapasitasDtfHarian)} m{filmFull && ", melebihi kapasitas"}
                  </span>,
                ],
                ["Mesin siap", ready.length ? ready.map((m) => m.name).join(", ") : <span key="m" className="text-danger">Tidak ada</span>],
              ]}
            />
            <p className="mt-3 text-xs text-ink-soft">
              Dasar: {num(settings.menitEfektifShift)} menit efektif per orang, masih asumsi sampai time study dilakukan. Order DTF Express belum termasuk.
            </p>
          </Section>
          <Section title="Kunci rencana">
            {locked ? (
              <>
                <Facts
                  rows={[
                    ["Dikunci", `${names.get(locked.lockedById)}, ${formatDateTime(locked.lockedAt)}`],
                    ["Operator hadir", `${locked.operatorsPresent}`],
                    ["Beban saat dikunci", `${num(locked.loadMinutes, 0)} menit, ${num(locked.dtfMeters)} m`],
                    ["Kendala", locked.issues],
                    ["Tercapai", `${done.length} dari ${planned.length} JO selesai QC`],
                  ]}
                />
                {pressFull && <p className="mt-3 text-sm text-danger">Beban melebihi kapasitas operator yang hadir. Geser JO atau tambah orang.</p>}
              </>
            ) : manage && date >= today() ? (
              <ActionForm action={lockPlanAction.bind(null, date)} submit="Kunci rencana" confirm={`Kunci ${plan.jobs.length} JO untuk ${formatDay(date)}? Rencana yang sudah dikunci tidak bisa diubah.`}>
                <TextField label="Operator press dan sablon hadir" name="operatorsPresent" type="number" min={1} required />
                <TextField label="Kendala" name="issues" />
              </ActionForm>
            ) : (
              <Empty>Belum dikunci.</Empty>
            )}
          </Section>
        </div>
        <Section title="JO dijadwalkan">
          {plan.rows.length === 0 ? (
            <Empty>Belum ada JO di tanggal ini. JO masuk jadwal saat Leader memaraf penerimaan.</Empty>
          ) : (
            <Table head={["JO", "Pelanggan", "Pcs", "Menit", "Film (m)", "Deadline", "Posisi", ...(manage ? [""] : [])]}>
              {plan.rows.map(({ job, pcs, minutes, meters }) => (
                <tr key={job.id}>
                  <td className="whitespace-nowrap">
                    <TextLink href={`/erp/jo/${job.id}`}>{job.number}</TextLink>
                    {job.priority === "Urgent" && (
                      <Tag tone="danger" className="ml-2">
                        Urgent
                      </Tag>
                    )}
                    {job.plannedDate! < date && <span className="block text-xs text-warning">dari {formatDay(job.plannedDate!)}</span>}
                  </td>
                  <td>{job.customerName}</td>
                  <td>{pcs}</td>
                  <td>{num(minutes, 0)}</td>
                  <td>{num(meters)}</td>
                  <td className="whitespace-nowrap">
                    <Deadline job={job} />
                  </td>
                  <td>
                    <Positions job={job} />
                  </td>
                  {manage && (
                    <td className="min-w-48">
                      <More title="Geser">
                        <ActionForm action={rescheduleAction.bind(null, job.id)} submit="Geser jadwal" variant="outline">
                          <TextField label="Tanggal" name="plannedDate" type="date" min={today()} required />
                          <TextField label="Alasan" name="reason" required />
                        </ActionForm>
                      </More>
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </Section>
      </div>
    </>
  );
}
