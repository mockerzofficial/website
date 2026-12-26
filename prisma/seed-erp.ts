import sharp from "sharp";
import { prisma } from "../src/lib/prisma";
import { hashPassword, MIN_PASSWORD } from "../src/lib/erp/password";
import { type Actor } from "../src/lib/erp/errors";
import { isRole, type Role, ROLE_KEYS, ROLES } from "../src/lib/erp/roles";
import { addDesign } from "../src/lib/erp/service/design";
import * as express from "../src/lib/erp/service/express";
import * as job from "../src/lib/erp/service/job";
import * as production from "../src/lib/erp/service/production";
import * as stock from "../src/lib/erp/service/stock";
import { addDays, today } from "../src/lib/erp/time";

// pnpm db:seed:erp            mesin dan akun Direktur pertama (aman diulang)
// pnpm db:seed:erp -- --demo  ditambah akun tiap peran dan data contoh fiktif

const MACHINES = [
  { name: "Mesin 4 Head", metersPerHour: 15, status: "SIAP" },
  { name: "Mesin 2 Head", metersPerHour: 8, status: "PERBAIKAN" },
];

async function machines() {
  for (const machine of MACHINES) {
    await prisma.machine.upsert({ where: { name: machine.name }, create: machine, update: {} });
  }
}

async function director() {
  if (await prisma.staff.count()) return;
  const { ERP_ADMIN_USERNAME: username, ERP_ADMIN_NAME: name, ERP_ADMIN_PASSWORD: password } = process.env;
  if (!username || !name || !password || password.length < MIN_PASSWORD) {
    throw new Error(`Isi ERP_ADMIN_USERNAME, ERP_ADMIN_NAME, dan ERP_ADMIN_PASSWORD (minimal ${MIN_PASSWORD} karakter) di .env.`);
  }
  await prisma.staff.create({
    data: { username: username.toLowerCase(), name, role: "DIREKTUR", passwordHash: await hashPassword(password) },
  });
  console.log(`Akun Direktur dibuat: ${username.toLowerCase()}. Kata sandi wajib diganti saat masuk pertama.`);
}

