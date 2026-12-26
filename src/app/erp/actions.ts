"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, currentUser, sessionToken, setSessionCookie } from "@/lib/erp/auth";
import { type Actor, ErpError, fail } from "@/lib/erp/errors";
import * as control from "@/lib/erp/service/control";
import * as design from "@/lib/erp/service/design";
import * as express from "@/lib/erp/service/express";
import * as job from "@/lib/erp/service/job";
import * as plan from "@/lib/erp/service/plan";
import { planForDay } from "@/lib/erp/service/queries";
import * as production from "@/lib/erp/service/production";
import * as staff from "@/lib/erp/service/staff";
import * as stock from "@/lib/erp/service/stock";
import { type StepKey } from "@/lib/erp/workflow";

export type ActionState = { ok?: string; error?: string; secret?: string };

const fields = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

function report(error: unknown): ActionState {
  if (error instanceof ErpError) return { error: error.message };
  console.error(error);
  return { error: "Terjadi kesalahan di sistem dan data belum tersimpan. Muat ulang halaman lalu coba lagi." };
}

/** Argumen server action berasal dari browser, jadi tipe id diperiksa di sini. */
async function run(
  ids: unknown[],
  message: string,
  work: (actor: Actor) => Promise<unknown>,
): Promise<ActionState> {
  try {
    const user = await currentUser();
    if (!user) fail("Sesi Anda sudah berakhir. Silakan masuk lagi.");
    if (user.mustChangePassword) fail("Ganti kata sandi sementara dulu.");
    if (!ids.every((id) => typeof id === "string")) fail("Permintaan tidak valid.");
    const result = await work({ id: user.id, name: user.name, role: user.role, branch: user.branch });
    revalidatePath("/erp", "layout");
    return { ok: typeof result === "string" ? result : message };
  } catch (error) {
    return report(error);
  }
}

// ── Sesi ───────────────────────────────────────────────────────────────────

export async function loginAction(form: FormData): Promise<ActionState> {
  try {
    const { username = "", password = "" } = fields(form);
    if (password.length > 200) fail("Nama pengguna atau kata sandi salah.");
    await setSessionCookie(await staff.login(username, password));
  } catch (error) {
    return report(error);
  }
  redirect("/erp");
}

export async function logoutAction() {
  const token = await sessionToken();
  if (token) await staff.logout(token);
  await clearSessionCookie();
  redirect("/erp/login");
}

export async function changePasswordAction(form: FormData): Promise<ActionState> {
  try {
    const user = await currentUser();
    const token = await sessionToken();
    if (!user || !token) fail("Sesi Anda sudah berakhir. Silakan masuk lagi.");
    await staff.changePassword(user, fields(form), token);
    revalidatePath("/erp", "layout");
    return { ok: "Kata sandi sudah diganti." };
  } catch (error) {
    return report(error);
  }
}

// ── JO ─────────────────────────────────────────────────────────────────────

export async function createJobAction(form: FormData): Promise<ActionState> {
  let id = "";
  const state = await run([], "", async (actor) => {
    id = await job.createJob(actor, fields(form));
  });
  if (state.error) return state;
  redirect(`/erp/jo/${id}`);
}

export async function updateJobAction(id: string, form: FormData): Promise<ActionState> {
  const state = await run([id], "", (actor) => job.updateJob(actor, id, fields(form)));
  if (state.error) return state;
  redirect(`/erp/jo/${id}`);
}

export const submitJobAction = async (id: string) =>
  run([id], "Data order diserahkan ke Leader.", (a) => job.submitJob(a, id));
export const payJobAction = async (id: string, form: FormData) =>
  run([id], "Pembayaran tercatat.", (a) => job.recordPayment(a, id, fields(form)));
export const approveCreditAction = async (id: string) =>
  run([id], "Tempo disetujui.", (a) => job.approveCredit(a, id));
export const acceptStepAction = async (id: string, key: StepKey, form: FormData) =>
  run([id, key], "Paraf tercatat. Tanggung jawab ada di Anda.", (a) => job.acceptStep(a, id, key, fields(form)));
export const rejectStepAction = async (id: string, key: StepKey, form: FormData) =>
  run([id, key], "JO dikembalikan.", (a) => job.rejectStep(a, id, key, fields(form)));
export const offerShiftAction = async (id: string, key: StepKey, form: FormData) =>
  run([id, key], "Menunggu paraf penerima.", (a) => job.offerShift(a, id, key, fields(form)));
