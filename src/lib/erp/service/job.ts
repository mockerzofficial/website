import { type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { checkbox, day, decimal, documentNumber, localDateTime, oneOf, optionalText, parse, text, whole } from "../input";
import {
  BRANCH_NAMES,
  CASH_METHODS,
  CUSTOMER_SHIRT,
  DELIVERIES,
  DOCUMENT_TYPES,
  MAX_ITEMS,
  type Method,
  METHODS,
  ORDER_TYPES,
  PAYMENT_METHODS,
  PRIORITIES,
  PRODUCTS,
  SHIRT_SOURCES,
  SIZE_CATEGORIES,
  SIZES,
  SLEEVES,
} from "../options";
import { type Role } from "../roles";
import { getSettings } from "../settings";
import { formatDay, today } from "../time";
import { missingOrderData, orderTotal, paidTotal, production } from "../totals";
import {
  finishStep,
  initialSteps,
  needsOf,
  reopenSteps,
  type StepKey,
  stepRoles,
  STEPS,
  type StepState,
  type StepStatus,
} from "../workflow";
import { audit } from "./audit";

export type Tx = Prisma.TransactionClient;

export const jobInclude = {
  items: { orderBy: { position: "asc" } },
  steps: { include: { owner: true, pendingOwner: true } },
  payments: { orderBy: { at: "asc" } },
  stock: { include: { item: true }, orderBy: { createdAt: "asc" } },
  presses: { include: { operator: true }, orderBy: { startedAt: "asc" } },
  prints: { include: { operator: true, machine: true }, orderBy: { startedAt: "asc" } },
  qcs: { include: { inspector: true, decider: true }, orderBy: { at: "asc" } },
  design: true,
  files: { where: { removedAt: null }, include: { uploadedBy: { select: { name: true } } }, orderBy: { uploadedAt: "asc" } },
  delivered: true,
  sales: true,
} satisfies Prisma.JobOrderInclude;

export type Job = Prisma.JobOrderGetPayload<{ include: typeof jobInclude }>;

/** Sales hanya melihat JO cabangnya; peran produksi melayani semua cabang. */
export const jobScope = (actor: Actor): Prisma.JobOrderWhereInput =>
  actor.role === "SALES" && actor.branch ? { branch: actor.branch } : {};

export async function loadJob(db: Tx, actor: Actor, id: string): Promise<Job> {
  const job = await db.jobOrder.findFirst({ where: { id, ...jobScope(actor) }, include: jobInclude });
  if (!job) fail("JO tidak ditemukan.");
  return job;
}

export const findStep = (job: Job, key: StepKey) => {
  const step = job.steps.find((s) => s.key === key);
  if (!step) fail(`JO ini tidak melewati tahap ${STEPS[key]}.`);
  return step;
};

const states = (job: Job): StepState[] =>
  job.steps.map((s) => ({ key: s.key as StepKey, status: s.status as StepStatus }));

async function applySteps(tx: Tx, job: Job, after: StepState[]) {
  const now = new Date();
  for (const next of after) {
    const step = findStep(job, next.key);
    if (step.status === next.status) continue;
    const { count } = await tx.jobStep.updateMany({
      where: { id: step.id, status: step.status },
      data: {
        status: next.status,
        since: now,
        doneAt: next.status === "SELESAI" ? now : null,
        pendingOwnerId: null,
        ...(next.status === "TERKUNCI" ? { ownerId: null } : {}),
      },
    });
    if (count !== 1) fail("Tahap ini baru saja diubah orang lain. Muat ulang halaman.");
  }
}

export const logEvent = (tx: Tx, job: { id: string }, actor: Actor, type: string, step?: StepKey, note?: string | null) =>
  tx.jobEvent.create({ data: { jobOrderId: job.id, actorId: actor.id, type, step, note } });

export function requireOwner(job: Job, key: StepKey, actor: Actor) {
  if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
  const step = findStep(job, key);
  if (step.status !== "DIKERJAKAN") fail(`Tahap ${STEPS[key]} belum diterima atau sudah selesai.`);
  if (step.ownerId !== actor.id) fail("Hanya pemegang tahap ini yang boleh mengisinya.");
  return step;
}

export async function complete(tx: Tx, job: Job, key: StepKey, actor: Actor, note?: string | null) {
  requireOwner(job, key, actor);
  if (findStep(job, key).pendingOwnerId) fail("Serah terima shift belum diparaf penerima.");
  await applySteps(tx, job, finishStep(job.method as Method, states(job), key));
  await logEvent(tx, job, actor, "SELESAI", key, note);
}

export async function reopen(tx: Tx, job: Job, keys: StepKey[]) {
  await applySteps(tx, job, reopenSteps(job.method as Method, states(job), keys));
}

export async function moneyOf(job: Pick<Job, "items" | "dtfMeters" | "dtfPricePerMeter" | "extraCost" | "discount" | "payments">) {
  const total = orderTotal(job, await getSettings());
  const paid = paidTotal(job.payments);
  return { total, paid, outstanding: total - paid };
}

export async function missingFor(job: Job) {
  const settings = await getSettings();
  const { total, paid } = await moneyOf(job);
  return missingOrderData(job, paid, total, settings.dpMinimum);
}

// ── Data order (Sales) ─────────────────────────────────────────────────────

const orderSchema = z.object({
  documentType: oneOf("Jenis dokumen", DOCUMENT_TYPES),
  number: documentNumber("Nomor dokumen Accurate"),
  orderDate: day("Tanggal order"),
  deadline: localDateTime("Deadline"),
  customerName: text("Nama pelanggan", 120),
  phone: optionalText(30),
  orderType: oneOf("Jenis order", ORDER_TYPES),
  method: oneOf("Cara pengerjaan", Object.keys(METHODS)),
  priority: oneOf("Prioritas", PRIORITIES),
  shirtSource: oneOf("Sumber kaos", SHIRT_SOURCES),
  product: oneOf("Produk", PRODUCTS),
  material: optionalText(60),
  mockupApproved: checkbox,
  approvalEvidence: optionalText(500),
  printPosition: optionalText(300),
  printSides: whole("Jumlah sisi cetak", 1, 6),
  designFile: optionalText(200),
  dtfMeters: decimal("Meter DTF"),
  dtfPricePerMeter: whole("Harga DTF per meter"),
  extraCost: whole("Biaya tambahan"),
  discount: whole("Diskon"),
  paymentMethod: z.string().refine((v) => v === "" || PAYMENT_METHODS.includes(v), "Metode bayar tidak dikenal.").transform((v) => v || null),
  delivery: oneOf("Penyerahan", DELIVERIES),
  address: optionalText(300),
  notes: optionalText(1000),
});

type RawInput = Record<string, unknown>;

function parseItems(input: RawInput) {
  const items = [];
  for (let i = 0; i < MAX_ITEMS; i++) {
    const cell = (name: string) => input[`item.${i}.${name}`];
    const sizes = Object.fromEntries(SIZES.map(({ field, label }) => [field, parse(whole(`Jumlah ${label}`, 0, 100_000), cell(field))]));
    const pcs = Object.values(sizes).reduce((a, b) => a + b, 0);
    if (pcs === 0 && !cell("color")) continue;
    items.push({
      position: i,
      color: parse(text(`Warna baris ${i + 1}`, 60), cell("color")),
      sleeve: parse(oneOf(`Lengan baris ${i + 1}`, SLEEVES), cell("sleeve")),
      sizeCategory: parse(oneOf(`Kategori baris ${i + 1}`, SIZE_CATEGORIES), cell("sizeCategory")),
      basePrice: parse(whole(`Harga baris ${i + 1}`), cell("basePrice")),
      ...(sizes as Record<(typeof SIZES)[number]["field"], number>),
    });
  }
  return items;
}

function parseOrder(input: RawInput) {
  const data = parse(orderSchema, input);
  if (data.method === "POLOS" && data.shirtSource === CUSTOMER_SHIRT) fail("Kaos dari pelanggan tidak bisa dipakai untuk order kaos polos.");
  return { data, items: parseItems(input) };
}

/** Satu dokumen Accurate hanya boleh punya satu JO, supaya pelacakan tidak bercabang. */
async function requireFreeNumber(number: string, exceptId?: string) {
  const taken = await prisma.jobOrder.findFirst({
    where: { OR: [{ number }, { invoiceNumber: number }], NOT: { id: exceptId } },
  });
  if (!taken) return;
  if (taken.number === number) fail(`Nomor ${number} sudah dipakai JO lain. Periksa nomornya di Accurate.`);
  fail(`Faktur ${number} sudah tercatat untuk JO ${taken.number}. Order ini tidak perlu JO baru.`);
}

export async function createJob(actor: Actor, input: RawInput): Promise<string> {
  requirePermission(actor, "jo.buat");
  const { data, items } = parseOrder(input);
  const { branch } = parse(z.object({ branch: oneOf("Cabang", BRANCH_NAMES) }), input);
  if (actor.branch && branch !== actor.branch) fail(`Anda hanya boleh membuat JO cabang ${actor.branch}.`);
  await requireFreeNumber(data.number);
  const settings = await getSettings();
  return prisma.$transaction(async (tx) => {
    const job = await tx.jobOrder.create({
      data: {
        ...data,
        branch,
        salesId: actor.id,
        items: { create: items },
        steps: {
          create: initialSteps(data.method as Method).map((s) => ({ ...s, ownerId: s.key === "ORDER" ? actor.id : null })),
        },
      },
    });
    if (orderTotal({ ...data, items }, settings) < 0) fail("Diskon melebihi nilai order.");
    await logEvent(tx, job, actor, "DIBUAT", "ORDER");
    return job.id;
  });
}

export async function updateJob(actor: Actor, id: string, input: RawInput) {
  requirePermission(actor, "jo.buat");
  const { data, items } = parseOrder(input);
  await requireFreeNumber(data.number, id);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "ORDER", actor);
    if (data.method !== job.method) {
      await tx.jobStep.deleteMany({ where: { jobOrderId: id } });
      await tx.jobStep.createMany({
        data: initialSteps(data.method as Method).map((s) => ({
          ...s,
          jobOrderId: id,
          ownerId: s.key === "ORDER" ? actor.id : null,
        })),
      });
    }
    // Tempo disetujui untuk nilai tertentu; metode atau nilai berubah berarti minta ulang.
    const before = (await moneyOf(job)).total;
    const after = (await moneyOf({ ...job, ...data, items: items.map((i) => ({ ...i, id: "", jobOrderId: id })) })).total;
    if (after < 0) fail("Diskon melebihi nilai order.");
    const keepCredit = data.paymentMethod === "Tempo" && after <= before;
    await tx.jobOrderItem.deleteMany({ where: { jobOrderId: id } });
    await tx.jobOrder.update({
      where: { id },
      data: { ...data, creditApprovedBy: keepCredit ? job.creditApprovedBy : null, items: { create: items } },
    });
    await logEvent(tx, job, actor, "DATA DIUBAH", "ORDER", data.number === job.number ? null : `Nomor ${job.number} menjadi ${data.number}`);
  });
}

