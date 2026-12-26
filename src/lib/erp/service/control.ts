import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { day, optionalText, parse, text, whole } from "../input";
import { type Settings } from "../settings";
import { addDays, endOfDay, hourOf, startOfDay, today } from "../time";
import { audit } from "./audit";
import { jobInclude, missingFor } from "./job";

// Titik kontrol Fase 1 yang menyangkut produksi (MN-ADM-03). T10 sampai T12
// (chat, omzet, kas) milik Sales dan Finance, tidak dihitung di sini.
export const POINTS = {
  T01: { label: "Form SOC lengkap dan diparaf", owner: "Leader", checker: "Finance", better: "tinggi", target: 100, yellow: 80, unit: "%" },
  T02: { label: "Data JO lengkap", owner: "Sales", checker: "Leader", better: "tinggi", target: 90, yellow: 70, unit: "%" },
  T03: { label: "Rencana harian tercapai", owner: "Leader", checker: "Supervisor", better: "tinggi", target: 100, yellow: 90, unit: "%" },
  T04: { label: "JO lewat deadline belum diserahkan", owner: "Leader", checker: "Supervisor", better: "rendah", target: 0, yellow: 2, unit: "JO" },
  T05: { label: "Pesanan diserahkan tepat waktu", owner: "Kurir dan Sales", checker: "Leader", better: "tinggi", target: 100, yellow: 95, unit: "%" },
  T06: { label: "Order DTF selesai di hari yang sama", owner: "Operator DTF", checker: "Leader", better: "tinggi", target: 100, yellow: 95, unit: "%" },
  T07: { label: "Mesin DTF terpakai", owner: "Operator DTF", checker: "Leader", better: "tinggi", target: 75, yellow: 60, unit: "%" },
  T08: { label: "Reject film DTF", owner: "Operator DTF", checker: "Leader", better: "rendah", target: 0.5, yellow: 1.5, unit: "%" },
  T09: { label: "Cacat hasil sablon", owner: "Operator Press & Sablon", checker: "Leader", better: "rendah", target: 2, yellow: 3, unit: "%" },
  T13: { label: "Barang belum lunas keluar tanpa izin", owner: "Leader", checker: "Finance", better: "rendah", target: 0, yellow: 0, unit: "kasus" },
} as const;
export type PointKey = keyof typeof POINTS;
export type PointStatus = "HIJAU" | "KUNING" | "MERAH" | "KOSONG";

export function pointStatus(value: number | null, better: "tinggi" | "rendah", target: number, yellow: number): PointStatus {
  if (value === null) return "KOSONG"; // kosong tidak dianggap aman
  if (better === "tinggi") return value >= target ? "HIJAU" : value >= yellow ? "KUNING" : "MERAH";
  return value <= target ? "HIJAU" : value <= yellow ? "KUNING" : "MERAH";
}

const percent = (part: number, whole: number) => (whole === 0 ? null : (part / whole) * 100);

export async function controlPoints(date: string, settings: Settings) {
  const from = startOfDay(date);
  const to = endOfDay(date);
  const cutoff = to < new Date() ? to : new Date();
  const range = { gte: from, lt: to };

  const [entry, created, plan, late, deliveries, express, prints, qcs] = await Promise.all([
    prisma.dailyControl.findUnique({ where: { date } }),
    prisma.jobOrder.findMany({ where: { createdAt: range, status: { not: "BATAL" } }, include: jobInclude }),
    prisma.dailyPlanItem.findMany({ where: { planDate: date }, include: { jobOrder: { include: { steps: true } } } }),
    prisma.jobOrder.count({
      where: {
        deadline: { lt: cutoff },
        status: { not: "BATAL" },
        OR: [{ delivered: null }, { delivered: { at: { gte: cutoff } } }],
      },
    }),
    prisma.delivery.findMany({ where: { jobOrderId: { not: null }, at: range } }),
    prisma.dtfOrder.findMany({ where: { createdAt: range } }),
    prisma.printRun.aggregate({ where: { endedAt: range }, _sum: { meterOk: true, meterReject: true } }),
    prisma.qcRecord.aggregate({ where: { at: range }, _sum: { inspected: true, defect: true } }),
  ]);

  const complete = await Promise.all(created.map(async (job) => (await missingFor(job)).length === 0));
  const planned = plan.filter(({ jobOrder }) => jobOrder.status !== "BATAL");
  const onPlan = planned.filter(({ jobOrder }) => {
    const qc = jobOrder.steps.find((s) => s.key === "QC");
    return qc?.doneAt && qc.doneAt < to;
  });
  const sameDay = express.filter((o) => hourOf(o.createdAt) < settings.jamBatasDtf);
  const ok = prints._sum.meterOk ?? 0;
  const reject = prints._sum.meterReject ?? 0;

  const values: Record<PointKey, number | null> = {
    T01: entry ? percent(entry.socForms, 5) : null,
    T02: percent(complete.filter(Boolean).length, created.length),
    T03: percent(onPlan.length, planned.length),
    T04: late,
    T05: percent(deliveries.filter((d) => d.onTime).length, deliveries.length),
    T06: percent(sameDay.filter((o) => o.printedAt && o.printedAt < to).length, sameDay.length),
    T07: ok + reject > 0 ? percent(ok + reject, settings.kapasitasDtfHarian) : null,
    T08: percent(reject, ok + reject),
    T09: percent(qcs._sum.defect ?? 0, qcs._sum.inspected ?? 0),
    T13: entry ? entry.unpaidOut : null,
  };
  // Batas yang juga ada di Standar mengikuti angka yang ditetapkan Direktur.
  const targets: Partial<Record<PointKey, number>> = {
    T07: settings.targetUtilisasi,
    T08: settings.targetRejectDtf,
    T09: settings.targetDefect,
  };
  return (Object.keys(POINTS) as PointKey[]).map((key) => {
    const point = POINTS[key];
    const target = targets[key] ?? point.target;
    return { key, ...point, target, value: values[key], status: pointStatus(values[key], point.better, target, point.yellow) };
  });
}

