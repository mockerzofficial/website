import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { type Actor, ErpError } from "../errors";
import { can, type Role } from "../roles";
import { getSettings } from "../settings";
import { isDay, today } from "../time";
import { production, totalPcs } from "../totals";
import { STEP_KEYS, type StepKey, stepRoles } from "../workflow";
import { jobInclude, jobScope } from "./job";
import { filmMeters, loadMinutes } from "./plan";

export const jobRowInclude = {
  items: true,
  steps: { include: { owner: true } },
} satisfies Prisma.JobOrderInclude;
export type JobRow = Prisma.JobOrderGetPayload<{ include: typeof jobRowInclude }>;

/** Tahap yang sedang memegang JO: menunggu paraf atau dikerjakan. */
export const positions = <T extends { key: string; status: string }>(steps: T[]): T[] =>
  STEP_KEYS.flatMap((key) => steps.filter((s) => s.key === key && ["MENUNGGU", "DIKERJAKAN"].includes(s.status)));

/** Tahap yang boleh diparaf peran ini, termasuk syarat penyerahan. */
export function acceptableSteps(role: Role): Prisma.JobStepWhereInput[] {
  return STEP_KEYS.flatMap((key) =>
    ["Diambil", "Dikirim"]
      .filter((delivery) => stepRoles(key, delivery).includes(role))
      .map((delivery) => ({ key, jobOrder: { delivery } })),
  );
}

export async function myTasks(actor: Actor) {
  const active = { status: "AKTIF", ...jobScope(actor) } satisfies Prisma.JobOrderWhereInput;
  const acceptable = acceptableSteps(actor.role);
  const include = { owner: true, jobOrder: { include: jobRowInclude } } satisfies Prisma.JobStepInclude;
  const orderBy = { jobOrder: { deadline: "asc" } } as const;
  const { jamMacet } = await getSettings();
  const watcher = ["DIREKTUR", "SUPERVISOR", "LEADER", "ASISTEN_LEADER"].includes(actor.role);
  const none = Promise.resolve([]);

  const [waiting, holding, shifts, rejects, stuck, replacements, credits, expressCredits, counts, actions, verify, express] =
    await Promise.all([
      acceptable.length
        ? prisma.jobStep.findMany({
            where: {
              AND: [
                { status: "MENUNGGU", jobOrder: active, OR: acceptable },
                // Yang mengerjakan JO tidak boleh memeriksanya sendiri.
                { NOT: { key: "QC", jobOrder: { presses: { some: { operatorId: actor.id } } } } },
              ],
            },
            include,
            orderBy,
          })
        : none,
      prisma.jobStep.findMany({ where: { status: "DIKERJAKAN", ownerId: actor.id, jobOrder: active }, include, orderBy }),
      prisma.jobStep.findMany({ where: { status: "DIKERJAKAN", pendingOwnerId: actor.id, jobOrder: active }, include, orderBy }),
      can(actor.role, "jo.kendali")
        ? prisma.jobOrder.findMany({ where: { ...active, qcs: { some: { action: "TAHAN" } } }, include: jobRowInclude })
        : none,
      watcher
        ? prisma.jobStep.findMany({
            where: {
              status: { in: ["MENUNGGU", "DIKERJAKAN"] },
              since: { lt: new Date(Date.now() - jamMacet * 3_600_000) },
              jobOrder: active,
            },
            include,
            orderBy: { since: "asc" },
          })
        : none,
      can(actor.role, "stok.catat")
        ? prisma.jobOrder
            .findMany({
              where: { ...active, steps: { some: { key: "GUDANG", status: "SELESAI" } }, presses: { some: { pcsReject: { gt: 0 } } } },
              include: jobInclude,
            })
            .then((jobs) => jobs.filter((j) => production(j).shirtsMissing > 0))
        : none,
      can(actor.role, "tempo.setujui")
        ? prisma.jobOrder.findMany({ where: { ...active, paymentMethod: "Tempo", creditApprovedBy: null }, include: jobRowInclude })
        : none,
      can(actor.role, "tempo.setujui")
        ? prisma.dtfOrder.findMany({ where: { paymentMethod: "Tempo", creditApprovedBy: null, status: { not: "DISERAHKAN" } } })
        : none,
      can(actor.role, "stok.setujui") ? prisma.stockCount.findMany({ where: { status: "MENUNGGU" } }) : none,
      prisma.actionLog.findMany({ where: { picId: actor.id, status: "DIBUKA" }, orderBy: { dueOn: "asc" } }),
      can(actor.role, "tindakan.verifikasi")
        ? prisma.actionLog.findMany({ where: { status: "SELESAI", NOT: { picId: actor.id } } })
        : none,
      can(actor.role, "dtf.cetak")
        ? prisma.dtfOrder.findMany({ where: { OR: [{ status: "ANTRIAN", readyToPrint: true }, { status: "CETAK" }] } })
        : none,
    ]);
  return { waiting, holding, shifts, rejects, stuck, replacements, credits, expressCredits, counts, actions, verify, express, watcher };
}

/** Jumlah JO aktif di tiap tahap, untuk pengawas. */
export async function board() {
  const [groups, active, late] = await Promise.all([
    prisma.jobStep.groupBy({
      by: ["key", "status"],
      where: { status: { in: ["MENUNGGU", "DIKERJAKAN"] }, jobOrder: { status: "AKTIF" } },
      _count: true,
    }),
    prisma.jobOrder.count({ where: { status: "AKTIF" } }),
    prisma.jobOrder.count({ where: { status: "AKTIF", deadline: { lt: new Date() }, delivered: null } }),
  ]);
  const count = (key: StepKey, status: string) => groups.find((g) => g.key === key && g.status === status)?._count ?? 0;
  return {
    active,
    late,
    steps: STEP_KEYS.map((key) => ({ key, waiting: count(key, "MENUNGGU"), working: count(key, "DIKERJAKAN") })),
  };
}

/** Beban satu hari produksi. Kemarin yang belum selesai ikut dihitung hari ini. */
export async function planForDay(date: string) {
  if (!isDay(date)) throw new ErpError("Tanggal tidak valid.");
  const [settings, jobs, machines, locked] = await Promise.all([
    getSettings(),
    prisma.jobOrder.findMany({
      where: {
        status: "AKTIF",
        plannedDate: date === today() ? { lte: date } : date,
        steps: { some: { key: "QC", status: { not: "SELESAI" } } },
      },
      include: jobInclude,
      orderBy: [{ deadline: "asc" }],
    }),
    prisma.machine.findMany({ orderBy: { name: "asc" } }),
    prisma.dailyPlan.findUnique({ where: { date }, include: { items: { include: { jobOrder: { include: { steps: true } } } } } }),
  ]);
  const rank = (p: string) => (p === "Urgent" ? 0 : 1);
  jobs.sort((a, b) => rank(a.priority) - rank(b.priority) || a.deadline.getTime() - b.deadline.getTime());
  const rows = jobs.map((job) => ({ job, pcs: totalPcs(job.items), minutes: loadMinutes(job, settings), meters: filmMeters(job) }));
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const minutes = sum((r) => r.minutes);
  return {
    jobs,
    rows,
    machines,
    locked,
    settings,
    minutes,
    meters: sum((r) => r.meters),
    operatorsNeeded: Math.ceil(minutes / settings.menitEfektifShift),
  };
}

export async function staffNames() {
  const rows = await prisma.staff.findMany({ select: { id: true, name: true } });
  return new Map(rows.map((s) => [s.id, s.name]));
}
