import { Table, Tag, TextLink } from "@/components/erp/ui";
import { formatDateTime } from "@/lib/erp/time";
import { type JobRow, positions } from "@/lib/erp/service/queries";
import { totalPcs } from "@/lib/erp/totals";
import { type StepKey, STEPS } from "@/lib/erp/workflow";

export function Deadline({ job }: { job: Pick<JobRow, "deadline" | "status"> & { steps: { key: string; status: string }[] } }) {
  const open = job.status === "AKTIF" && !job.steps.some((s) => s.key === "SERAH" && s.status === "SELESAI");
  const late = open && job.deadline < new Date();
  return (
    <span className={late ? "font-medium text-danger" : undefined}>
      {formatDateTime(job.deadline)}
      {late && " (lewat)"}
    </span>
  );
}

export function Positions({ job }: { job: JobRow }) {
  if (job.status !== "AKTIF") return <Tag>{job.status === "SELESAI" ? "Selesai" : "Batal"}</Tag>;
  return (
    <ul className="flex flex-col gap-1">
      {positions(job.steps).map((s) => (
        <li key={s.key}>
          {STEPS[s.key as StepKey]}: {s.status === "MENUNGGU" ? <span className="text-warning">menunggu paraf</span> : s.owner?.name}
        </li>
      ))}
    </ul>
  );
}

export function JobTable({ jobs, note }: { jobs: JobRow[]; note?: (job: JobRow, index: number) => React.ReactNode }) {
  return (
    <Table head={["JO", "Pelanggan", "Pcs", "Deadline", note ? "Tugas" : "Posisi"]}>
      {jobs.map((job, i) => (
        <tr key={`${job.id}-${i}`}>
          <td className="whitespace-nowrap">
            <TextLink href={`/erp/jo/${job.id}`}>{job.number}</TextLink>
            {job.priority !== "Normal" && (
              <Tag tone={job.priority === "Urgent" ? "danger" : "warning"} className="ml-2">
                {job.priority}
              </Tag>
            )}
          </td>
          <td>
            {job.customerName}
            <span className="block text-xs text-ink-soft">{job.branch}</span>
          </td>
          <td>{totalPcs(job.items)}</td>
          <td className="whitespace-nowrap">
            <Deadline job={job} />
          </td>
          <td>{note ? note(job, i) : <Positions job={job} />}</td>
        </tr>
      ))}
    </Table>
  );
}