export async function submitJob(actor: Actor, id: string) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireOwner(job, "ORDER", actor);
    const missing = await missingFor(job);
    if (missing.length) fail(`Data belum lengkap: ${missing.join(", ")}.`);
    await complete(tx, job, "ORDER", actor);
  });
}

const paymentSchema = z.object({
  amount: whole("Jumlah bayar", 1),
  method: oneOf("Cara bayar", CASH_METHODS),
  reference: optionalText(100),
});

export async function recordPayment(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "bayar.catat");
  const data = parse(paymentSchema, input);
  if (data.method !== "Tunai" && !data.reference) fail("Nomor referensi wajib diisi untuk transfer atau QRIS.");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
    const { outstanding } = await moneyOf(job);
    if (data.amount > outstanding) fail(`Jumlah melebihi sisa tagihan Rp${outstanding.toLocaleString("id-ID")}.`);
    await tx.orderPayment.create({ data: { ...data, jobOrderId: id, staffId: actor.id } });
    await logEvent(tx, job, actor, "PEMBAYARAN", undefined, `${data.method} Rp${data.amount.toLocaleString("id-ID")}`);
  });
}

export async function approveCredit(actor: Actor, id: string) {
  requirePermission(actor, "tempo.setujui");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
    if (job.paymentMethod !== "Tempo") fail("Metode bayar JO ini bukan tempo.");
    await tx.jobOrder.update({ where: { id }, data: { creditApprovedBy: actor.id } });
    await logEvent(tx, job, actor, "TEMPO DISETUJUI");
  });
}

