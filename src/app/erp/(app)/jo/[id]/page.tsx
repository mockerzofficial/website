import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { ActionForm } from "@/components/erp/action-form";
import { Facts, Grid, More, num, PageHead, rupiah, Section, Tag, TextField } from "@/components/erp/ui";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { type Method, METHODS } from "@/lib/erp/options";
import { can } from "@/lib/erp/roles";
import { findJob, missingFor, moneyOf } from "@/lib/erp/service/job";
import { getSettings } from "@/lib/erp/settings";
import { formatDateTime, formatDay } from "@/lib/erp/time";
import { production } from "@/lib/erp/totals";
import { routeSteps, type StepKey, STEPS } from "@/lib/erp/workflow";
import { approveCreditAction, cancelJobAction, payJobAction, reviseJobAction, shortageAction } from "../../../actions";
import { PaymentFields } from "../../fields";
import { DesignPanel } from "./design-panel";
import { SizeTable } from "./size-table";
import { StepPanel } from "./step-panel";

export const metadata: Metadata = { title: "JO" };

const STATUS: Record<string, { label: string; className: string }> = {
  TERKUNCI: { label: "Belum mulai", className: "border-border text-ink-muted" },
  MENUNGGU: { label: "Menunggu paraf", className: "border-warning bg-warning-soft text-warning" },
  DIKERJAKAN: { label: "Dikerjakan", className: "border-ink bg-ink text-paper" },
  SELESAI: { label: "Selesai", className: "border-success-soft bg-success-soft text-success" },
};

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("jo.lihat");
  const { id } = await params;
  const job = await findJob(user, id);
  if (!job) notFound();
  const [events, money, missing, staff, machines, settings] = await Promise.all([
    prisma.jobEvent.findMany({ where: { jobOrderId: id }, include: { actor: true }, orderBy: { at: "desc" } }),
    moneyOf(job),
    missingFor(job),
    prisma.staff.findMany({ where: { active: true }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } }),
    prisma.machine.findMany({ orderBy: { name: "asc" } }),
    getSettings(),
  ]);
  const state = production(job);
  const designMinutes = job.design && Math.round((job.design.fileReadyAt.getTime() - job.design.approvedAt.getTime()) / 60_000);
  const route = routeSteps(job.method as Method);
  const active = job.status === "AKTIF";
  const step = (key: StepKey) => job.steps.find((s) => s.key === key)!;
  const seesMoney = can(user.role, "jo.nilai");
  const contact = can(user.role, "jo.kontak");
  const lead = can(user.role, "jo.kendali");
  const late = active && step("SERAH").status !== "SELESAI" && job.deadline < new Date();
  const inProduction = step("TERIMA").status === "SELESAI" && step("SERAH").status !== "SELESAI";
  const notStarted = !job.stock.length && !job.prints.length && !route.some((k) => !["ORDER", "TERIMA", "DESAIN"].includes(k) && ["DIKERJAKAN", "SELESAI"].includes(step(k).status));
  const needsReplacement = active && step("GUDANG").status === "SELESAI" && state.shirtsMissing > 0 && can(user.role, "stok.catat");

  return (
    <>
      <PageHead title={job.number} note={`${job.customerName}, ${job.branch}`}>
        <LinkButton href={`/erp/jo/${id}/cetak`} size="sm" variant="outline">
          Lembar cetak
        </LinkButton>
      </PageHead>

      <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className={late ? "font-medium text-danger" : undefined}>
          Deadline {formatDateTime(job.deadline)}
          {late && ", sudah lewat"}
        </span>
        {job.priority !== "Normal" && <Tag tone="danger">{job.priority}</Tag>}
        {job.revision > 0 && <Tag tone="warning">Revisi {job.revision}</Tag>}
        {!active && <Tag tone={job.status === "BATAL" ? "danger" : "success"}>{job.status === "BATAL" ? "Dibatalkan" : "Selesai"}</Tag>}
      </p>

      <ol className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {route.map((key) => {
          const s = step(key);
          return (
            <li key={key} className={cn("rounded-xl border px-3 py-2 text-sm", STATUS[s.status].className)}>
              <span className="block font-medium">{STEPS[key]}</span>
              <span className="block text-xs">
                {s.status === "TERKUNCI" || s.status === "MENUNGGU" ? STATUS[s.status].label : `${s.owner?.name ?? "-"}, ${formatDateTime(s.doneAt ?? s.since)}`}
              </span>
              {s.pendingOwner && <span className="block text-xs">Shift ke {s.pendingOwner.name}, belum diparaf</span>}
            </li>
          );
        })}
      </ol>

      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <DesignPanel job={job} user={user} />
          {active &&
            route
              .filter((key) => ["MENUNGGU", "DIKERJAKAN"].includes(step(key).status) || (key === "GUDANG" && needsReplacement))
              .map((key) => <StepPanel key={key} stepKey={key} job={job} user={user} staff={staff} machines={machines} missing={missing} outstanding={money.outstanding} />)}
          <Section title="Rincian kaos">
            <SizeTable job={job} />
            {job.shortagePcs > 0 && <p className="mt-2 text-sm text-warning">Kirim kurang {job.shortagePcs} pcs, disetujui Leader.</p>}
          </Section>
          {(job.prints.length > 0 || job.presses.length > 0 || job.qcs.length > 0) && (
            <Section title="Hasil produksi">
              <Facts
                rows={[
                  ...(job.prints.length ? ([["Cetak DTF", `${num(job.prints.reduce((s, p) => s + p.meterOk, 0), 2)} m OK, ${num(job.prints.reduce((s, p) => s + p.meterReject, 0), 2)} m reject`]] as [string, string][]) : []),
                  ...(job.presses.length ? ([["Press dan sablon", `${job.presses.reduce((s, p) => s + p.pcsOk, 0)} OK, ${job.presses.reduce((s, p) => s + p.pcsReject, 0)} reject`]] as [string, string][]) : []),
                  ...(job.qcs.length ? ([["QC", `${state.good} dari ${state.pcs} pcs lolos, ${job.qcs.reduce((s, q) => s + q.defect, 0)} defect`]] as [string, string][]) : []),
                ]}
              />
            </Section>
          )}
          <Section title="Riwayat paraf">
            <ol className="flex flex-col gap-3 text-sm">
              {events.map((e) => (
                <li key={e.id} className="grid grid-cols-[6.5rem_1fr] gap-3">
                  <time className="text-ink-soft tabular-nums">{formatDateTime(e.at)}</time>
                  <div className="min-w-0 break-words">
                    <span className="font-medium">{e.actor.name}</span>: {e.type.charAt(0) + e.type.slice(1).toLowerCase()}
                    {e.step && `, ${STEPS[e.step as StepKey]}`}
                    {/* Nilai uang di catatan tidak ditampilkan ke peran tanpa akses harga. */}
                    {e.note && <span className="block text-ink-soft">{seesMoney ? e.note : e.note.replace(/(,\s*)?(potongan |piutang )?Rp[\d.]+/g, "")}</span>}
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {(seesMoney || user.role === "KURIR") && (
            <Section title="Pembayaran">
              <Facts
                rows={[
                  ...(seesMoney ? ([["Nilai order", rupiah(money.total)], ["Sudah dibayar", rupiah(money.paid)]] as [string, string][]) : []),
                  ["Sisa tagihan", <b key="s" className={money.outstanding > 0 ? "text-danger" : "text-success"}>{rupiah(money.outstanding)}</b>],
                  ["Metode", job.paymentMethod === "Tempo" ? `Tempo, ${job.creditApprovedBy ? "disetujui" : "belum disetujui"}` : job.paymentMethod],
                ]}
              />
              <div className="mt-4 flex flex-col gap-4">
                {active && can(user.role, "bayar.catat") && money.outstanding > 0 && (
                  <More title="Catat pembayaran">
                    <ActionForm action={payJobAction.bind(null, id)} submit="Simpan pembayaran" clear>
                      <PaymentFields max={money.outstanding} />
                    </ActionForm>
                  </More>
                )}
                {active && can(user.role, "tempo.setujui") && job.paymentMethod === "Tempo" && !job.creditApprovedBy && (
                  <ActionForm action={approveCreditAction.bind(null, id)} submit="Setujui tempo" confirm={`Setujui tempo ${rupiah(money.total)} untuk ${job.customerName}?`} />
                )}
              </div>
            </Section>
          )}
          <Section title="Data order">
            <Facts
              rows={[
                ["Dokumen Accurate", `${job.documentType} ${job.number}`],
                ...(job.documentType === "SO" ? ([["Faktur", job.invoiceNumber]] as [string, string | null][]) : []),
                ["Dibuat", `${job.sales.name}, ${formatDay(job.orderDate)}`],
                ...(contact ? ([["Nomor WA", job.phone]] as [string, string | null][]) : []),
                ["Penyerahan", job.delivery],
                ...(contact && job.delivery === "Dikirim" ? ([["Alamat", job.address]] as [string, string | null][]) : []),
                ["Jenis", job.orderType],
                ["Pengerjaan", METHODS[job.method as Method]],
                ["Produk", [job.product, job.material].filter(Boolean).join(", ")],
                ["Sumber kaos", job.shirtSource],
                ["Posisi cetak", job.printPosition && `${job.printPosition} (${job.printSides} sisi)`],
                ["Mockup", job.method === "POLOS" ? "Tidak perlu" : job.mockupApproved ? "Disetujui" : "Belum disetujui"],
                ["Bukti", job.approvalEvidence],
                ["File desain", job.designFile],
                ["File siap cetak", job.design?.fileName],
                ...(designMinutes !== null
                  ? ([["ACC sampai file siap", <span key="d" className={designMinutes > settings.desainMenit ? "text-danger" : undefined}>{designMinutes} menit, batas {settings.desainMenit}</span>]] as [string, React.ReactNode][])
                  : []),
                ["Meter DTF", job.dtfMeters ? `${num(job.dtfMeters, 2)} m` : ""],
                ["Tanggal produksi", job.plannedDate && formatDay(job.plannedDate)],
                ["Catatan", job.notes],
              ]}
            />
          </Section>
          {active && lead && (
            <Section title="Kendali Leader">
              <div className="flex flex-col gap-3">
                {notStarted ? (
                  <>
                    {step("ORDER").status === "SELESAI" && (
                      <More title="Tarik untuk revisi">
                        <ActionForm action={reviseJobAction.bind(null, id)} submit="Kembalikan ke Sales" confirm="Semua tahap sesudahnya terkunci lagi. Lanjutkan?">
                          <TextField label="Alasan" name="reason" required />
                        </ActionForm>
                      </More>
                    )}
                    <More title="Batalkan JO">
                      <ActionForm action={cancelJobAction.bind(null, id)} submit="Batalkan JO" confirm={`Batalkan ${job.number}? Tidak bisa dibuka lagi.`}>
                        <TextField label="Alasan" name="reason" hint="Pengembalian uang diurus Accounting di luar sistem ini" required />
                      </ActionForm>
                    </More>
                  </>
                ) : (
                  <p className="text-sm text-ink-soft">Produksi sudah mulai. JO tidak bisa direvisi atau dibatalkan lagi.</p>
                )}
                {inProduction && state.qcRemaining > 0 && (
                  <More title="Setujui kirim kurang">
                    <ActionForm action={shortageAction.bind(null, id)} submit="Setujui" confirm="Pelanggan sudah setuju menerima kurang?">
                      <Grid>
                        <TextField label="Kurang (pcs)" name="pcs" type="number" min={1} max={state.qcRemaining} required />
                        <TextField label="Potongan harga (Rp)" name="credit" type="number" min={0} defaultValue={0} />
                      </Grid>
                      <TextField label="Bukti persetujuan pelanggan" name="reason" required />
                    </ActionForm>
                  </More>
                )}
              </div>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
