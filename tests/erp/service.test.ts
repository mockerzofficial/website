import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { after, before, test } from "node:test";
import type { Actor } from "../../src/lib/erp/errors";
import type { Role } from "../../src/lib/erp/roles";
import type { StepKey } from "../../src/lib/erp/workflow";

// Database sementara; alamatnya harus terpasang sebelum Prisma dimuat.
const dir = mkdtempSync(join(tmpdir(), "erp-test-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.ERP_UPLOAD_DIR = join(dir, "uploads");

const load = async () => ({
  prisma: (await import("../../src/lib/prisma")).prisma,
  job: await import("../../src/lib/erp/service/job"),
  design: await import("../../src/lib/erp/service/design"),
  production: await import("../../src/lib/erp/service/production"),
  express: await import("../../src/lib/erp/service/express"),
  stock: await import("../../src/lib/erp/service/stock"),
  staff: await import("../../src/lib/erp/service/staff"),
  control: await import("../../src/lib/erp/service/control"),
  plan: await import("../../src/lib/erp/service/plan"),
  queries: await import("../../src/lib/erp/service/queries"),
  settings: await import("../../src/lib/erp/settings"),
  time: await import("../../src/lib/erp/time"),
});
let m: Awaited<ReturnType<typeof load>>;
const people: Record<string, Actor> = {};
let serial = 1000;

before(async () => {
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
  m = await load();
  const roles: [string, Role, string?][] = [
    ["sales", "SALES", "Antang"], ["salesGowa", "SALES", "Gowa"], ["leader", "LEADER"], ["designer", "DESIGNER"], ["gudang", "GUDANG"],
    ["dtf", "OPERATOR_DTF"], ["press1", "OPERATOR_PRESS"], ["press2", "OPERATOR_PRESS"], ["kurir", "KURIR"], ["accounting", "ACCOUNTING"],
    ["finance", "FINANCE"], ["purchasing", "PURCHASING"], ["direktur", "DIREKTUR"], ["supervisor", "SUPERVISOR"], ["hc", "HC"],
  ];
  for (const [username, role, branch = null] of roles) {
    const { id } = await m.prisma.staff.create({ data: { username, name: username, role, branch, passwordHash: "x" } });
    people[username] = { id, name: username, role, branch };
  }
  await m.prisma.machine.create({ data: { name: "Mesin A", metersPerHour: 15 } });
  for (const [size, quantity] of [["M", 100], ["L", 3]] as const) {
    await m.prisma.stockItem.create({ data: { code: size, category: "Kaos polos", name: `Kaos ${size}`, color: "Hitam", sleeve: "Pendek", sizeCategory: "Dewasa", size, unit: "pcs", quantity } });
  }
});
after(async () => {
  await m?.prisma.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const order = (extra: Record<string, string> = {}) => ({
  documentType: "SO", number: `SO.2026.12.${++serial}`, branch: "Antang", orderDate: m.time.today(), deadline: `${m.time.addDays(m.time.today(), 2)}T17:00`,
  customerName: "Uji", phone: "08", orderType: "Sablon kaos", method: "DTF", priority: "Normal", shirtSource: "Stok toko", product: "Kaos combed 30s",
  mockupApproved: "on", approvalEvidence: "chat", printPosition: "dada", printSides: "1", dtfMeters: "2", dtfPricePerMeter: "10000",
  paymentMethod: "Transfer", delivery: "Diambil", "item.0.color": "Hitam", "item.0.sleeve": "Pendek", "item.0.sizeCategory": "Dewasa",
  "item.0.basePrice": "50000", "item.0.m": "10", ...extra,
});
const accept = (who: string, id: string, key: StepKey) => m.job.acceptStep(people[who], id, key, { checked: "on", plannedDate: m.time.today() });
const statusOf = async (id: string, key: StepKey) => (await m.prisma.jobStep.findUniqueOrThrow({ where: { jobOrderId_key: { jobOrderId: id, key } } })).status;
const stockOf = async (code: string) => (await m.prisma.stockItem.findUniqueOrThrow({ where: { code } })).quantity;
const issue = async (id: string, quantity: number, code = "M") =>
  m.production.issueShirts(people.gudang, id, { lineKey: `hitam|Pendek|Dewasa|${code}`, itemId: (await m.prisma.stockItem.findUniqueOrThrow({ where: { code } })).id, quantity: String(quantity) });

async function accepted(extra: Record<string, string> = {}, payment = "520000") {
  const id = await m.job.createJob(people.sales, order(extra));
  if (payment !== "0") await m.job.recordPayment(people.sales, id, { amount: payment, method: "Tunai" });
  await m.job.submitJob(people.sales, id);
  await accept("leader", id, "TERIMA");
  return id;
}
async function print(id: string) {
  const machine = await m.prisma.machine.findFirstOrThrow();
  await m.production.startJobPrint(people.dtf, id, { shift: "Shift 1", machineId: machine.id });
  const run = await m.prisma.printRun.findFirstOrThrow({ where: { jobOrderId: id, endedAt: null } });
  await m.production.endJobPrint(people.dtf, id, run.id, { meterOk: "2", meterReject: "0" });
  await m.production.finishPrint(people.dtf, id);
}
async function press(who: string, id: string, ok: number, reject = 0) {
  await m.production.startPress(people[who], id, { shift: "Shift 1", sides: "1" });
  const run = await m.prisma.pressRun.findFirstOrThrow({ where: { jobOrderId: id, endedAt: null } });
  await m.production.endPress(people[who], id, run.id, { pcsOk: String(ok), pcsReject: String(reject), rejectCause: reject ? "Posisi miring" : "" });
}
const picture = (format: "png" | "tiff" = "png") =>
  sharp({ create: { width: 40, height: 20, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.5 } } }).toFormat(format).toBuffer();
const upload = async (who: string, id: string, data?: Buffer) =>
  m.design.addDesign(people[who], id, { label: "Depan", fileName: "desain.png" }, data ?? (await picture()));
async function toPress(extra: Record<string, string> = {}, payment?: string) {
  const id = await accepted(extra, payment);
  await accept("designer", id, "DESAIN");
  await upload("designer", id);
  await m.production.finishDesign(people.designer, id, { approvedAt: `${m.time.today()}T00:00`, revisions: "0", fileName: "a.tiff" });
  await accept("gudang", id, "GUDANG");
  await issue(id, 10);
  await m.production.finishWarehouse(people.gudang, id);
  await accept("dtf", id, "DTF");
  await print(id);
  await accept("press1", id, "PRESS");
  return id;
}
async function toQc(extra?: Record<string, string>, payment?: string) {
  const id = await toPress(extra, payment);
  await press("press1", id, 10);
  await m.production.finishPress(people.press1, id);
  await accept("press2", id, "QC");
  return id;
}

test("JO DTF berjalan dari Sales sampai Accounting", async () => {
  const id = await toQc();
  await m.production.recordQc(people.press2, id, { inspected: "10", defect: "0" });
  await m.production.finishQc(people.press2, id);
  await accept("sales", id, "SERAH");
  await m.production.deliverJob(people.sales, id, { channel: "Ojol", receivedBy: "Uji" });
  await accept("accounting", id, "TUTUP");
  await m.production.closeJob(people.accounting, id, { invoice: "F-1" });
  const jo = await m.prisma.jobOrder.findUniqueOrThrow({ where: { id }, include: { delivered: true } });
  assert.equal(jo.status, "SELESAI");
  assert.equal(jo.delivered?.onTime, true);
  assert.match(jo.number, /^SO\.2026\.12\.\d+$/, "nomor JO sama dengan nomor SO");
  assert.equal(jo.invoiceNumber, "F-1");
  await assert.rejects(m.job.createJob(people.sales, order({ documentType: "Faktur", number: "f-1" })), /sudah tercatat untuk JO SO\.2026/);
});

test("JO dari Faktur ditutup dengan nomor yang sama", async () => {
  const id = await toQc({ documentType: "Faktur", number: "INV.77" });
  await m.production.recordQc(people.press2, id, { inspected: "10", defect: "0" });
  await m.production.finishQc(people.press2, id);
  await accept("sales", id, "SERAH");
  await m.production.deliverJob(people.sales, id, { channel: "Ojol", receivedBy: "Uji" });
  await accept("accounting", id, "TUTUP");
  await m.production.closeJob(people.accounting, id, {});
  assert.equal((await m.job.findJob(people.leader, id))?.invoiceNumber, "INV.77");
});

test("desain: wajib ada, terkunci setelah selesai, dan hanya dibaca yang berhak", async () => {
  const id = await accepted();
  await assert.rejects(upload("designer", id), /hanya bisa diubah/, "belum diparaf");
  await accept("designer", id, "DESAIN");
  const finish = () => m.production.finishDesign(people.designer, id, { approvedAt: `${m.time.today()}T00:00`, revisions: "0", fileName: "a.tiff" });
  await assert.rejects(finish(), /Unggah desain/);
  await assert.rejects(upload("sales", id), /hanya bisa diubah/);
  await assert.rejects(upload("designer", id, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/>")), /tidak bisa dibaca/);
  await assert.rejects(upload("designer", id, Buffer.from("<script>alert(1)</script>")), /tidak bisa dibaca/);
  const count = () => readdirSync(process.env.ERP_UPLOAD_DIR!).length;
  await upload("designer", id, await picture("tiff"));
  const [file] = (await m.job.findJob(people.leader, id))!.files;
  assert.deepEqual([file.mime, file.width, file.height], ["image/tiff", 40, 20]);
  assert.equal((await m.design.readDesign(people.press1, file.id, false))?.mime, "image/webp");
  assert.equal((await m.design.readDesign(people.press1, file.id, true))?.mime, "image/tiff");
  assert.equal(await m.design.readDesign(people.salesGowa, file.id, false), null);
  await assert.rejects(m.design.readDesign(people.hc, file.id, false), /tidak punya akses/);
  const stored = count();
  await m.design.removeDesign(people.designer, file.id);
  assert.equal(count(), stored, "versi lama tetap disimpan");
  assert.equal(await m.design.readDesign(people.press1, file.id, false), null);
  await assert.rejects(finish(), /Unggah desain/);
  await upload("designer", id);
  await finish();
  await assert.rejects(upload("designer", id), /hanya bisa diubah/);
  const [locked] = (await m.job.findJob(people.leader, id))!.files;
  await assert.rejects(m.design.removeDesign(people.designer, locked.id), /hanya bisa diubah/);
});

test("data tidak lengkap dan DP kurang tidak bisa diserahkan ke Leader", async () => {
  const id = await m.job.createJob(people.sales, order({ phone: "", approvalEvidence: "" }));
  await assert.rejects(m.job.submitJob(people.sales, id), /nomor WA.*bukti persetujuan.*DP minimal/);
});

test("nomor JO tidak boleh dipakai ulang", async () => {
  await m.job.createJob(people.sales, order({ number: "SO-A-9999" }));
  await assert.rejects(m.job.createJob(people.sales, order({ number: " so-a-9999 " })), /sudah dipakai/);
  await m.job.createJob(people.sales, order({ number: "SO-B-9999" })); // 4 digit akhir sama bukan bentrok
  const id = await m.job.createJob(people.sales, order({ number: "SO-SALAH" }));
  await assert.rejects(m.job.updateJob(people.sales, id, order({ number: "SO-A-9999" })), /sudah dipakai/);
  await m.job.updateJob(people.sales, id, order({ number: "SO-BENAR" }));
  assert.equal((await m.job.findJob(people.sales, id))?.number, "SO-BENAR");
});

test("peran lain, cabang lain, dan bukan pemegang ditolak", async () => {
  const id = await m.job.createJob(people.sales, order());
  await assert.rejects(m.job.createJob(people.leader, order()), /tidak punya akses/);
  await assert.rejects(m.job.createJob(people.sales, order({ branch: "Gowa" })), /cabang Antang/);
  await assert.rejects(m.job.recordPayment(people.salesGowa, id, { amount: "1", method: "Tunai" }), /tidak ditemukan/);
  await m.job.recordPayment(people.sales, id, { amount: "520000", method: "Tunai" });
  await assert.rejects(m.job.submitJob(people.leader, id), /Hanya pemegang/);
  await m.job.submitJob(people.sales, id);
  await assert.rejects(accept("gudang", id, "TERIMA"), /bukan tanggung jawab/);
  await assert.rejects(accept("designer", id, "DESAIN"), /tidak sedang menunggu/);
});

test("operator yang mengerjakan press tidak bisa memeriksa JO yang sama", async () => {
  const id = await toPress();
  await press("press1", id, 10);
  await m.production.finishPress(people.press1, id);
  await assert.rejects(accept("press1", id, "QC"), /Periksa silang/);
  await accept("press2", id, "QC");
  await assert.rejects(m.job.offerShift(people.press2, id, "QC", { staffId: people.press1.id, note: "x" }), /Periksa silang/);
});

test("barang belum lunas ditahan sampai dibayar", async () => {
  const id = await toQc({}, "260000");
  await m.production.recordQc(people.press2, id, { inspected: "10", defect: "0" });
  await m.production.finishQc(people.press2, id);
  await accept("sales", id, "SERAH");
  const input = { channel: "Ojol", receivedBy: "Uji" };
  await assert.rejects(m.production.deliverJob(people.sales, id, input), /belum lunas/);
  await m.job.recordPayment(people.sales, id, { amount: "260000", method: "Tunai" });
  await m.production.deliverJob(people.sales, id, input);
  assert.equal(await statusOf(id, "TUTUP"), "MENUNGGU");
});

test("COD dikirim Kurir dan uangnya harus pas", async () => {
  const id = await toQc({ paymentMethod: "COD", delivery: "Dikirim", address: "Jalan Uji" }, "260000");
  await m.production.recordQc(people.press2, id, { inspected: "10", defect: "0" });
  await m.production.finishQc(people.press2, id);
  await assert.rejects(accept("sales", id, "SERAH"), /bukan tanggung jawab/);
  await accept("kurir", id, "SERAH");
  const input = { channel: "Internal Kurir", receivedBy: "Uji", cashMethod: "Tunai" };
  await assert.rejects(m.production.deliverJob(people.kurir, id, { ...input, cashAmount: "100" }), /harus Rp260\.000/);
  await m.production.deliverJob(people.kurir, id, { ...input, cashAmount: "260000" });
  const jo = await m.job.findJob(people.leader, id);
  assert.equal((await m.job.moneyOf(jo!)).outstanding, 0);
});

test("tempo butuh persetujuan Finance", async () => {
  const id = await m.job.createJob(people.sales, order({ paymentMethod: "Tempo" }));
  await assert.rejects(m.job.submitJob(people.sales, id), /persetujuan tempo/);
  await assert.rejects(m.job.approveCredit(people.leader, id), /tidak punya akses/);
  await m.job.approveCredit(people.finance, id);
  await m.job.submitJob(people.sales, id);
  assert.equal(await statusOf(id, "TERIMA"), "MENUNGGU");
});

test("defect K3: Leader memutus, Gudang mengganti, lalu diulang sampai lolos", async () => {
  const id = await toQc();
  const before = await stockOf("M");
  await m.production.recordQc(people.press2, id, { inspected: "10", defect: "2", defectType: "Posisi miring", defectFrom: "Press" });
  await assert.rejects(m.production.finishQc(people.press2, id), /menunggu keputusan Leader/);
  const qc = await m.prisma.qcRecord.findFirstOrThrow({ where: { jobOrderId: id, action: "TAHAN" } });
  await assert.rejects(m.production.decideDefect(people.press2, id, qc.id, { category: "K3" }), /tidak punya akses/);
  await m.production.decideDefect(people.leader, id, qc.id, { category: "K3" });
  assert.equal(await statusOf(id, "GUDANG"), "DIKERJAKAN");
  assert.equal(await statusOf(id, "QC"), "TERKUNCI");
  await assert.rejects(m.production.finishWarehouse(people.gudang, id), /kurang 2 pcs/);
  await assert.rejects(issue(id, 3), /tinggal 2/);
  await issue(id, 2);
  await m.production.finishWarehouse(people.gudang, id);
  assert.equal(await stockOf("M"), before - 2);
  await accept("press1", id, "PRESS");
  await press("press1", id, 2);
  await m.production.finishPress(people.press1, id);
  await accept("press2", id, "QC");
  await m.production.recordQc(people.press2, id, { inspected: "2", defect: "0" });
  await m.production.finishQc(people.press2, id);
  assert.equal(await statusOf(id, "SERAH"), "MENUNGGU");
});

test("reject press: pcs tidak bisa ditutup kurang, Gudang melihat pengganti", async () => {
  const id = await toPress();
  await press("press1", id, 9, 1);
  await assert.rejects(m.production.finishPress(people.press1, id), /kurang 1/);
  const tasks = await m.queries.myTasks(people.gudang);
  assert.ok(tasks.replacements.some((j) => j.id === id));
  await issue(id, 1);
  await press("press1", id, 1);
  await m.production.finishPress(people.press1, id);
});

test("stok kurang ditolak dan tidak pernah minus", async () => {
  const id = await accepted({ "item.0.m": "0", "item.0.l": "10" });
  await accept("gudang", id, "GUDANG");
  await assert.rejects(issue(id, 10, "L"), /tinggal 3/);
  assert.equal(await stockOf("L"), 3);
});

test("pergantian shift butuh paraf dua pihak", async () => {
  const id = await toPress();
  await m.job.offerShift(people.press1, id, "PRESS", { staffId: people.press2.id, note: "sisa 10" });
  await assert.rejects(m.production.startPress(people.press2, id, { shift: "Shift 2", sides: "1" }), /Hanya pemegang/);
  await assert.rejects(m.job.acceptShift(people.dtf, id, "PRESS"), /Tidak ada serah terima/);
  await m.job.acceptShift(people.press2, id, "PRESS");
  await m.production.startPress(people.press2, id, { shift: "Shift 2", sides: "1" });
});

test("revisi hanya sebelum barang bergerak", async () => {
  const id = await accepted();
  await assert.rejects(m.job.reviseJob(people.sales, id, { reason: "x" }), /tidak punya akses/);
  await m.job.reviseJob(people.leader, id, { reason: "salah warna" });
  assert.equal(await statusOf(id, "ORDER"), "DIKERJAKAN");
  assert.equal(await statusOf(id, "DESAIN"), "TERKUNCI");
  await m.job.submitJob(people.sales, id);
  await accept("leader", id, "TERIMA");
  await accept("gudang", id, "GUDANG");
  await assert.rejects(m.job.cancelJob(people.leader, id, { reason: "x" }), /tidak bisa ditarik/);
});

test("dua orang memaraf bersamaan: hanya satu yang jadi pemegang", async () => {
  const id = await toPress();
  await press("press1", id, 10);
  await m.production.finishPress(people.press1, id);
  const extra = await m.prisma.staff.create({ data: { username: "press3", name: "press3", role: "OPERATOR_PRESS", passwordHash: "x" } });
  people.press3 = { id: extra.id, name: "press3", role: "OPERATOR_PRESS", branch: null };
  const results = await Promise.allSettled([accept("press2", id, "QC"), accept("press3", id, "QC")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
});

test("order DTF Express: bayar dulu, baru cetak, baru serah", async () => {
  await m.express.createExpress(people.sales, {
    noteNumber: "N-1", branch: "Antang", customerName: "Uji", lengthCm: "100", paymentMethod: "Tunai", delivery: "Diambil",
    priority: "Normal", deadline: `${m.time.addDays(m.time.today(), 1)}T10:00`,
  });
  const { id, total } = await m.prisma.dtfOrder.findUniqueOrThrow({ where: { noteNumber: "N-1" } });
  assert.equal(total, 30_000);
  const machine = await m.prisma.machine.findFirstOrThrow();
  const start = () => m.production.startExpressPrint(people.dtf, id, { shift: "Shift 1", machineId: machine.id });
  await assert.rejects(m.express.markExpressReady(people.sales, id, { designApproved: "on" }), /Belum ada DP/);
  await assert.rejects(start(), /belum siap cetak/);
  await m.express.payExpress(people.sales, id, { amount: "15000", method: "Tunai" });
  await m.express.markExpressReady(people.sales, id, { designApproved: "on" });
  await start();
  const run = await m.prisma.printRun.findFirstOrThrow({ where: { dtfOrderId: id } });
  await m.production.endExpressPrint(people.dtf, run.id, { meterOk: "1", meterReject: "0", finished: "on" });
  const input = { channel: "Ojol", receivedBy: "Uji" };
  await assert.rejects(m.production.deliverExpress(people.salesGowa, id, input), /tidak ditemukan/);
  await assert.rejects(m.production.deliverExpress(people.sales, id, input), /belum lunas/);
  await m.express.payExpress(people.sales, id, { amount: "15000", method: "Tunai" });
  await m.production.deliverExpress(people.sales, id, input);
});

test("penyesuaian stok: penyebab wajib, Direktur memutus, transaksi sesudah hitungan aman", async () => {
  const item = await m.prisma.stockItem.create({ data: { code: "TINTA", category: "Tinta DTF", name: "Tinta", unit: "liter", quantity: 10 } });
  await m.stock.countStock(people.gudang, { itemId: item.id, physicalQty: "8" });
  await m.stock.issueStock(people.gudang, { itemId: item.id, quantity: "1", document: "SO-1", occurredOn: m.time.today() });
  const count = await m.prisma.stockCount.findFirstOrThrow({ where: { itemId: item.id } });
  await assert.rejects(m.stock.decideCount(people.gudang, count.id, true), /tidak punya akses/);
  await assert.rejects(m.stock.decideCount(people.direktur, count.id, true), /belum punya penyebab/);
  await m.stock.explainCount(people.gudang, count.id, { cause: "tumpah" });
  await m.stock.decideCount(people.direktur, count.id, true);
  assert.equal(await stockOf("TINTA"), 7);
});

test("titik kontrol: pengisi bukan pemeriksa, verifikasi oleh orang lain", async () => {
  const date = m.time.today();
  const before = await m.control.controlPoints(date, await m.settings.getSettings());
  assert.equal(before.find((p) => p.key === "T01")?.status, "KOSONG");
  await m.control.fillControl(people.leader, { date, socForms: "3", unpaidOut: "0" });
  await assert.rejects(m.control.checkControl(people.leader, date), /tidak punya akses/);
  await m.control.checkControl(people.finance, date);
  await assert.rejects(m.control.fillControl(people.leader, { date, socForms: "5", unpaidOut: "0" }), /terkunci/);
  const points = await m.control.controlPoints(date, await m.settings.getSettings());
  assert.equal(points.find((p) => p.key === "T01")?.status, "MERAH");
  assert.equal(points.find((p) => p.key === "T13")?.status, "HIJAU");

  await m.control.createAction(people.leader, { point: "T01", problem: "3/5", rootCause: "a", action: "b", picId: people.supervisor.id, dueOn: date });
  const log = await m.prisma.actionLog.findFirstOrThrow();
  await m.control.finishAction(people.supervisor, log.id, { result: "ok" });
  await assert.rejects(m.control.verifyAction(people.supervisor, log.id, { verdict: "BERHASIL" }), /orang lain/);
  await m.control.verifyAction(people.direktur, log.id, { verdict: "BERHASIL" });
});

test("rencana terkunci sekali", async () => {
  const date = m.time.today();
  const day = await m.queries.planForDay(date);
  assert.ok(day.jobs.length > 0);
  const load = { ids: day.jobs.map((j) => j.id), minutes: day.minutes, meters: day.meters };
  await assert.rejects(m.plan.lockPlan(people.sales, { date, operatorsPresent: "2" }, load), /tidak punya akses/);
  await m.plan.lockPlan(people.leader, { date, operatorsPresent: "2" }, load);
  await assert.rejects(m.plan.lockPlan(people.leader, { date, operatorsPresent: "2" }, load), /sudah dikunci/);
});

test("akun: kata sandi sementara, kunci setelah 5 gagal, HC tidak bisa menyentuh Direktur", async () => {
  const password = await m.staff.createStaff(people.hc, { username: "baru", name: "Baru", role: "GUDANG", branch: "" });
  const token = await m.staff.login("baru", password);
  assert.equal((await m.staff.findSession(token))?.mustChangePassword, true);
  await assert.rejects(m.staff.createStaff(people.hc, { username: "bos", name: "Bos", role: "DIREKTUR", branch: "" }), /Direktur/);
  await assert.rejects(m.staff.resetPassword(people.hc, people.direktur.id), /Direktur/);
  await assert.rejects(m.staff.createStaff(people.leader, { username: "z", name: "Z", role: "SALES", branch: "" }), /tidak punya akses/);
  for (let i = 0; i < 5; i++) await assert.rejects(m.staff.login("baru", "salah"), /salah/);
  await assert.rejects(m.staff.login("baru", password), /dikunci/);
  const target = await m.prisma.staff.findUniqueOrThrow({ where: { username: "baru" } });
  await m.staff.updateStaff(people.hc, target.id, { name: "Baru", role: "GUDANG", branch: "" });
  assert.equal(await m.staff.findSession(token), null, "akun nonaktif langsung keluar");
});
