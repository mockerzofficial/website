import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { checkbox, decimal, documentNumber, localDateTime, oneOf, optionalText, parse, text, whole } from "../input";
import {
  CASH_METHODS,
  CHANNELS,
  DEFECT_CATEGORIES,
  DEFECT_SOURCES,
  DEFECT_TYPES,
  MAIN_PROCESS,
  type Method,
  PRESS_REJECT_CAUSES,
  PRINT_REJECT_CAUSES,
  SHIFTS,
} from "../options";
import { today } from "../time";
import { deliveryBlock, production } from "../totals";
import { reworkSteps, type StepKey } from "../workflow";
import { audit } from "./audit";
import { expressScope } from "./express";
import { complete, findStep, loadJob, logEvent, moneyOf, reopen, requireOwner, type Tx } from "./job";

// ── Desain ─────────────────────────────────────────────────────────────────

export async function finishDesign(actor: Actor, id: string, input: unknown) {
  const data = parse(
    z.object({ approvedAt: localDateTime("Jam ACC customer"), revisions: whole("Jumlah revisi", 0, 50), fileName: text("Nama file siap cetak") }),
    input,
  );
  const fileReadyAt = new Date();
  if (data.approvedAt > fileReadyAt) fail("Jam ACC tidak boleh lebih dari sekarang.");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "DESAIN", actor);
    if (job.files.length === 0) fail("Unggah desain yang sudah disetujui dulu, supaya operator bisa melihatnya.");
    const record = { ...data, fileReadyAt, designerId: actor.id };
    await tx.designRecord.upsert({ where: { jobOrderId: id }, create: { jobOrderId: id, ...record }, update: record });
    await complete(tx, job, "DESAIN", actor, data.fileName);
  });
}

// ── Gudang per JO ──────────────────────────────────────────────────────────

async function requireWarehouse(tx: Tx, actor: Actor, id: string) {
  requirePermission(actor, "stok.catat");
  const job = await loadJob(tx, actor, id);
  if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
  const step = findStep(job, "GUDANG");
  // Pengganti reject boleh dikeluarkan setelah tahap Gudang selesai.
  if (step.status !== "SELESAI") requireOwner(job, "GUDANG", actor);
  return job;
}

export async function issueShirts(actor: Actor, id: string, input: unknown) {
  const data = parse(z.object({ lineKey: text("Baris JO"), itemId: text("Barang"), quantity: whole("Jumlah", 1) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await requireWarehouse(tx, actor, id);
    const state = production(job);
    const line = state.lines.find((l) => l.key === data.lineKey);
    if (!line) fail("Baris kaos tidak ada di JO ini.");
    if (data.quantity > state.shirtsMissing) fail(`Kebutuhan JO tinggal ${Math.max(0, state.shirtsMissing)} pcs.`);
    const item = await tx.stockItem.findUnique({ where: { id: data.itemId } });
    if (!item?.active || item.category !== "Kaos polos") fail("Barang tidak ditemukan.");
    if (item.size !== line.size) fail(`Size barang (${item.size}) tidak sama dengan JO (${line.size}).`);
    const { count } = await tx.stockItem.updateMany({
      where: { id: item.id, quantity: { gte: data.quantity } },
      data: { quantity: { decrement: data.quantity } },
    });
    if (count !== 1) fail(`Stok ${item.name} tinggal ${item.quantity} ${item.unit}.`);
    await tx.stockTransaction.create({
      data: { ...data, type: "KELUAR", jobOrderId: id, document: job.number, occurredOn: today(), staffId: actor.id },
    });
    await logEvent(tx, job, actor, "BARANG KELUAR", "GUDANG", `${data.quantity} ${item.unit} ${item.name}`);
  });
}

export async function returnShirts(actor: Actor, id: string, input: unknown) {
  const { move, ...rest } = parse(z.object({ move: text("Barang", 300), quantity: whole("Jumlah", 1), notes: text("Alasan retur") }), input);
  const [itemId, lineKey = ""] = move.split("::"); // satu pilihan: barang untuk baris JO tertentu
  const data = { ...rest, itemId, lineKey };
  await prisma.$transaction(async (tx) => {
    const job = await requireWarehouse(tx, actor, id);
    const taken = job.stock
      .filter((m) => m.itemId === data.itemId && m.lineKey === data.lineKey)
      .reduce((sum, m) => sum + (m.type === "KELUAR" ? m.quantity : -m.quantity), 0);
    if (data.quantity > taken) fail(`Barang ini baru keluar ${taken} pcs untuk JO ini.`);
    await tx.stockItem.update({ where: { id: data.itemId }, data: { quantity: { increment: data.quantity } } });
    await tx.stockTransaction.create({
      data: { ...data, type: "RETUR", jobOrderId: id, document: job.number, occurredOn: today(), staffId: actor.id },
    });
    await logEvent(tx, job, actor, "BARANG KEMBALI", "GUDANG", `${data.quantity} pcs. ${data.notes}`);
  });
}

export async function depositShirts(actor: Actor, id: string, input: unknown) {
  const data = parse(z.object({ quantity: whole("Jumlah dihitung", 1), notes: text("Kondisi kaos", 500) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "GUDANG", actor);
    const state = production(job);
    if (!state.fromCustomer) fail("Kaos JO ini bukan titipan pelanggan.");
    if (state.deposited > 0) fail("Titipan sudah dicatat.");
    if (data.quantity !== state.pcs) fail(`Jumlah titipan harus ${state.pcs} pcs sesuai JO. Bila berbeda, minta Leader menarik revisi.`);
    await tx.stockTransaction.create({
      data: { ...data, type: "TITIPAN", jobOrderId: id, document: job.number, occurredOn: today(), staffId: actor.id },
    });
    await logEvent(tx, job, actor, "TITIPAN DITERIMA", "GUDANG", `${data.quantity} pcs. ${data.notes}`);
  });
}

export async function finishWarehouse(actor: Actor, id: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "GUDANG", actor);
    const state = production(job);
    if (!state.linesComplete || state.shirtsMissing > 0) fail(`Kaos belum lengkap sesuai JO, kurang ${Math.max(1, state.shirtsMissing)} pcs.`);
    await complete(tx, job, "GUDANG", actor);
  });
}

