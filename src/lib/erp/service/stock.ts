import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { day, decimal, oneOf, optionalText, parse, text } from "../input";
import { SIZE_CATEGORIES, SIZES, SLEEVES, STOCK_CATEGORIES, UNITS } from "../options";
import { today } from "../time";
import { audit } from "./audit";

const itemSchema = z.object({
  code: text("Kode barang", 40).transform((v) => v.toUpperCase()),
  category: oneOf("Kategori", STOCK_CATEGORIES),
  name: text("Nama barang", 120),
  color: optionalText(60),
  sleeve: optionalText(20),
  sizeCategory: optionalText(20),
  size: optionalText(10),
  unit: oneOf("Satuan", UNITS),
  reorderPoint: decimal("Titik pesan ulang"),
});

export async function createItem(actor: Actor, input: unknown) {
  requirePermission(actor, "stok.master");
  const data = parse(itemSchema, input);
  if (data.category === "Kaos polos") {
    parse(oneOf("Lengan", SLEEVES), data.sleeve ?? "");
    parse(oneOf("Kategori ukuran", SIZE_CATEGORIES), data.sizeCategory ?? "");
    parse(oneOf("Size", SIZES.map((s) => s.label)), data.size ?? "");
    parse(text("Warna"), data.color ?? "");
  }
  if (await prisma.stockItem.findUnique({ where: { code: data.code } })) fail("Kode barang sudah terdaftar.");
  await prisma.stockItem.create({ data });
  await audit(actor.id, "Daftarkan barang", data.code, data.name);
}

export async function setReorderPoint(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "stok.master");
  const data = parse(z.object({ reorderPoint: decimal("Titik pesan ulang") }), input);
  const item = await prisma.stockItem.update({ where: { id }, data });
  await audit(actor.id, "Ubah titik pesan ulang", item.code, String(data.reorderPoint));
}

const moveSchema = z.object({
  itemId: text("Barang"),
  quantity: decimal("Jumlah", 0.01),
  document: text("Nomor dokumen", 60),
  occurredOn: day("Tanggal transaksi"),
  notes: optionalText(300),
});

/** Barang masuk dari vendor atau konveksi: hanya jumlah yang layak jual. */
export async function receiveStock(actor: Actor, input: unknown) {
  requirePermission(actor, "stok.catat");
  const data = parse(moveSchema, input);
  if (data.occurredOn > today()) fail("Tanggal transaksi belum terjadi.");
  await prisma.$transaction(async (tx) => {
    const item = await tx.stockItem.findUnique({ where: { id: data.itemId } });
    if (!item?.active) fail("Barang tidak ditemukan.");
    await tx.stockItem.update({ where: { id: item.id }, data: { quantity: { increment: data.quantity } } });
    await tx.stockTransaction.create({ data: { ...data, type: "MASUK", staffId: actor.id } });
  });
}

/** Pemakaian bahan dan penjualan langsung. Kaos untuk JO keluar dari halaman JO. */
export async function issueStock(actor: Actor, input: unknown) {
  requirePermission(actor, "stok.catat");
  const data = parse(moveSchema, input);
  if (data.occurredOn > today()) fail("Tanggal transaksi belum terjadi.");
  await prisma.$transaction(async (tx) => {
    const item = await tx.stockItem.findUnique({ where: { id: data.itemId } });
    if (!item?.active) fail("Barang tidak ditemukan.");
    if (item.category === "Kaos polos" && (await tx.jobOrder.findUnique({ where: { number: data.document.toUpperCase() } }))) {
      fail("Kaos untuk JO dikeluarkan dari halaman JO, supaya size dan jumlahnya diperiksa.");
    }
    const { count } = await tx.stockItem.updateMany({
      where: { id: item.id, quantity: { gte: data.quantity } },
      data: { quantity: { decrement: data.quantity } },
    });
    if (count !== 1) fail(`Stok ${item.name} tinggal ${item.quantity} ${item.unit}.`);
    await tx.stockTransaction.create({ data: { ...data, type: "KELUAR", staffId: actor.id } });
  });
}

/** Hitungan tanpa menampilkan angka sistem (SOP-PUR-03, langkah 3). */
export async function countStock(actor: Actor, input: unknown): Promise<string> {
  requirePermission(actor, "stok.catat");
  const data = parse(z.object({ itemId: text("Barang"), physicalQty: decimal("Jumlah fisik") }), input);
  return prisma.$transaction(async (tx) => {
    const item = await tx.stockItem.findUnique({ where: { id: data.itemId } });
    if (!item?.active) fail("Barang tidak ditemukan.");
    if (await tx.stockCount.findFirst({ where: { itemId: item.id, status: "MENUNGGU" } })) {
      fail("Hitungan barang ini masih menunggu keputusan Direktur.");
    }
    const match = Math.abs(item.quantity - data.physicalQty) < 0.005;
    await tx.stockCount.create({
      data: { ...data, systemQty: item.quantity, status: match ? "COCOK" : "MENUNGGU", countedById: actor.id },
    });
    return match ? "Hitungan cocok dengan sistem." : "Ada selisih. Telusuri lalu isi penyebabnya di daftar selisih.";
  });
}

export async function explainCount(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "stok.catat");
  const { cause } = parse(z.object({ cause: text("Penyebab selisih", 500) }), input);
  const { count } = await prisma.stockCount.updateMany({ where: { id, status: "MENUNGGU" }, data: { cause } });
  if (count !== 1) fail("Hitungan ini sudah diputus.");
}

export async function decideCount(actor: Actor, id: string, approve: boolean) {
  requirePermission(actor, "stok.setujui");
  await prisma.$transaction(async (tx) => {
    const count = await tx.stockCount.findUnique({ where: { id }, include: { item: true } });
    if (!count || count.status !== "MENUNGGU") fail("Hitungan ini sudah diputus.");
    if (count.countedById === actor.id) fail("Penghitung tidak boleh menyetujui hitungannya sendiri.");
    if (approve && !count.cause) fail("Selisih belum punya penyebab, belum bisa disetujui.");
    await tx.stockCount.update({
      where: { id },
      data: { status: approve ? "DISETUJUI" : "DITOLAK", decidedById: actor.id, decidedAt: new Date() },
    });
    if (approve) {
      // Selisih yang ditambahkan, bukan angka fisik, supaya transaksi setelah hitungan tidak hilang.
      const quantity = count.physicalQty - count.systemQty;
      const item = await tx.stockItem.update({ where: { id: count.itemId }, data: { quantity: { increment: quantity } } });
      if (item.quantity < 0) fail("Stok menjadi minus. Barang harus dihitung ulang.");
      await tx.stockTransaction.create({
        data: { itemId: count.itemId, type: "PENYESUAIAN", quantity, document: `OPNAME-${id.slice(-6).toUpperCase()}`, occurredOn: today(), notes: count.cause, staffId: actor.id },
      });
    }
    await audit(actor.id, approve ? "Setujui penyesuaian stok" : "Tolak penyesuaian stok", count.item.code, `${count.systemQty} ke ${count.physicalQty}`, tx);
  });
}
