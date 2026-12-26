import { type Prisma } from "@prisma/client";
import type { Metadata } from "next";
import { Button, LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Empty, PageHead, Section } from "@/components/erp/ui";
import { prisma } from "@/lib/prisma";
import { requirePage } from "@/lib/erp/auth";
import { BRANCH_NAMES } from "@/lib/erp/options";
import { can } from "@/lib/erp/roles";
import { jobScope } from "@/lib/erp/service/job";
import { jobRowInclude } from "@/lib/erp/service/queries";
import { type StepKey, STEP_KEYS, STEPS } from "@/lib/erp/workflow";
import { JobTable } from "../job-list";

export const metadata: Metadata = { title: "Job order" };
const LIMIT = 100;

const VIEWS: Record<string, { label: string; where: () => Prisma.JobOrderWhereInput }> = {
  aktif: { label: "Aktif", where: () => ({ status: "AKTIF" }) },
  lewat: { label: "Lewat deadline", where: () => ({ status: "AKTIF", deadline: { lt: new Date() }, delivered: null }) },
  selesai: { label: "Selesai", where: () => ({ status: "SELESAI" }) },
  batal: { label: "Batal", where: () => ({ status: "BATAL" }) },
  semua: { label: "Semua", where: () => ({}) },
};

export default async function JobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePage("jo.lihat");
  const params = await searchParams;
  const get = (key: string) => (typeof params[key] === "string" ? params[key].trim() : "");
  const q = get("q");
  const view = Object.hasOwn(VIEWS, get("lihat")) ? get("lihat") : "aktif";
  const step = STEP_KEYS.find((k) => k === get("tahap"));
  const branch = BRANCH_NAMES.find((b) => b === get("cabang"));
  const where: Prisma.JobOrderWhereInput = {
    AND: [
      jobScope(user),
      VIEWS[view].where(),
      step ? { steps: { some: { key: step, status: { in: ["MENUNGGU", "DIKERJAKAN"] } } } } : {},
      branch ? { branch } : {},
      q ? { OR: [{ number: { contains: q.toUpperCase() } }, { invoiceNumber: { contains: q.toUpperCase() } }, { customerName: { contains: q } }] } : {},
    ],
  };
  const [jobs, total] = await Promise.all([
    prisma.jobOrder.findMany({ where, include: jobRowInclude, orderBy: { deadline: ["selesai", "batal", "semua"].includes(view) ? "desc" : "asc" }, take: LIMIT }),
    prisma.jobOrder.count({ where }),
  ]);
  return (
    <>
      <PageHead title="Job order">
        {can(user.role, "jo.buat") && (
          <LinkButton href="/erp/jo/baru" size="sm">
            JO baru
          </LinkButton>
        )}
      </PageHead>
      <form className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} placeholder="Nomor SO, faktur, atau pelanggan" aria-label="Cari" className="h-9 w-full sm:w-64" />
        <Select name="lihat" defaultValue={view} aria-label="Status" className="h-9 w-auto">
          {Object.entries(VIEWS).map(([key, v]) => (
            <option key={key} value={key}>
              {v.label}
            </option>
          ))}
        </Select>
        <Select name="tahap" defaultValue={step ?? ""} aria-label="Tahap" className="h-9 w-auto">
          <option value="">Semua tahap</option>
          {STEP_KEYS.map((key: StepKey) => (
            <option key={key} value={key}>
              {STEPS[key]}
            </option>
          ))}
        </Select>
        {!(user.role === "SALES" && user.branch) && (
          <Select name="cabang" defaultValue={branch ?? ""} aria-label="Cabang" className="h-9 w-auto">
            <option value="">Semua cabang</option>
            {BRANCH_NAMES.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        )}
        <Button size="sm" variant="outline" type="submit">
          Terapkan
        </Button>
      </form>
      <Section title={`${total} JO`} aside={total > LIMIT && <span className="text-sm text-ink-soft">Ditampilkan {LIMIT}, persempit pencarian</span>}>
        {jobs.length === 0 ? <Empty>Tidak ada JO yang cocok.</Empty> : <JobTable jobs={jobs} />}
      </Section>
    </>
  );
}