// ── Cetak DTF ──────────────────────────────────────────────────────────────

const printStart = z.object({ shift: oneOf("Shift", SHIFTS), machineId: text("Mesin") });
const printEnd = z.object({
  meterOk: decimal("Meter OK", 0, 10_000),
  meterReject: decimal("Meter reject", 0, 10_000),
  rejectCause: z.string().optional().transform((v) => v || null),
  notes: optionalText(300),
});

async function openPrint(tx: Tx, actor: Actor, input: unknown, order: { jobOrderId: string } | { dtfOrderId: string }) {
  const data = parse(printStart, input);
  const machine = await tx.machine.findUnique({ where: { id: data.machineId } });
  if (!machine) fail("Mesin tidak ditemukan.");
  if (machine.status !== "SIAP") fail(`${machine.name} sedang diperbaiki.`);
  if (await tx.printRun.findFirst({ where: { machineId: machine.id, endedAt: null } })) {
    fail(`${machine.name} masih mencetak order lain. Isi hasilnya dulu.`);
  }
  if (await tx.printRun.findFirst({ where: { ...order, endedAt: null } })) fail("Order ini sedang dicetak.");
  await tx.printRun.create({ data: { ...data, ...order, operatorId: actor.id } });
}

async function closePrint(tx: Tx, runId: string, input: unknown) {
  const data = parse(printEnd, input);
  if (data.meterOk + data.meterReject <= 0) fail("Isi meter OK atau meter reject.");
  if (data.meterReject > 0 && !PRINT_REJECT_CAUSES.includes(data.rejectCause ?? "")) fail("Penyebab reject wajib dipilih.");
  const { count } = await tx.printRun.updateMany({
    where: { id: runId, endedAt: null },
    data: { ...data, rejectCause: data.meterReject > 0 ? data.rejectCause : null, endedAt: new Date() },
  });
  if (count !== 1) fail("Hasil cetakan ini sudah diisi.");
}

export async function startJobPrint(actor: Actor, id: string, input: unknown) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "DTF", actor);
    await openPrint(tx, actor, input, { jobOrderId: id });
  });
}

export async function endJobPrint(actor: Actor, id: string, runId: string, input: unknown) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "DTF", actor);
    if (!job.prints.some((p) => p.id === runId)) fail("Cetakan tidak ditemukan.");
    await closePrint(tx, runId, input);
  });
}

export async function finishPrint(actor: Actor, id: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    const step = requireOwner(job, "DTF", actor);
    if (job.prints.some((p) => !p.endedAt)) fail("Masih ada cetakan yang belum diisi hasilnya.");
    // Setelah film ditolak atau diulang, harus ada hasil cetak baru.
    const fresh = job.prints.filter((p) => p.endedAt && p.meterOk > 0 && p.endedAt >= step.since);
    if (fresh.length === 0) fail("Belum ada meter OK yang tercatat untuk tahap ini.");
    await complete(tx, job, "DTF", actor, `${fresh.reduce((s, p) => s + p.meterOk, 0)} m OK, film digunting dan diberi label`);
  });
}