export const acceptShiftAction = async (id: string, key: StepKey) =>
  run([id, key], "Serah terima shift tercatat.", (a) => job.acceptShift(a, id, key));
export const substituteAction = async (id: string, key: StepKey, form: FormData) =>
  run([id, key], "Pengganti ditunjuk.", (a) => job.assignSubstitute(a, id, key, fields(form)));
export const reviseJobAction = async (id: string, form: FormData) =>
  run([id], "JO kembali ke Sales untuk direvisi.", (a) => job.reviseJob(a, id, fields(form)));
export const cancelJobAction = async (id: string, form: FormData) =>
  run([id], "JO dibatalkan.", (a) => job.cancelJob(a, id, fields(form)));
export const shortageAction = async (id: string, form: FormData) =>
  run([id], "Kirim kurang disetujui.", (a) => job.approveShortage(a, id, fields(form)));

// ── Produksi ───────────────────────────────────────────────────────────────

export const removeDesignAction = async (fileId: string) =>
  run([fileId], "File ditarik.", (a) => design.removeDesign(a, fileId));
export const finishDesignAction = async (id: string, form: FormData) =>
  run([id], "Desain selesai.", (a) => production.finishDesign(a, id, fields(form)));
export const issueShirtsAction = async (id: string, form: FormData) =>
  run([id], "Barang keluar tercatat.", (a) => production.issueShirts(a, id, fields(form)));
export const returnShirtsAction = async (id: string, form: FormData) =>
  run([id], "Retur tercatat.", (a) => production.returnShirts(a, id, fields(form)));
export const depositShirtsAction = async (id: string, form: FormData) =>
  run([id], "Titipan tercatat.", (a) => production.depositShirts(a, id, fields(form)));
export const finishWarehouseAction = async (id: string) =>
  run([id], "Gudang selesai.", (a) => production.finishWarehouse(a, id));
export const startJobPrintAction = async (id: string, form: FormData) =>
  run([id], "Cetak dimulai.", (a) => production.startJobPrint(a, id, fields(form)));
export const endJobPrintAction = async (id: string, runId: string, form: FormData) =>
  run([id, runId], "Hasil cetak tercatat.", (a) => production.endJobPrint(a, id, runId, fields(form)));
export const finishPrintAction = async (id: string) =>
  run([id], "Cetak DTF selesai.", (a) => production.finishPrint(a, id));
export const startPressAction = async (id: string, form: FormData) =>
  run([id], "Pengerjaan dimulai.", (a) => production.startPress(a, id, fields(form)));
export const endPressAction = async (id: string, runId: string, form: FormData) =>
  run([id, runId], "Hasil tercatat.", (a) => production.endPress(a, id, runId, fields(form)));
export const finishPressAction = async (id: string) =>
  run([id], "Press selesai.", (a) => production.finishPress(a, id));
export const finishVendorAction = async (id: string, form: FormData) =>
  run([id], "Barang vendor diterima.", (a) => production.finishVendor(a, id, fields(form)));
export const voidRecordAction = async (id: string, kind: "DTF" | "PRESS" | "QC", recordId: string) =>
  run([id, kind, recordId], "Catatan dibatalkan.", (a) => production.voidRecord(a, id, kind, recordId));
export const recordQcAction = async (id: string, form: FormData) =>
  run([id], "Hasil QC tercatat.", (a) => production.recordQc(a, id, fields(form)));
export const decideDefectAction = async (id: string, recordId: string, form: FormData) =>
  run([id, recordId], "Keputusan tercatat.", (a) => production.decideDefect(a, id, recordId, fields(form)));
export const finishQcAction = async (id: string) =>
  run([id], "QC selesai.", (a) => production.finishQc(a, id));
export const deliverJobAction = async (id: string, form: FormData) =>
  run([id], "Serah terima tercatat.", (a) => production.deliverJob(a, id, fields(form)));
export const closeJobAction = async (id: string, form: FormData) =>
  run([id], "JO ditutup.", (a) => production.closeJob(a, id, fields(form)));

// ── DTF Express ────────────────────────────────────────────────────────────

export const createExpressAction = async (form: FormData) =>
  run([], "Order DTF tercatat.", (a) => express.createExpress(a, fields(form)));
export const payExpressAction = async (id: string, form: FormData) =>
  run([id], "Pembayaran tercatat.", (a) => express.payExpress(a, id, fields(form)));
export const readyExpressAction = async (id: string, form: FormData) =>
  run([id], "Order masuk antrian cetak.", (a) => express.markExpressReady(a, id, fields(form)));