// ── Paraf: menerima, menolak, menyerahkan ──────────────────────────────────

function requireStepRole(job: Job, key: StepKey, role: Role) {
  if (!stepRoles(key, job.delivery).includes(role)) fail(`Tahap ${STEPS[key]} bukan tanggung jawab peran Anda.`);
}

function requireDifferentInspector(job: Job, key: StepKey, staffId: string) {
  if (key === "QC" && job.presses.some((p) => p.operatorId === staffId)) {
    fail("Periksa silang harus dilakukan operator yang tidak mengerjakan JO ini.");
  }
}

export async function acceptStep(actor: Actor, id: string, key: StepKey, input: RawInput) {
  if (input.checked !== "on") fail("Centang pemeriksaan dulu sebelum paraf.");
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
    requireStepRole(job, key, actor.role);
    requireDifferentInspector(job, key, actor.id);
    const step = findStep(job, key);
    if (step.status !== "MENUNGGU") fail("Tahap ini tidak sedang menunggu paraf. Muat ulang halaman.");
    const plannedDate = key === "TERIMA" ? parse(day("Tanggal produksi"), input.plannedDate) : null;
    if (plannedDate && plannedDate < today()) fail("Tanggal produksi sudah lewat.");

    const { count } = await tx.jobStep.updateMany({
      where: { id: step.id, status: "MENUNGGU" },
      data: { status: "DIKERJAKAN", ownerId: actor.id, since: new Date() },
    });
    if (count !== 1) fail("Tahap ini baru saja diterima orang lain.");
    const givers = needsOf(job.method as Method, key).map((n) => findStep(job, n).owner?.name).filter(Boolean);
    await logEvent(tx, job, actor, "PARAF TERIMA", key, `Dari ${givers.join(" dan ")}`);

    // Penerimaan Leader langsung menjadwalkan JO dan membuka tugas Designer dan Gudang.
    if (plannedDate) {
      await tx.jobOrder.update({ where: { id }, data: { plannedDate } });
      await complete(tx, await loadJob(tx, actor, id), "TERIMA", actor, `Dijadwalkan ${formatDay(plannedDate)}`);
    }
  });
}