/** Order DTF Express: tanpa JO, kunci nomor nota Accurate. */
export async function startExpressPrint(actor: Actor, dtfOrderId: string, input: unknown) {
  requirePermission(actor, "dtf.cetak");
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.dtfOrder.updateMany({
      where: { id: dtfOrderId, status: "ANTRIAN", readyToPrint: true },
      data: { status: "CETAK" },
    });
    if (count !== 1) fail("Order belum siap cetak atau sedang dikerjakan.");
    await openPrint(tx, actor, input, { dtfOrderId });
  });
}

export async function endExpressPrint(actor: Actor, runId: string, input: RawFinish) {
  requirePermission(actor, "dtf.cetak");
  const { finished } = parse(z.object({ finished: checkbox }), input);
  await prisma.$transaction(async (tx) => {
    const run = await tx.printRun.findUnique({ where: { id: runId } });
    if (!run?.dtfOrderId) fail("Cetakan tidak ditemukan.");
    await closePrint(tx, runId, input);
    const ok = await tx.printRun.aggregate({ where: { dtfOrderId: run.dtfOrderId }, _sum: { meterOk: true } });
    if (finished && !ok._sum.meterOk) fail("Order belum punya meter OK, belum bisa ditandai selesai.");
    await tx.dtfOrder.update({
      where: { id: run.dtfOrderId },
      data: finished ? { status: "SELESAI", printedAt: new Date() } : { status: "ANTRIAN" },
    });
  });
}
type RawFinish = Record<string, unknown>;

// ── Press & sablon ─────────────────────────────────────────────────────────

export async function startPress(actor: Actor, id: string, input: unknown) {
  const data = parse(z.object({ shift: oneOf("Shift", SHIFTS), sides: whole("Sisi per pcs", 1, 6) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "PRESS", actor);
    if (job.presses.some((p) => !p.endedAt)) fail("Masih ada pengerjaan yang belum diisi hasilnya.");
    if (production(job).pressRemaining <= 0) fail("Semua pcs sudah dikerjakan.");
    const process = MAIN_PROCESS[job.method as keyof typeof MAIN_PROCESS];
    await tx.pressRun.create({ data: { ...data, process, jobOrderId: id, operatorId: actor.id } });
  });
}

export async function endPress(actor: Actor, id: string, runId: string, input: unknown) {
  const data = parse(
    z.object({ pcsOk: whole("Pcs OK"), pcsReject: whole("Pcs reject"), rejectCause: z.string().optional().transform((v) => v || null) }),
    input,
  );
  if (data.pcsOk + data.pcsReject === 0) fail("Isi pcs OK atau pcs reject.");
  if (data.pcsReject > 0 && !PRESS_REJECT_CAUSES.includes(data.rejectCause ?? "")) fail("Penyebab reject wajib dipilih.");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "PRESS", actor);
    const remaining = production(job).pressRemaining;
    if (data.pcsOk + data.pcsReject > remaining) fail(`Yang belum dikerjakan tinggal ${remaining} pcs.`);
    const { count } = await tx.pressRun.updateMany({
      where: { id: runId, jobOrderId: id, operatorId: actor.id, endedAt: null },
      data: { ...data, rejectCause: data.pcsReject > 0 ? data.rejectCause : null, endedAt: new Date() },
    });
    if (count !== 1) fail("Pengerjaan ini sudah ditutup atau bukan milik Anda.");
  });
}

export async function finishPress(actor: Actor, id: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "PRESS", actor);
    if (job.presses.some((p) => !p.endedAt)) fail("Masih ada pengerjaan yang belum diisi hasilnya.");
    const remaining = production(job).pressRemaining;
    if (remaining > 0) fail(`Pcs OK masih kurang ${remaining}. Bila sebagian reject, minta pengganti ke Gudang.`);
    await complete(tx, job, "PRESS", actor);
  });
}

export async function finishVendor(actor: Actor, id: string, input: unknown) {
  const { note } = parse(z.object({ note: text("Vendor dan hasil hitung", 500) }), input);
  await prisma.$transaction(async (tx) => complete(tx, await loadJob(tx, actor, id), "VENDOR", actor, note));
}