export const holdExpressAction = async (id: string, form: FormData) =>
  run([id], "Order ditahan.", (a) => express.holdExpress(a, id, fields(form)));
export const approveExpressCreditAction = async (id: string) =>
  run([id], "Tempo disetujui.", (a) => express.approveExpressCredit(a, id));
export const startExpressAction = async (id: string, form: FormData) =>
  run([id], "Cetak dimulai.", (a) => production.startExpressPrint(a, id, fields(form)));
export const endExpressAction = async (runId: string, form: FormData) =>
  run([runId], "Hasil cetak tercatat.", (a) => production.endExpressPrint(a, runId, fields(form)));
export const deliverExpressAction = async (id: string, form: FormData) =>
  run([id], "Serah terima tercatat.", (a) => production.deliverExpress(a, id, fields(form)));

// ── Gudang ─────────────────────────────────────────────────────────────────

export const createItemAction = async (form: FormData) =>
  run([], "Barang terdaftar.", (a) => stock.createItem(a, fields(form)));
export const reorderPointAction = async (id: string, form: FormData) =>
  run([id], "Tersimpan.", (a) => stock.setReorderPoint(a, id, fields(form)));
export const receiveStockAction = async (form: FormData) =>
  run([], "Barang masuk tercatat.", (a) => stock.receiveStock(a, fields(form)));
export const issueStockAction = async (form: FormData) =>
  run([], "Barang keluar tercatat.", (a) => stock.issueStock(a, fields(form)));
export const countStockAction = async (form: FormData) =>
  run([], "", (a) => stock.countStock(a, fields(form)));
export const explainCountAction = async (id: string, form: FormData) =>
  run([id], "Penyebab tersimpan.", (a) => stock.explainCount(a, id, fields(form)));
export const approveCountAction = async (id: string) =>
  run([id], "Penyesuaian disetujui.", (a) => stock.decideCount(a, id, true));
export const refuseCountAction = async (id: string) =>
  run([id], "Penyesuaian ditolak.", (a) => stock.decideCount(a, id, false));

// ── Rencana, mesin, standar ────────────────────────────────────────────────

export const rescheduleAction = async (id: string, form: FormData) =>
  run([id], "Jadwal diubah.", (a) => plan.reschedule(a, id, fields(form)));
export const lockPlanAction = async (date: string, form: FormData) =>
  run([date], "Rencana dikunci.", async (a) => {
    const day = await planForDay(date);
    await plan.lockPlan(a, { ...fields(form), date }, { ids: day.jobs.map((j) => j.id), minutes: day.minutes, meters: day.meters });
  });
export const machineAction = async (id: string, form: FormData) =>
  run([id], "Status mesin tersimpan.", (a) => plan.setMachineStatus(a, id, fields(form)));
export const settingAction = async (key: string, form: FormData) =>
  run([key], "Standar tersimpan.", (a) => plan.updateSetting(a, key, fields(form)));

// ── Titik kontrol ──────────────────────────────────────────────────────────

export const fillControlAction = async (form: FormData) =>
  run([], "Isian tersimpan.", (a) => control.fillControl(a, fields(form)));
export const checkControlAction = async (date: string) =>
  run([date], "Isian sudah diperiksa.", (a) => control.checkControl(a, date));
export const createActionLogAction = async (form: FormData) =>
  run([], "Tindakan tercatat.", (a) => control.createAction(a, fields(form)));
export const finishActionLogAction = async (id: string, form: FormData) =>
  run([id], "Menunggu verifikasi.", (a) => control.finishAction(a, id, fields(form)));
export const verifyActionLogAction = async (id: string, form: FormData) =>
  run([id], "Verifikasi tercatat.", (a) => control.verifyAction(a, id, fields(form)));

// ── Akun ───────────────────────────────────────────────────────────────────

async function withSecret(ids: unknown[], work: (actor: Actor) => Promise<string>): Promise<ActionState> {
  let secret = "";
  const state = await run(ids, "Kata sandi sementara, hanya tampil sekali:", async (actor) => {
    secret = await work(actor);
  });
  return state.error ? state : { ...state, secret };
}
export const createStaffAction = async (form: FormData) => withSecret([], (a) => staff.createStaff(a, fields(form)));
export const resetPasswordAction = async (id: string) => withSecret([id], (a) => staff.resetPassword(a, id));
export const updateStaffAction = async (id: string, form: FormData) =>
  run([id], "Akun tersimpan.", (a) => staff.updateStaff(a, id, fields(form)));
