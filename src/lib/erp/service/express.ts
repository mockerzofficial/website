import { type Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { checkbox, decimal, localDateTime, oneOf, optionalText, parse, text, whole } from "../input";
import { BRANCH_NAMES, CASH_METHODS, DELIVERIES, DTF_PRIORITIES, PAYMENT_METHODS } from "../options";
import { getSettings } from "../settings";
import { audit } from "./audit";

export const expressScope = (actor: Actor): Prisma.DtfOrderWhereInput =>
  actor.role === "SALES" && actor.branch ? { branch: actor.branch } : {};

const paid = (order: { payments: { amount: number }[] }) => order.payments.reduce((s, p) => s + p.amount, 0);

/** Peta 1A, K2: wajib bayar dulu, kecuali tempo yang disetujui Finance. */
export function printBlock(order: {
  designApproved: boolean;
  paymentMethod: string;
  creditApprovedBy: string | null;
  payments: { amount: number }[];
}): string | null {
  if (!order.designApproved) return "Desain belum ACC";
  if (order.paymentMethod === "Tempo") return order.creditApprovedBy ? null : "Tempo belum disetujui Finance";
  return paid(order) > 0 ? null : "Belum ada DP atau pelunasan";
}

export async function createExpress(actor: Actor, input: unknown) {
  requirePermission(actor, "dtf.buat");
  const data = parse(
    z.object({
      noteNumber: text("Nomor nota Accurate", 40),
      branch: oneOf("Cabang", BRANCH_NAMES),
      customerName: text("Nama pelanggan", 120),
      phone: optionalText(30),
      lengthCm: decimal("Panjang (cm)", 1, 1_000_000),
      paymentMethod: oneOf("Metode bayar", PAYMENT_METHODS),
      delivery: oneOf("Penyerahan", DELIVERIES),
      address: optionalText(300),
      priority: oneOf("Prioritas", DTF_PRIORITIES),
      deadline: localDateTime("Deadline"),
      designApproved: checkbox,
      notes: optionalText(500),
    }),
    input,
  );
  if (actor.branch && data.branch !== actor.branch) fail(`Anda hanya boleh mencatat order cabang ${actor.branch}.`);
  if (data.delivery === "Dikirim" && !data.address) fail("Alamat wajib diisi untuk pesanan yang dikirim.");
  if (await prisma.dtfOrder.findUnique({ where: { noteNumber: data.noteNumber } })) fail("Nomor nota sudah tercatat.");
  const { hargaDtfPerCm } = await getSettings();
  const order = await prisma.dtfOrder.create({
    data: { ...data, total: Math.round(data.lengthCm * hargaDtfPerCm), createdById: actor.id },
  });
  await audit(actor.id, "Order DTF baru", order.noteNumber);
}

async function scoped(actor: Actor, id: string) {
  const order = await prisma.dtfOrder.findFirst({ where: { id, ...expressScope(actor) }, include: { payments: true } });
  if (!order) fail("Order tidak ditemukan.");
  if (order.status === "DISERAHKAN") fail("Order sudah diserahkan.");
  return order;
}

export async function payExpress(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "bayar.catat");
  const data = parse(
    z.object({ amount: whole("Jumlah bayar", 1), method: oneOf("Cara bayar", CASH_METHODS), reference: optionalText(100) }),
    input,
  );
  if (data.method !== "Tunai" && !data.reference) fail("Nomor referensi wajib diisi untuk transfer atau QRIS.");
  const order = await scoped(actor, id);
  const outstanding = order.total - paid(order);
  if (data.amount > outstanding) fail(`Jumlah melebihi sisa tagihan Rp${outstanding.toLocaleString("id-ID")}.`);
  await prisma.orderPayment.create({ data: { ...data, dtfOrderId: id, staffId: actor.id } });
  await audit(actor.id, "Pembayaran order DTF", order.noteNumber, `${data.method} ${data.amount}`);
}

export async function markExpressReady(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "dtf.buat");
  const { designApproved } = parse(z.object({ designApproved: checkbox }), input);
  const order = await scoped(actor, id);
  const block = printBlock({ ...order, designApproved: order.designApproved || designApproved });
  if (block) fail(`${block}. Order belum boleh dicetak.`);
  const { count } = await prisma.dtfOrder.updateMany({
    where: { id, status: { in: ["ANTRIAN", "HOLD"] } },
    data: { designApproved: true, readyToPrint: true, status: "ANTRIAN" },
  });
  if (count !== 1) fail("Order sudah dicetak.");
  await audit(actor.id, "Order DTF siap cetak", order.noteNumber);
}

/** Operator menolak file yang tidak sesuai (IK-PPIC-01, langkah korektif). */
export async function holdExpress(actor: Actor, id: string, input: unknown) {
  requirePermission(actor, "dtf.cetak");
  const { reason } = parse(z.object({ reason: text("Alasan hold", 300) }), input);
  const order = await scoped(actor, id);
  const { count } = await prisma.dtfOrder.updateMany({
    where: { id, status: "ANTRIAN" },
    data: { status: "HOLD", readyToPrint: false, notes: reason },
  });
  if (count !== 1) fail("Hanya order antrian yang bisa ditahan.");
  await audit(actor.id, "Order DTF ditahan", order.noteNumber, reason);
}

export async function approveExpressCredit(actor: Actor, id: string) {
  requirePermission(actor, "tempo.setujui");
  const order = await scoped(actor, id);
  if (order.paymentMethod !== "Tempo") fail("Metode bayar order ini bukan tempo.");
  await prisma.dtfOrder.update({ where: { id }, data: { creditApprovedBy: actor.id } });
  await audit(actor.id, "Setujui tempo order DTF", order.noteNumber);
}