/** Salah ketik diperbaiki pemilik kolomnya sendiri, selama tahap masih ia pegang. */
export async function voidRecord(actor: Actor, id: string, kind: "DTF" | "PRESS" | "QC", recordId: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, kind, actor);
    let detail = "";
    if (kind === "DTF") {
      const run = job.prints.find((p) => p.id === recordId && p.operatorId === actor.id);
      if (!run) fail("Catatan tidak ditemukan atau bukan milik Anda.");
      detail = `${run.meterOk} m OK, ${run.meterReject} m reject`;
      await tx.printRun.delete({ where: { id: run.id } });
    } else if (kind === "PRESS") {
      const run = job.presses.find((p) => p.id === recordId && p.operatorId === actor.id);
      if (!run) fail("Catatan tidak ditemukan atau bukan milik Anda.");
      const issued = job.stock.reduce((s, m) => s + (m.type === "KELUAR" ? m.quantity : m.type === "RETUR" ? -m.quantity : 0), 0);
      const after = production({ ...job, presses: job.presses.filter((p) => p.id !== run.id) });
      if (run.pcsReject > 0 && issued > 0 && after.shirtsMissing < 0) fail("Kaos pengganti reject ini sudah keluar. Minta Gudang meretur dulu.");
      detail = `${run.pcsOk} OK, ${run.pcsReject} reject`;
      await tx.pressRun.delete({ where: { id: run.id } });
    } else {
      const record = job.qcs.find((q) => q.id === recordId && q.inspectorId === actor.id);
      if (!record || record.deciderId) fail("Catatan tidak ditemukan atau sudah diputus Leader.");
      detail = `${record.inspected} diperiksa, ${record.defect} defect`;
      await tx.qcRecord.delete({ where: { id: record.id } });
    }
    await logEvent(tx, job, actor, "CATATAN DIBATALKAN", kind, detail);
    await audit(actor.id, "Batalkan catatan", job.number, `${kind}: ${detail}`, tx);
  });
}

// ── QC & packing ───────────────────────────────────────────────────────────

export async function recordQc(actor: Actor, id: string, input: unknown) {
  const data = parse(
    z.object({
      inspected: whole("Qty diperiksa", 1),
      defect: whole("Qty defect"),
      defectType: z.string().optional().transform((v) => v || null),
      defectFrom: z.string().optional().transform((v) => v || null),
      notes: optionalText(500),
    }),
    input,
  );
  if (data.defect > data.inspected) fail("Qty defect melebihi qty diperiksa.");
  if (data.defect > 0) {
    if (!DEFECT_TYPES.includes(data.defectType ?? "")) fail("Jenis defect wajib dipilih.");
    if (!DEFECT_SOURCES.includes(data.defectFrom ?? "")) fail("Asal defect wajib dipilih.");
  }
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "QC", actor);
    const state = production(job);
    if (state.onHold) fail("Masih ada reject yang menunggu keputusan Leader.");
    if (data.inspected > state.qcRemaining) fail(`Yang belum lolos QC tinggal ${state.qcRemaining} pcs.`);
    const bad = data.defect > 0;
    await tx.qcRecord.create({
      data: {
        ...data,
        defectType: bad ? data.defectType : null,
        defectFrom: bad ? data.defectFrom : null,
        action: bad ? "TAHAN" : "RELEASE",
        jobOrderId: id,
        inspectorId: actor.id,
      },
    });
    await logEvent(tx, job, actor, "QC", "QC", `${data.inspected} diperiksa, ${data.defect} defect`);
  });
}

export async function decideDefect(actor: Actor, id: string, recordId: string, input: unknown) {
  requirePermission(actor, "jo.kendali");
  const data = parse(
    z.object({ category: oneOf("Kategori kerusakan", Object.keys(DEFECT_CATEGORIES)), reprint: checkbox, note: optionalText(300) }),
    input,
  );
  const action = data.category === "K3" ? "GANTI_BARU" : "REWORK"; // IK-PPIC-10 langkah 7
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    const step = findStep(job, "QC");
    if (job.status !== "AKTIF" || step.status !== "DIKERJAKAN") fail("JO ini tidak sedang di QC.");
    const record = job.qcs.find((q) => q.id === recordId && q.action === "TAHAN");
    if (!record) fail("Reject ini sudah diputus.");
    await tx.qcRecord.update({
      where: { id: record.id },
      data: { action, category: data.category, deciderId: actor.id, decidedAt: new Date() },
    });
    const back: StepKey[] = reworkSteps(job.method as Method, action, data.reprint);
    if (back.length) await reopen(tx, job, back);
    await logEvent(tx, job, actor, action === "REWORK" ? "REWORK" : "GANTI BARU", "QC", [`${record.defect} pcs ${data.category}`, data.note].filter(Boolean).join(". "));
  });
}

export async function finishQc(actor: Actor, id: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "QC", actor);
    const state = production(job);
    if (state.onHold) fail("Masih ada reject yang menunggu keputusan Leader.");
    if (state.qcRemaining > 0) fail(`Masih ${state.qcRemaining} pcs yang belum lolos QC.`);
    await complete(tx, job, "QC", actor, `${state.good} pcs dikemas dan diberi label`);
  });
}

