import { CUSTOMER_SHIRT, SIZES, type SizeField } from "./options";
import { type Settings } from "./settings";

export type ItemRow = Record<SizeField, number> & {
  color: string;
  sleeve: string;
  sizeCategory: string;
  basePrice: number;
};

export const itemPcs = (item: Record<SizeField, number>) =>
  SIZES.reduce((sum, { field }) => sum + item[field], 0);
export const totalPcs = (items: Record<SizeField, number>[]) =>
  items.reduce((sum, item) => sum + itemPcs(item), 0);

function upsize(field: SizeField, category: string, s: Settings): number {
  const adult: Partial<Record<SizeField, number>> = {
    xxl: s.upsize2XL,
    xxxl: s.upsize3XL,
    xxxxl: s.upsize4XL,
    xxxxxl: s.upsize5XL,
  };
  if (adult[field] === undefined) return 0;
  return category === "Anak" ? s.upsizeAnak : adult[field];
}

type Priced = {
  items: ItemRow[];
  dtfMeters: number;
  dtfPricePerMeter: number;
  extraCost: number;
  discount: number;
};

export function orderTotal(jo: Priced, settings: Settings): number {
  const shirts = jo.items.reduce(
    (sum, item) =>
      sum +
      SIZES.reduce(
        (row, { field }) => row + item[field] * (item.basePrice + upsize(field, item.sizeCategory, settings)),
        0,
      ),
    0,
  );
  return shirts + Math.round(jo.dtfMeters * jo.dtfPricePerMeter) + jo.extraCost - jo.discount;
}

export const paidTotal = (payments: { amount: number }[]) => payments.reduce((sum, p) => sum + p.amount, 0);

/** Baris kebutuhan kaos, satu per warna, lengan, kategori, dan size. */
export function shirtLines(items: ItemRow[]) {
  const lines = new Map<string, { key: string; color: string; sleeve: string; sizeCategory: string; size: string; needed: number }>();
  for (const item of items) {
    for (const { field, label } of SIZES) {
      if (item[field] === 0) continue;
      const key = [item.color.trim().toLowerCase(), item.sleeve, item.sizeCategory, label].join("|");
      const line = lines.get(key);
      if (line) line.needed += item[field];
      else
        lines.set(key, { key, color: item.color, sleeve: item.sleeve, sizeCategory: item.sizeCategory, size: label, needed: item[field] });
    }
  }
  return [...lines.values()];
}

export type StockMove = { type: string; lineKey: string | null; quantity: number };

export function issuedPerLine(moves: StockMove[]) {
  const issued = new Map<string, number>();
  for (const move of moves) {
    if (!move.lineKey) continue;
    const sign = move.type === "KELUAR" ? 1 : move.type === "RETUR" ? -1 : 0;
    issued.set(move.lineKey, (issued.get(move.lineKey) ?? 0) + sign * move.quantity);
  }
  return issued;
}

type Production = {
  shirtSource: string;
  shortagePcs: number;
  items: ItemRow[];
  stock: StockMove[];
  presses: { process: string; pcsOk: number; pcsReject: number }[];
  qcs: { inspected: number; defect: number; action: string }[];
};

/** Angka kemajuan produksi satu JO: yang dibutuhkan, sudah jadi, dan sisanya. */
export function production(jo: Production) {
  const pcs = totalPcs(jo.items) - jo.shortagePcs;
  const defects = (actions: string[]) =>
    jo.qcs.filter((q) => actions.includes(q.action)).reduce((sum, q) => sum + q.defect, 0);
  const pressRejects = jo.presses.reduce((sum, p) => sum + p.pcsReject, 0);
  const pressOk = jo.presses.reduce((sum, p) => sum + p.pcsOk, 0);
  const replacements = pressRejects + defects(["GANTI_BARU"]);

  const issued = issuedPerLine(jo.stock);
  const issuedStock = [...issued.values()].reduce((sum, n) => sum + n, 0);
  const deposited = jo.stock.filter((m) => m.type === "TITIPAN").reduce((sum, m) => sum + m.quantity, 0);
  const lines = shirtLines(jo.items).map((line) => ({ ...line, issued: issued.get(line.key) ?? 0 }));
  const fromCustomer = jo.shirtSource === CUSTOMER_SHIRT;

  const lineDeficit = lines.reduce((sum, l) => sum + Math.max(0, l.needed - l.issued), 0);

  const pressTarget = pcs + defects(["REWORK", "GANTI_BARU"]);
  const good = jo.qcs.reduce((sum, q) => sum + q.inspected - q.defect, 0);

  return {
    pcs,
    lines,
    fromCustomer,
    deposited,
    replacements,
    shirtsMissing: pcs + replacements - issuedStock - deposited,
    linesComplete: fromCustomer ? deposited > 0 : lineDeficit <= jo.shortagePcs,
    pressRemaining: pressTarget - pressOk,
    good,
    qcRemaining: pcs - good,
    onHold: jo.qcs.some((q) => q.action === "TAHAN"),
  };
}

export function missingOrderData(
  jo: {
    phone: string | null;
    mockupApproved: boolean;
    approvalEvidence: string | null;
    printPosition: string | null;
    paymentMethod: string | null;
    creditApprovedBy: string | null;
    delivery: string;
    address: string | null;
    method: string;
    items: ItemRow[];
  },
  paid: number,
  total: number,
  minimumDpPercent: number,
): string[] {
  const missing: string[] = [];
  const printed = jo.method !== "POLOS";
  if (!jo.phone) missing.push("nomor WA");
  if (totalPcs(jo.items) === 0) missing.push("jumlah per size");
  if (jo.items.some((i) => itemPcs(i) > 0 && !i.color.trim())) missing.push("warna");
  if (printed && !jo.mockupApproved) missing.push("persetujuan mockup");
  if (printed && !jo.approvalEvidence) missing.push("bukti persetujuan");
  if (printed && !jo.printPosition) missing.push("posisi dan ukuran cetak");
  if (!jo.paymentMethod) missing.push("metode bayar");
  if (jo.delivery === "Dikirim" && !jo.address) missing.push("alamat kirim");
  if (jo.paymentMethod === "Tempo") {
    if (!jo.creditApprovedBy) missing.push("persetujuan tempo dari Finance");
  } else if (paid <= 0 || paid * 100 < total * minimumDpPercent) {
    missing.push(`DP minimal ${minimumDpPercent}%`);
  }
  return missing;
}

/** Pesanan hanya boleh keluar bila lunas, COD lewat kurir, atau tempo yang disetujui. */
export function deliveryBlock(order: {
  outstanding: number;
  paymentMethod: string | null;
  delivery: string;
  creditApprovedBy: string | null;
}): string | null {
  if (order.outstanding <= 0) return null;
  if (order.paymentMethod === "COD" && order.delivery === "Dikirim") return null;
  if (order.paymentMethod === "Tempo" && order.creditApprovedBy) return null;
  return "Pesanan belum lunas. Barang ditahan sampai lunas, COD, atau tempo disetujui Finance.";
}