export async function rejectStep(actor: Actor, id: string, key: StepKey, input: unknown) {
  const data = parse(z.object({ cause: z.string({ error: "Pilih tahap yang harus memperbaiki." }), reason: text("Alasan menolak", 500) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
    requireStepRole(job, key, actor.role);
    if (findStep(job, key).status !== "MENUNGGU") fail("Tahap ini tidak sedang menunggu paraf.");
    const cause = needsOf(job.method as Method, key).find((n) => n === data.cause);
    if (!cause) fail("Pilih tahap yang harus memperbaiki.");
    await reopen(tx, job, [cause]);
    await logEvent(tx, job, actor, "DITOLAK", key, `Kembali ke ${STEPS[cause]}: ${data.reason}`);
  });
}

async function hasOpenRun(tx: Tx, jobOrderId: string) {
  const where = { jobOrderId, endedAt: null };
  return (await tx.printRun.count({ where })) + (await tx.pressRun.count({ where })) > 0;
}

/** Pergantian shift: penyerah menunjuk, penerima memaraf, baru tanggung jawab pindah. */
export async function offerShift(actor: Actor, id: string, key: StepKey, input: unknown) {
  const data = parse(z.object({ staffId: text("Penerima"), note: text("Catatan serah terima", 500) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    const step = requireOwner(job, key, actor);
    if (data.staffId === actor.id) fail("Pilih penerima lain.");
    if (await hasOpenRun(tx, id)) fail("Isi dulu hasil yang sudah selesai sebelum menyerahkan shift.");
    const target = await tx.staff.findUnique({ where: { id: data.staffId } });
    if (!target?.active) fail("Penerima tidak aktif.");
    requireStepRole(job, key, target.role as Role);
    requireDifferentInspector(job, key, target.id);
    await tx.jobStep.update({ where: { id: step.id }, data: { pendingOwnerId: target.id } });
    await logEvent(tx, job, actor, "SERAH SHIFT", key, `Ke ${target.name}: ${data.note}`);
  });
}

export async function acceptShift(actor: Actor, id: string, key: StepKey) {
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    const step = findStep(job, key);
    if (step.status !== "DIKERJAKAN" || step.pendingOwnerId !== actor.id) fail("Tidak ada serah terima shift untuk Anda.");
    requireDifferentInspector(job, key, actor.id);
    await tx.jobStep.update({ where: { id: step.id }, data: { ownerId: actor.id, pendingOwnerId: null } });
    await logEvent(tx, job, actor, "PARAF SHIFT", key, `Dari ${step.owner?.name ?? "-"}`);
  });
}

// ── Kendali Leader ─────────────────────────────────────────────────────────