// ── Serah terima dan penutupan ─────────────────────────────────────────────

const deliverySchema = z.object({
  channel: text("Cara serah"),
  receivedBy: text("Diterima oleh", 120),
  trackingNo: optionalText(60),
  issue: optionalText(500),
  cashAmount: whole("Uang COD diterima"),
  cashMethod: z.string().optional(),
});

function parseDelivery(input: unknown, order: { delivery: string; outstanding: number; paymentMethod: string | null; creditApprovedBy: string | null }) {
  const data = parse(deliverySchema, input);
  if (!(CHANNELS[order.delivery as keyof typeof CHANNELS] as readonly string[]).includes(data.channel)) fail("Cara serah wajib dipilih.");
  if (data.channel === "Ekspedisi" && !data.trackingNo) fail("Nomor resi wajib diisi untuk ekspedisi.");
  const block = deliveryBlock(order);
  if (block) fail(block);
  const cod = order.paymentMethod === "COD" && order.outstanding > 0;
  if (cod && data.cashAmount !== order.outstanding) fail(`Uang COD harus Rp${order.outstanding.toLocaleString("id-ID")}.`);
  if (cod && !CASH_METHODS.includes(data.cashMethod ?? "")) fail("Cara bayar COD wajib dipilih.");
  if (!cod && data.cashAmount > 0) fail("Pesanan ini bukan COD. Pembayaran dicatat Sales.");
  const { channel, receivedBy, trackingNo, issue } = data;
  return { record: { channel, receivedBy, trackingNo, issue }, payment: cod ? { amount: data.cashAmount, method: data.cashMethod!, reference: "COD" } : null };
}

export async function deliverJob(actor: Actor, id: string, input: unknown) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "SERAH", actor);
    const { outstanding } = await moneyOf(job);
    const { record, payment } = parseDelivery(input, { ...job, outstanding });
    if (payment) await tx.orderPayment.create({ data: { ...payment, jobOrderId: id, staffId: actor.id } });
    // Bila Accounting mengembalikan, waktu serah yang pertama tetap berlaku.
    await tx.delivery.upsert({
      where: { jobOrderId: id },
      create: { ...record, jobOrderId: id, staffId: actor.id, onTime: new Date() <= job.deadline },
      update: record,
    });
    await complete(tx, job, "SERAH", actor, `${record.channel}, diterima ${record.receivedBy}`);
  });
}

export async function deliverExpress(actor: Actor, dtfOrderId: string, input: unknown) {
  requirePermission(actor, "dtf.serah");
  await prisma.$transaction(async (tx) => {
    const order = await tx.dtfOrder.findFirst({ where: { id: dtfOrderId, ...expressScope(actor) }, include: { payments: true } });
    if (!order) fail("Order tidak ditemukan.");
    if (order.status !== "SELESAI") fail("Order belum selesai dicetak atau sudah diserahkan.");
    if ((order.delivery === "Dikirim") !== (actor.role === "KURIR")) fail("Order diambil diserahkan Sales, order dikirim diserahkan Kurir.");
    const outstanding = order.total - order.payments.reduce((s, p) => s + p.amount, 0);
    const { record, payment } = parseDelivery(input, { ...order, outstanding });
    if (payment) await tx.orderPayment.create({ data: { ...payment, dtfOrderId, staffId: actor.id } });
    await tx.delivery.create({ data: { ...record, dtfOrderId, staffId: actor.id, onTime: new Date() <= order.deadline } });
    await tx.dtfOrder.update({ where: { id: dtfOrderId }, data: { status: "DISERAHKAN" } });
  });
}

export async function closeJob(actor: Actor, id: string, input: unknown) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    // JO dari Faktur sudah memakai nomor fakturnya sendiri.
    const invoice = job.documentType === "Faktur" ? job.number : parse(z.object({ invoice: documentNumber("Nomor faktur Accurate") }), input).invoice;
    const { outstanding } = await moneyOf(job);
    if (outstanding > 0 && !(job.paymentMethod === "Tempo" && job.creditApprovedBy)) {
      fail("Masih ada sisa tagihan. Kembalikan JO ke tahap serah terima.");
    }
    await complete(tx, job, "TUTUP", actor, `Faktur ${invoice}${outstanding > 0 ? `, piutang Rp${outstanding.toLocaleString("id-ID")}` : ""}`);
    await tx.jobOrder.update({ where: { id }, data: { status: "SELESAI", invoiceNumber: invoice, closedAt: new Date() } });
  });
}
