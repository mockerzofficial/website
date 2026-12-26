import type { Metadata } from "next";
import { AutoRefresh } from "@/components/erp/refresh";
import { Empty, PageHead, Section, Table, TextLink } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { board, myTasks } from "@/lib/erp/service/queries";
import { formatDateTime, formatDay, today } from "@/lib/erp/time";
import { type StepKey, STEPS } from "@/lib/erp/workflow";
import { JobTable } from "./job-list";

export const metadata: Metadata = { title: "Tugas saya" };

const hours = (since: Date, now: number) => Math.floor((now - since.getTime()) / 3_600_000);

export default async function TasksPage() {
  const user = await requirePage();
  const t = await myTasks(user);
  const summary = t.watcher ? await board() : null;
  // eslint-disable-next-line react-hooks/purity -- komponen server, dihitung sekali per permintaan
  const now = Date.now();
  const steps = (rows: typeof t.stuck, describe: (step: (typeof rows)[number]) => React.ReactNode) => (
    <JobTable jobs={rows.map((s) => s.jobOrder)} note={(_, i) => describe(rows[i])} />
  );
  const nothing = [t.waiting, t.holding, t.shifts, t.rejects, t.replacements, t.credits, t.expressCredits, t.counts, t.actions, t.verify, t.express].every(
    (rows) => rows.length === 0,
  );

  return (
    <>
      <AutoRefresh />
      <PageHead title="Tugas saya" note={formatDay(today())} />
      <div className="flex flex-col gap-4">
        {t.shifts.length > 0 && (
          <Section title="Serah terima shift untuk Anda">{steps(t.shifts, (s) => `${STEPS[s.key as StepKey]}: paraf untuk menerima`)}</Section>
        )}
        {t.rejects.length > 0 && (
          <Section title="Reject menunggu keputusan Anda">
            <JobTable jobs={t.rejects} note={() => "Tentukan K1, K2, atau K3"} />
          </Section>
        )}
        {t.waiting.length > 0 && (
          <Section title="Menunggu paraf Anda">
            {steps(t.waiting, (s) => `${STEPS[s.key as StepKey]}, menunggu ${hours(s.since, now)} jam`)}
          </Section>
        )}
        {t.holding.length > 0 && (
          <Section title="Sedang Anda pegang">
            {steps(t.holding, (s) => `${STEPS[s.key as StepKey]}, sejak ${formatDateTime(s.since)}`)}
          </Section>
        )}
        {t.replacements.length > 0 && (
          <Section title="Butuh kaos pengganti dari Gudang">
            <JobTable jobs={t.replacements} note={() => "Ada reject press, kaos pengganti belum keluar"} />
          </Section>
        )}
        {t.express.length > 0 && (
          <Section title="Antrian DTF Express">
            <p className="text-sm">
              {t.express.length} order siap cetak. <TextLink href="/erp/dtf">Buka antrian</TextLink>
            </p>
          </Section>
        )}
        {(t.credits.length > 0 || t.expressCredits.length > 0) && (
          <Section title="Tempo menunggu persetujuan">
            {t.credits.length > 0 && <JobTable jobs={t.credits} note={() => "Setujui di halaman JO"} />}
            {t.expressCredits.length > 0 && (
              <p className="mt-3 text-sm">
                {t.expressCredits.length} order DTF Express. <TextLink href="/erp/dtf">Buka daftar</TextLink>
              </p>
            )}
          </Section>
        )}
        {t.counts.length > 0 && (
          <Section title="Selisih stok menunggu keputusan">
            <p className="text-sm">
              {t.counts.length} hitungan. <TextLink href="/erp/gudang">Buka gudang</TextLink>
            </p>
          </Section>
        )}
        {(t.actions.length > 0 || t.verify.length > 0) && (
          <Section title="Log tindakan">
            <Table head={["Titik", "Tindakan", "Batas", "Perlu"]}>
              {[...t.actions, ...t.verify].map((a) => (
                <tr key={a.id}>
                  <td>{a.point}</td>
                  <td>
                    <TextLink href={`/erp/tindakan/${a.id}`}>{a.action}</TextLink>
                  </td>
                  <td className={a.status === "DIBUKA" && a.dueOn < today() ? "text-danger" : undefined}>{formatDay(a.dueOn)}</td>
                  <td>{a.status === "DIBUKA" ? "Selesaikan" : "Verifikasi"}</td>
                </tr>
              ))}
            </Table>
          </Section>
        )}
        {nothing && (
          <Section title="Tidak ada tugas yang menunggu Anda">
            <Empty>Daftar ini diperbarui sendiri tiap menit.</Empty>
          </Section>
        )}
        {summary && (
          <Section title="Posisi semua JO" aside={<span className="text-sm text-ink-soft">{summary.active} JO aktif, <b className={summary.late ? "text-danger" : ""}>{summary.late} lewat deadline</b></span>}>
            <Table head={["Tahap", "Menunggu paraf", "Dikerjakan"]}>
              {summary.steps.map((s) => (
                <tr key={s.key}>
                  <td>
                    <TextLink href={`/erp/jo?tahap=${s.key}`}>{STEPS[s.key]}</TextLink>
                  </td>
                  <td>{s.waiting}</td>
                  <td>{s.working}</td>
                </tr>
              ))}
            </Table>
          </Section>
        )}
        {t.stuck.length > 0 && (
          <Section title="JO berhenti terlalu lama">
            {steps(t.stuck, (s) => `${STEPS[s.key as StepKey]}, ${s.owner?.name ?? "belum ada penerima"}, ${hours(s.since, now)} jam`)}
          </Section>
        )}
      </div>
    </>
  );
}
