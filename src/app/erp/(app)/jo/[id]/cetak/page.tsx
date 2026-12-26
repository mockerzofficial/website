import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/erp/refresh";
import { Facts } from "@/components/erp/ui";
import { requirePage } from "@/lib/erp/auth";
import { type Method, METHODS } from "@/lib/erp/options";
import { findJob } from "@/lib/erp/service/job";
import { formatDateTime, formatDay } from "@/lib/erp/time";
import { routeSteps, STEPS } from "@/lib/erp/workflow";
import { SizeTable } from "../size-table";

export const metadata: Metadata = { title: "Cetak JO" };

/** Lembar yang ikut barang di lantai produksi: tanpa harga dan tanpa kontak pelanggan. */
export default async function PrintJobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("jo.lihat");
  const job = await findJob(user, (await params).id);
  if (!job) notFound();
  return (
    <div className="flex flex-col gap-6 bg-white print:gap-4 p-6 text-ink print:p-0">
      <header className="flex items-start justify-between gap-4 border-b-2 border-ink pb-4">
        <div>
          <p className="text-sm">Job order Mockerz</p>
          <h1 className="font-display text-3xl break-all font-semibold">{job.number}</h1>
          {job.revision > 0 && <p className="mt-1 text-lg font-semibold text-danger">REVISI {job.revision}. Lembar sebelumnya tidak berlaku.</p>}
          {job.status === "BATAL" && <p className="mt-1 text-lg font-semibold text-danger">DIBATALKAN</p>}
        </div>
        <div className="flex flex-col items-end gap-2 text-right text-sm">
          <p>
            Deadline <b className="block text-lg">{formatDateTime(job.deadline)}</b>
          </p>
          {job.priority !== "Normal" && <p className="font-semibold">{job.priority}</p>}
          <PrintButton />
        </div>
      </header>
      <Facts
        rows={[
          ["Pelanggan", job.customerName],
          ["Cabang", job.branch],
          ["Dokumen Accurate", job.documentType],
          ["Produk", [job.product, job.material].filter(Boolean).join(", ")],
          ["Sumber kaos", job.shirtSource],
          ["Pengerjaan", METHODS[job.method as Method]],
          ["Tanggal produksi", job.plannedDate && formatDay(job.plannedDate)],
          ["Posisi cetak", job.printPosition && `${job.printPosition} (${job.printSides} sisi)`],
          ["File", job.design?.fileName ?? job.designFile],
          ["Meter DTF", job.dtfMeters ? `${job.dtfMeters} m` : ""],
          ["Penyerahan", job.delivery],
          ["Catatan", job.notes],
        ]}
      />
      <SizeTable job={job} />
      {job.files.some((f) => f.hasPreview) && (
        <div className="grid grid-cols-3 gap-3">
          {job.files
            .filter((f) => f.hasPreview)
            .map((f) => (
              <figure key={f.id} className="break-inside-avoid text-xs">
                {/* eslint-disable-next-line @next/next/no-img-element -- file privat, tidak lewat pengoptimal gambar */}
                <img src={`/erp/berkas/${f.id}`} alt={`Desain ${f.label}`} className="h-48 w-full bg-neutral-300 print:h-36 object-contain [print-color-adjust:exact]" />
                <figcaption className="mt-1">{f.label}</figcaption>
              </figure>
            ))}
        </div>
      )}
      <table className="w-full border-collapse text-sm [&_td]:h-9 print:[&_td]:h-7 [&_td]:border [&_td]:border-ink/40 [&_td]:px-2 [&_th]:border [&_th]:border-ink/40 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left">
        <thead>
          <tr>
            <th>Tahap</th>
            <th>Penerima</th>
            <th>Selesai</th>
          </tr>
        </thead>
        <tbody>
          {routeSteps(job.method as Method).map((key) => {
            const step = job.steps.find((s) => s.key === key);
            return (
              <tr key={key}>
                <td>{STEPS[key]}</td>
                <td>{step?.owner?.name}</td>
                <td>{step?.doneAt && formatDateTime(step.doneAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs">Dicetak {formatDateTime(new Date())}. Posisi terbaru ada di sistem.</p>
    </div>
  );
}