export async function fillControl(actor: Actor, input: unknown) {
  requirePermission(actor, "kontrol.isi");
  const data = parse(
    z.object({ date: day("Tanggal"), socForms: whole("Form SOC lengkap", 0, 5), unpaidOut: whole("Barang belum lunas keluar", 0, 1000) }),
    input,
  );
  if (data.date > today()) fail("Tanggal belum terjadi.");
  if (data.date < addDays(today(), -7)) fail("Isian lebih dari 7 hari yang lalu tidak bisa dibuat atau diubah.");
  const existing = await prisma.dailyControl.findUnique({ where: { date: data.date } });
  if (existing?.checkedById) fail("Isian sudah diperiksa Finance dan terkunci.");
  await prisma.dailyControl.upsert({
    where: { date: data.date },
    create: { ...data, filledById: actor.id },
    update: { ...data, filledById: actor.id, filledAt: new Date() },
  });
  await audit(actor.id, "Isian harian", data.date, `SOC ${data.socForms}/5, belum lunas keluar ${data.unpaidOut}`);
}

export async function checkControl(actor: Actor, date: string) {
  requirePermission(actor, "kontrol.periksa");
  const entry = await prisma.dailyControl.findUnique({ where: { date } });
  if (!entry) fail("Isian belum ada.");
  if (entry.filledById === actor.id) fail("Pengisi dan pemeriksa tidak boleh orang yang sama.");
  await prisma.dailyControl.update({ where: { date }, data: { checkedById: actor.id, checkedAt: new Date() } });
  await audit(actor.id, "Periksa isian harian", date);
}

export async function createAction(actor: Actor, input: unknown) {
  requirePermission(actor, "tindakan.tulis");
  const data = parse(
    z.object({
      point: z.string().refine((v) => Object.hasOwn(POINTS, v), "Titik kontrol wajib dipilih."),
      problem: text("Masalah dan angkanya", 500),
      rootCause: text("Akar masalah", 500),
      action: text("Tindakan", 500),
      picId: text("Penanggung jawab"),
      dueOn: day("Batas waktu"),
    }),
    input,
  );
  if (data.dueOn < today()) fail("Batas waktu sudah lewat.");
  const pic = await prisma.staff.findUnique({ where: { id: data.picId } });
  if (!pic?.active) fail("Penanggung jawab tidak aktif.");
  await prisma.actionLog.create({ data: { ...data, foundOn: today(), createdById: actor.id } });
}

export async function finishAction(actor: Actor, id: string, input: unknown) {
  const { result } = parse(z.object({ result: text("Hasil tindakan", 500) }), input);
  const { count } = await prisma.actionLog.updateMany({
    where: { id, picId: actor.id, status: "DIBUKA" },
    data: { status: "SELESAI", result, doneAt: new Date() },
  });
  if (count !== 1) fail("Hanya penanggung jawab yang boleh menyelesaikan tindakan ini.");
}

export async function verifyAction(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "tindakan.verifikasi");
  const data = parse(z.object({ verdict: z.enum(["BERHASIL", "ULANG"]), note: optionalText(300) }), input);
  const log = await prisma.actionLog.findUnique({ where: { id } });
  if (!log || log.status !== "SELESAI") fail("Tindakan ini belum selesai atau sudah diverifikasi.");
  if (log.picId === actor.id) fail("Tindakan harus diverifikasi orang lain.");
  if (data.verdict === "ULANG" && !data.note) fail("Tulis alasan tindakan diulang.");
  await prisma.actionLog.update({
    where: { id },
    data:
      data.verdict === "BERHASIL"
        ? { status: "TERVERIFIKASI", verifiedById: actor.id }
        : { status: "DIBUKA", doneAt: null, result: `Belum berhasil: ${data.note}` },
  });
  await audit(actor.id, data.verdict === "BERHASIL" ? "Verifikasi tindakan" : "Tindakan diulang", log.point, log.action);
}
