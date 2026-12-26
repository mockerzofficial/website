import { ActionForm } from "@/components/erp/action-form";
import { Empty, num, Section } from "@/components/erp/ui";
import { cn } from "@/lib/cn";
import { type User } from "@/lib/erp/auth";
import { designStep } from "@/lib/erp/service/design";
import { type Job } from "@/lib/erp/service/job";
import { formatDateTime } from "@/lib/erp/time";
import { removeDesignAction } from "../../../actions";
import { DesignUpload } from "./design-upload";

export function DesignPanel({ job, user }: { job: Job; user: User }) {
  const editable = designStep(job, user) !== null;
  if (job.method === "POLOS" && job.files.length === 0) return null;
  const fixed = job.steps.some((s) => s.key === "DESAIN" && s.status === "SELESAI");
  return (
    <Section title="Desain" aside={job.files.length > 0 && <span className="text-sm text-ink-soft">{fixed ? "Final, terkunci" : "Belum dikunci Designer"}</span>}>
      <div className="flex flex-col gap-4">
        {job.files.length === 0 && <Empty>Belum ada desain yang diunggah.</Empty>}
        {job.files.length > 0 && (
          <ul className={cn("grid gap-4", job.files.length > 1 && "sm:grid-cols-2")}>
            {job.files.map((f) => (
              <li key={f.id} className="flex min-w-0 flex-col gap-2 text-sm">
                {f.hasPreview ? (
                  <a href={`/erp/berkas/${f.id}`} target="_blank" rel="noreferrer" aria-label={`Perbesar desain ${f.label}`}>
                    {/* Latar abu-abu supaya desain putih dan hitam transparan sama-sama terlihat. */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- file privat, tidak lewat pengoptimal gambar */}
                    <img src={`/erp/berkas/${f.id}`} alt={`Desain ${f.label}`} className="h-80 w-full rounded-xl bg-neutral-400 object-contain" />
                  </a>
                ) : (
                  <iframe src={`/erp/berkas/${f.id}`} title={`Desain ${f.label}`} className="h-80 w-full rounded-xl border border-border" />
                )}
                <p className="min-w-0 break-words">
                  <b className="font-medium">{f.label}</b>: {f.fileName}
                  <span className="block text-xs text-ink-soft">
                    {f.width && `${f.width} × ${f.height} px, `}
                    {f.size < 1024 * 1024 ? `${Math.ceil(f.size / 1024)} KB` : `${num(f.size / 1024 / 1024)} MB`}. {f.uploadedBy.name}, {formatDateTime(f.uploadedAt)}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {!f.hasPreview && (
                    <a href={`/erp/berkas/${f.id}`} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
                      Buka PDF
                    </a>
                  )}
                  <a href={`/erp/berkas/${f.id}?asli`} className="font-medium underline underline-offset-4">
                    Unduh file asli
                  </a>
                  {editable && <ActionForm action={removeDesignAction.bind(null, f.id)} submit="Tarik file" variant="outline" confirm={`Tarik ${f.fileName}? Penarikan masuk riwayat.`} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        {editable && <DesignUpload jobId={job.id} />}
      </div>
    </Section>
  );
}
