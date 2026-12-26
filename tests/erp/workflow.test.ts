import assert from "node:assert/strict";
import { test } from "node:test";
import { can, isRole, PERMISSIONS, type Permission } from "../../src/lib/erp/roles";
import { pointStatus } from "../../src/lib/erp/service/control";
import { DEFAULT_SETTINGS } from "../../src/lib/erp/settings";
import { hourOf, isDay, startOfDay } from "../../src/lib/erp/time";
import { deliveryBlock, orderTotal } from "../../src/lib/erp/totals";
import { finishStep, initialSteps, reopenSteps, routeSteps, type StepState } from "../../src/lib/erp/workflow";

const status = (steps: StepState[], key: string) => steps.find((s) => s.key === key)?.status;

test("setiap rute bisa berjalan sampai tutup, satu tahap demi satu", () => {
  for (const method of ["DTF", "SABLON", "POLOS", "VENDOR"] as const) {
    let steps = initialSteps(method);
    for (const key of routeSteps(method)) {
      assert.notEqual(status(steps, key), "TERKUNCI", `${method} ${key}`);
      steps = finishStep(method, steps, key);
    }
    assert.ok(steps.every((s) => s.status === "SELESAI"));
  }
});

test("press terkunci sampai Gudang dan DTF selesai", () => {
  let steps = initialSteps("DTF");
  for (const key of ["ORDER", "TERIMA", "DESAIN", "DTF"] as const) steps = finishStep("DTF", steps, key);
  assert.equal(status(steps, "PRESS"), "TERKUNCI");
  assert.equal(status(finishStep("DTF", steps, "GUDANG"), "PRESS"), "MENUNGGU");
});

test("tahap yang dibuka lagi mengunci semua tahap sesudahnya", () => {
  let steps = initialSteps("DTF");
  for (const key of ["ORDER", "TERIMA", "DESAIN", "GUDANG", "DTF", "PRESS"] as const) steps = finishStep("DTF", steps, key);
  steps = reopenSteps("DTF", steps, ["GUDANG"]);
  assert.equal(status(steps, "GUDANG"), "DIKERJAKAN");
  assert.equal(status(steps, "DTF"), "SELESAI");
  assert.equal(status(steps, "PRESS"), "TERKUNCI");
  assert.equal(status(steps, "QC"), "TERKUNCI");
});

test("nama bawaan objek bukan peran", () => {
  assert.equal(isRole("constructor"), false);
  assert.equal(isRole("LEADER"), true);
});

test("pemisahan tugas: pencatat stok bukan penyetuju, pengisi kontrol bukan pemeriksa", () => {
  const overlap = (a: Permission, b: Permission) => PERMISSIONS[a].roles.filter((r) => can(r, b));
  assert.deepEqual(overlap("stok.catat", "stok.setujui"), []);
  assert.deepEqual(overlap("kontrol.isi", "kontrol.periksa"), []);
  assert.deepEqual(overlap("jo.buat", "tempo.setujui"), []);
});

test("titik tanpa data berstatus kosong, bukan hijau", () => {
  assert.equal(pointStatus(null, "rendah", 0, 2), "KOSONG");
  assert.equal(pointStatus(0, "rendah", 0, 2), "HIJAU");
  assert.equal(pointStatus(1, "rendah", 0, 0), "MERAH");
  assert.equal(pointStatus(95, "tinggi", 100, 90), "KUNING");
});

test("harga: upsize dewasa dan anak berbeda", () => {
  const item = { color: "Hitam", sleeve: "Pendek", sizeCategory: "Dewasa", basePrice: 50_000, s: 0, m: 2, l: 0, xl: 0, xxl: 1, xxxl: 0, xxxxl: 0, xxxxxl: 0 };
  const jo = { items: [item], dtfMeters: 1.5, dtfPricePerMeter: 30_000, extraCost: 5_000, discount: 10_000 };
  assert.equal(orderTotal(jo, DEFAULT_SETTINGS), 150_000 + 10_000 + 45_000 + 5_000 - 10_000);
  assert.equal(orderTotal({ ...jo, items: [{ ...item, sizeCategory: "Anak" }] }, DEFAULT_SETTINGS), 195_000);
});

test("barang belum lunas ditahan", () => {
  const order = { outstanding: 1, paymentMethod: "Transfer", delivery: "Diambil", creditApprovedBy: null };
  assert.ok(deliveryBlock(order));
  assert.ok(deliveryBlock({ ...order, paymentMethod: "Tempo" }));
  assert.ok(deliveryBlock({ ...order, paymentMethod: "COD" }), "COD hanya untuk yang dikirim");
  assert.equal(deliveryBlock({ ...order, paymentMethod: "Tempo", creditApprovedBy: "x" }), null);
  assert.equal(deliveryBlock({ ...order, outstanding: 0 }), null);
});

test("hari dihitung dalam WITA", () => {
  assert.equal(startOfDay("2026-12-26").toISOString(), "2026-12-25T16:00:00.000Z");
  assert.equal(hourOf(new Date("2026-12-26T11:30:00Z")), 19);
  assert.equal(isDay("2026-02-30"), false);
});