async function demo() {
  if (process.env.NODE_ENV === "production") throw new Error("Data contoh tidak boleh dipasang di produksi.");
  if (await prisma.jobOrder.count()) throw new Error("Sudah ada JO. Data contoh hanya untuk database kosong.");
  const password = process.env.ERP_DEMO_PASSWORD;
  if (!password || password.length < MIN_PASSWORD) throw new Error(`Isi ERP_DEMO_PASSWORD (minimal ${MIN_PASSWORD} karakter) di .env.`);

  const passwordHash = await hashPassword(password);
  const actors: Record<string, Actor> = {};
  const add = async (username: string, name: string, role: Role, branch: string | null = null) => {
    const data = { username, name, role, branch, passwordHash, mustChangePassword: false };
    const { id } = await prisma.staff.upsert({ where: { username }, create: data, update: data });
    actors[username] = { id, name, role, branch };
  };
  for (const role of ROLE_KEYS) await add(`demo.${role.toLowerCase().replaceAll("_", "-")}`, `Contoh ${ROLES[role]}`, role, role === "SALES" ? "Antang" : null);
  await add("demo.operator-press-2", "Contoh Operator Press 2", "OPERATOR_PRESS");
  const as = (role: string) => {
    const actor = actors[`demo.${role}`];
    if (!actor || !isRole(actor.role)) throw new Error(role);
    return actor;
  };

  for (const color of ["Hitam", "Putih"]) {
    for (const size of ["S", "M", "L", "XL", "2XL"]) {
      const code = `CONTOH-30S-${color.slice(0, 2).toUpperCase()}-${size}`;
      await stock.createItem(as("purchasing"), { code, category: "Kaos polos", name: `Kaos 30s ${color} ${size}`, color, sleeve: "Pendek", sizeCategory: "Dewasa", size, unit: "pcs", reorderPoint: "12" });
      const item = await prisma.stockItem.findUniqueOrThrow({ where: { code } });
      await stock.receiveStock(as("gudang"), { itemId: item.id, quantity: size === "2XL" ? "10" : "60", document: "STOK-AWAL-CONTOH", occurredOn: today() });
    }
  }

  const order = (n: number, extra: Record<string, string> = {}) => ({
    documentType: "SO",
    number: `SO/CONTOH/${1000 + n}`,
    branch: "Antang",
    orderDate: today(),
    deadline: `${addDays(today(), 3)}T17:00`,
    customerName: `Pelanggan Contoh ${n}`,
    phone: "0800000000",
    orderType: "Sablon kaos",
    method: "DTF",
    priority: "Normal",
    shirtSource: "Stok toko",
    product: "Kaos combed 30s",
    mockupApproved: "on",
    approvalEvidence: "Chat contoh",
    printPosition: "Dada 20x20 cm",
    printSides: "1",
    dtfMeters: "3",
    dtfPricePerMeter: "30000",
    paymentMethod: "Transfer",
    delivery: "Diambil",
    "item.0.color": "Hitam",
    "item.0.sleeve": "Pendek",
    "item.0.sizeCategory": "Dewasa",
    "item.0.basePrice": "60000",
    "item.0.m": "6",
    "item.0.l": "6",
    ...extra,
  });
  const sales = as("sales");
  const pay = async (id: string) => {
    const row = await prisma.jobOrder.findUniqueOrThrow({ where: { id }, include: job.jobInclude });
    await job.recordPayment(sales, id, { amount: String((await job.moneyOf(row)).total), method: "Transfer", reference: "CONTOH" });
  };
  const accept = (role: string, id: string, key: Parameters<typeof job.acceptStep>[2]) => job.acceptStep(as(role), id, key, { checked: "on", plannedDate: today() });

  await job.createJob(sales, order(1, { phone: "", approvalEvidence: "" }));
  const waiting = await job.createJob(sales, order(2, { priority: "Urgent", deadline: `${addDays(today(), 1)}T12:00` }));
  await pay(waiting);
  await job.submitJob(sales, waiting);

  const pressing = await job.createJob(sales, order(3));
  await pay(pressing);
  await job.submitJob(sales, pressing);
  await accept("leader", pressing, "TERIMA");
  await accept("designer", pressing, "DESAIN");
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><text x="600" y="480" font-family="sans-serif" font-size="170" font-weight="700" fill="#fff" text-anchor="middle">CONTOH</text></svg>`;
  await addDesign(as("designer"), pressing, { label: "Depan", fileName: "contoh-3.png" }, await sharp(Buffer.from(art)).png().toBuffer());
  await production.finishDesign(as("designer"), pressing, { approvedAt: `${today()}T00:00`, revisions: "1", fileName: "contoh-3.tiff" });
  await accept("gudang", pressing, "GUDANG");
  for (const size of ["M", "L"]) {
    const item = await prisma.stockItem.findUniqueOrThrow({ where: { code: `CONTOH-30S-HI-${size}` } });
    await production.issueShirts(as("gudang"), pressing, { lineKey: `hitam|Pendek|Dewasa|${size}`, itemId: item.id, quantity: "6" });
  }
  await production.finishWarehouse(as("gudang"), pressing);
  await accept("operator-dtf", pressing, "DTF");

  const designing = await job.createJob(sales, order(4, { deadline: `${addDays(today(), -1)}T17:00`, orderDate: addDays(today(), -4) }));
  await pay(designing);
  await job.submitJob(sales, designing);
  await accept("leader", designing, "TERIMA");

  await express.createExpress(sales, {
    noteNumber: "CONTOH-NOTA-1", branch: "Antang", customerName: "Pelanggan Contoh 5", phone: "0800000000", lengthCm: "250",
    paymentMethod: "Tunai", delivery: "Diambil", priority: "Express (hari ini)", deadline: `${today()}T21:00`, designApproved: "on",
  });
  const note = await prisma.dtfOrder.findUniqueOrThrow({ where: { noteNumber: "CONTOH-NOTA-1" } });
  await express.payExpress(sales, note.id, { amount: String(note.total), method: "Tunai" });
  await express.markExpressReady(sales, note.id, {});
  console.log(`Data contoh siap. Akun: ${Object.keys(actors).join(", ")}`);
}

// Mode contoh tidak butuh akun Direktur sungguhan.
machines()
  .then(process.argv.includes("--demo") ? demo : director)
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
