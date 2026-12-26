import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { oneOf, parse, text } from "../input";
import { DESIGN_LABELS } from "../options";
import { type Job, jobScope, loadJob, logEvent, requireOwner } from "./job";

export const MAX_DESIGN_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 10;
const PREVIEW_PX = 1600;
const MAX_PIXELS = 400_000_000; // film 58 x 250 cm pada 300 dpi masih muat
const IMAGE_MIME: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", tiff: "image/tiff" };

const folder = () => resolve(/* turbopackIgnore: true */ process.env.ERP_UPLOAD_DIR || "storage/erp");
const originalPath = (id: string) => join(/* turbopackIgnore: true */ folder(), id);
const previewPath = (id: string) => join(/* turbopackIgnore: true */ folder(), `${id}.webp`);

/** Tahap yang memberi hak mengubah desain: data order (Sales) atau Desain (Designer). */
export function designStep(job: Job, actor: Actor): "ORDER" | "DESAIN" | null {
  if (job.status !== "AKTIF" || job.method === "POLOS") return null;
  const held = job.steps.find((s) => ["ORDER", "DESAIN"].includes(s.key) && s.status === "DIKERJAKAN" && s.ownerId === actor.id);
  return (held?.key as "ORDER" | "DESAIN" | undefined) ?? null;
}

function requireDesignStep(job: Job, actor: Actor) {
  const step = designStep(job, actor);
  if (!step) fail("Desain hanya bisa diubah Sales selama data order dipegangnya, atau Designer selama tahap Desain.");
  requireOwner(job, step, actor);
  return step;
}

/** Dipanggil sebelum isi file dibaca, supaya yang tidak berhak tidak membebani server. */
export async function checkUpload(actor: Actor, jobId: string) {
  const job = await loadJob(prisma, actor, jobId);
  requireDesignStep(job, actor);
  if (job.files.length >= MAX_FILES) fail(`Maksimal ${MAX_FILES} file per JO. Tarik file yang tidak dipakai dulu.`);
}

/** Jenis file ditentukan dari isinya, bukan dari nama atau keterangan browser. */
async function inspect(data: Buffer) {
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return { mime: "application/pdf", width: null, height: null, preview: null };
  const unreadable = "File tidak bisa dibaca. Gunakan PNG, JPG, WebP, TIFF, atau PDF.";
  try {
    const image = sharp(data, { limitInputPixels: MAX_PIXELS });
    const { format, width, height } = await image.metadata();
    const mime = IMAGE_MIME[format ?? ""];
    if (!mime) return fail(unreadable);
    const preview = await image
      .rotate()
      .resize({ width: PREVIEW_PX, height: PREVIEW_PX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { mime, width, height, preview };
  } catch {
    return fail(unreadable);
  }
}

export async function addDesign(actor: Actor, jobId: string, input: unknown, data: Buffer) {
  const { label, fileName } = parse(z.object({ label: oneOf("Bagian", DESIGN_LABELS), fileName: text("Nama file", 200) }), input);
  if (data.length === 0) fail("File kosong.");
  if (data.length > MAX_DESIGN_BYTES) fail("File lebih dari 50 MB.");
  await checkUpload(actor, jobId);
  const { preview, ...info } = await inspect(data);
  const id = randomUUID();
  await mkdir(folder(), { recursive: true });
  try {
    await writeFile(originalPath(id), data, { flag: "wx" });
    if (preview) await writeFile(previewPath(id), preview, { flag: "wx" });
    await prisma.$transaction(async (tx) => {
      const job = await loadJob(tx, actor, jobId);
      const step = requireDesignStep(job, actor);
      await tx.designFile.create({
        data: { id, jobOrderId: jobId, label, fileName, ...info, size: data.length, hasPreview: preview !== null, uploadedById: actor.id },
      });
      await logEvent(tx, job, actor, "DESAIN DIUNGGAH", step, `${label}: ${fileName}`);
    });
  } catch (error) {
    await Promise.all([rm(originalPath(id), { force: true }), rm(previewPath(id), { force: true })]);
    throw error;
  }
}

export async function removeDesign(actor: Actor, fileId: string) {
  await prisma.$transaction(async (tx) => {
    const file = await tx.designFile.findUnique({ where: { id: fileId } });
    if (!file || file.removedAt) fail("File tidak ditemukan.");
    const job = await loadJob(tx, actor, file.jobOrderId);
    const step = requireDesignStep(job, actor);
    await tx.designFile.update({ where: { id: fileId }, data: { removedAt: new Date() } });
    await logEvent(tx, job, actor, "DESAIN DITARIK", step, `${file.label}: ${file.fileName}`);
  });
}

export async function readDesign(actor: Actor, fileId: string, original: boolean) {
  requirePermission(actor, "jo.lihat");
  const file = await prisma.designFile.findFirst({ where: { id: fileId, removedAt: null, jobOrder: jobScope(actor) } });
  if (!file) return null;
  const preview = file.hasPreview && !original;
  return {
    data: await readFile(preview ? previewPath(file.id) : originalPath(file.id)),
    mime: preview ? "image/webp" : file.mime,
    fileName: file.fileName,
  };
}
