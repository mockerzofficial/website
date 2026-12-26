import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { day, optionalText, parse, text, whole } from "../input";
import { SETTINGS, type SettingKey, type Settings } from "../settings";
import { formatDay, today } from "../time";
import { production } from "../totals";
import { audit } from "./audit";
import { findStep, type Job, loadJob, logEvent } from "./job";

/** Peta 9.2: beban = pcs x sisi x menit standar. */
export function loadMinutes(job: Job, settings: Settings): number {
  const remaining = Math.max(0, production(job).pressRemaining);
  if (job.method === "DTF") return remaining * job.printSides * settings.pressPerSisi;
  if (job.method === "SABLON") return remaining * job.printSides * settings.sablonPerSisi;
  return 0;
}

export const filmMeters = (job: Job) =>
  job.method === "DTF" ? Math.max(0, job.dtfMeters - job.prints.reduce((s, p) => s + p.meterOk, 0)) : 0;

export async function reschedule(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "rencana.atur");
  const data = parse(z.object({ plannedDate: day("Tanggal produksi"), reason: text("Alasan", 300) }), input);
  if (data.plannedDate < today()) fail("Tanggal produksi sudah lewat.");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF" || findStep(job, "TERIMA").status !== "SELESAI") fail("JO ini belum diterima atau sudah ditutup.");
    if (findStep(job, "QC").status === "SELESAI") fail("Produksi JO ini sudah selesai.");
    await tx.jobOrder.update({ where: { id }, data: { plannedDate: data.plannedDate } });
    await logEvent(tx, job, actor, "JADWAL DIUBAH", "TERIMA", `${job.plannedDate ?? "-"} ke ${data.plannedDate}: ${data.reason}`);
  });
}

export async function lockPlan(actor: Actor, input: unknown, load: { ids: string[]; minutes: number; meters: number }) {
  requirePermission(actor, "rencana.atur");
  const data = parse(
    z.object({ date: day("Tanggal"), operatorsPresent: whole("Operator hadir", 1, 100), issues: optionalText(500) }),
    input,
  );
  if (data.date < today()) fail("Rencana hari yang sudah lewat tidak bisa dikunci.");
  if (load.ids.length === 0) fail("Belum ada JO di tanggal ini.");
  if (await prisma.dailyPlan.findUnique({ where: { date: data.date } })) fail("Rencana hari ini sudah dikunci.");
  await prisma.dailyPlan.create({
    data: {
      ...data,
      loadMinutes: load.minutes,
      dtfMeters: load.meters,
      lockedById: actor.id,
      items: { create: load.ids.map((jobOrderId) => ({ jobOrderId })) },
    },
  });
  await audit(actor.id, "Kunci rencana", formatDay(data.date), `${load.ids.length} JO`);
}

export async function setMachineStatus(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "mesin.atur");
  const data = parse(
    z.object({ status: z.enum(["SIAP", "PERBAIKAN"], "Status wajib dipilih."), statusNote: optionalText(300) }),
    input,
  );
  if (data.status === "PERBAIKAN" && !data.statusNote) fail("Tulis gejala dan perkiraan selesai.");
  const machine = await prisma.machine.update({ where: { id }, data });
  await audit(actor.id, "Status mesin", machine.name, [data.status, data.statusNote].filter(Boolean).join(": "));
}

export async function updateSetting(actor: Actor, key: string, input: unknown) {
  requirePermission(actor, "standar.atur");
  if (!Object.hasOwn(SETTINGS, key)) fail("Standar tidak dikenal.");
  const raw = parse(z.object({ value: text("Nilai") }), input);
  const value = Number(raw.value);
  if (!Number.isFinite(value) || value <= 0) fail("Nilai harus angka lebih dari 0.");
  await prisma.erpSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  await audit(actor.id, "Ubah standar", SETTINGS[key as SettingKey].label, String(value));
}