export async function assignSubstitute(actor: Actor, id: string, key: StepKey, input: unknown) {
  requirePermission(actor, "jo.kendali");
  const data = parse(z.object({ staffId: text("Pengganti"), reason: text("Alasan", 300) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    const step = findStep(job, key);
    if (job.status !== "AKTIF" || step.status !== "DIKERJAKAN") fail("Tahap ini tidak sedang dikerjakan.");
    const target = await tx.staff.findUnique({ where: { id: data.staffId } });
    if (!target?.active) fail("Pengganti tidak aktif.");
    requireStepRole(job, key, target.role as Role);
    requireDifferentInspector(job, key, target.id);
    await tx.jobStep.update({ where: { id: step.id }, data: { ownerId: target.id, pendingOwnerId: null } });
    // Pekerjaan yang masih berjalan ikut pindah, supaya pengganti bisa menutupnya.
    await tx.printRun.updateMany({ where: { jobOrderId: id, endedAt: null }, data: { operatorId: target.id } });
    await tx.pressRun.updateMany({ where: { jobOrderId: id, endedAt: null }, data: { operatorId: target.id } });
    await logEvent(tx, job, actor, "PENGGANTI DITUNJUK", key, `${step.owner?.name ?? "-"} ke ${target.name}: ${data.reason}`);
  });
}

/** Revisi dan pembatalan hanya sebelum barang bergerak atau produksi dimulai. */
function requireNotStarted(job: Job) {
  if (job.status !== "AKTIF") fail("JO ini sudah ditutup.");
  const started = job.steps.some(
    (s) => !["ORDER", "TERIMA", "DESAIN"].includes(s.key) && ["DIKERJAKAN", "SELESAI"].includes(s.status),
  );
  if (started || job.stock.length > 0 || job.prints.length > 0) {
    fail("Kaos sudah diproses Gudang atau produksi sudah mulai, JO tidak bisa ditarik lagi.");
  }
}

export async function reviseJob(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "jo.kendali");
  const { reason } = parse(z.object({ reason: text("Alasan revisi", 500) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireNotStarted(job);
    if (findStep(job, "ORDER").status !== "SELESAI") fail("Data order masih di tangan Sales.");
    await reopen(tx, job, ["ORDER"]);
    await tx.jobOrder.update({ where: { id }, data: { revision: { increment: 1 }, plannedDate: null } });
    await logEvent(tx, job, actor, "DITARIK UNTUK REVISI", "ORDER", reason);
  });
}

export async function cancelJob(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "jo.kendali");
  const { reason } = parse(z.object({ reason: text("Alasan batal", 500) }), input);
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    requireNotStarted(job);
    await tx.jobOrder.update({ where: { id }, data: { status: "BATAL", closedAt: new Date() } });
    await logEvent(tx, job, actor, "DIBATALKAN", undefined, reason);
    await audit(actor.id, "Batalkan JO", job.number, reason, tx);
  });
}

export async function approveShortage(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "jo.kendali");
  const data = parse(
    z.object({ pcs: whole("Kekurangan", 1), credit: whole("Potongan harga"), reason: text("Persetujuan pelanggan", 500) }),
    input,
  );
  await prisma.$transaction(async (tx) => {
    const job = await loadJob(tx, actor, id);
    if (job.status !== "AKTIF" || findStep(job, "TERIMA").status !== "SELESAI" || findStep(job, "SERAH").status === "SELESAI") {
      fail("Kekurangan hanya bisa disetujui selama JO di produksi.");
    }
    const state = production(job);
    if (data.pcs > state.qcRemaining || data.pcs >= state.pcs) {
      fail("Kekurangan melebihi jumlah yang belum lolos QC.");
    }
    const { outstanding } = await moneyOf(job);
    if (data.credit > outstanding) fail("Potongan melebihi sisa tagihan. Pengembalian uang diurus Accounting.");
    await tx.jobOrder.update({
      where: { id },
      data: { shortagePcs: { increment: data.pcs }, discount: { increment: data.credit } },
    });
    await logEvent(tx, job, actor, "KIRIM KURANG DISETUJUI", undefined, `${data.pcs} pcs, potongan Rp${data.credit.toLocaleString("id-ID")}. ${data.reason}`);
    await audit(actor.id, "Setujui kirim kurang", job.number, `${data.pcs} pcs`, tx);
  });
}

/** Untuk halaman: null bila tidak ada atau di luar cabang pemakai. */
export const findJob = (actor: Actor, id: string): Promise<Job | null> =>
  prisma.jobOrder.findFirst({ where: { id, ...jobScope(actor) }, include: jobInclude });
