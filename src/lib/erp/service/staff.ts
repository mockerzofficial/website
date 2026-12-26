import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { type Actor, fail, requirePermission } from "../errors";
import { parse, text } from "../input";
import { BRANCH_NAMES } from "../options";
import { hashPassword, MIN_PASSWORD, temporaryPassword, verifyPassword } from "../password";
import { isRole, type Role } from "../roles";
import { audit } from "./audit";

const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
export const SESSION_MS = 12 * 3_600_000; // satu hari kerja

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function login(username: string, password: string): Promise<string> {
  const generic = "Nama pengguna atau kata sandi salah.";
  const staff = await prisma.staff.findUnique({ where: { username: username.trim().toLowerCase() } });
  if (!staff || !staff.active) {
    await hashPassword(password); // waktu respons sama untuk akun yang tidak ada
    fail(generic);
  }
  if (staff.lockedUntil && staff.lockedUntil > new Date()) {
    fail("Akun dikunci sementara karena terlalu banyak percobaan. Coba lagi 15 menit lagi.");
  }
  if (!(await verifyPassword(password, staff.passwordHash))) {
    const { failedLogins } = await prisma.staff.update({
      where: { id: staff.id },
      data: { failedLogins: { increment: 1 } },
    });
    if (failedLogins >= MAX_FAILURES) {
      await prisma.staff.update({
        where: { id: staff.id },
        data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
      });
      await audit(staff.id, "Akun terkunci", staff.username);
    }
    fail(generic);
  }
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.staff.update({ where: { id: staff.id }, data: { failedLogins: 0, lockedUntil: null } }),
    prisma.staffSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.staffSession.create({
      data: { tokenHash: hashToken(token), staffId: staff.id, expiresAt: new Date(Date.now() + SESSION_MS) },
    }),
  ]);
  return token;
}

export async function findSession(token: string) {
  const session = await prisma.staffSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { staff: true },
  });
  if (!session || session.expiresAt < new Date() || !session.staff.active || !isRole(session.staff.role)) return null;
  const { id, name, username, role, branch, mustChangePassword } = session.staff;
  return { id, name, username, role: role as Role, branch, mustChangePassword };
}

export const logout = (token: string) => prisma.staffSession.deleteMany({ where: { tokenHash: hashToken(token) } });

const newPassword = z
  .string({ error: "Kata sandi baru wajib diisi." })
  .min(MIN_PASSWORD, `Kata sandi minimal ${MIN_PASSWORD} karakter.`)
  .max(200, "Kata sandi terlalu panjang.");

export async function changePassword(actor: Actor, input: unknown, currentToken: string) {
  const data = parse(z.object({ lama: text("Kata sandi lama"), baru: newPassword, ulang: z.string() }), input);
  if (data.baru !== data.ulang) fail("Ulangan kata sandi tidak sama.");
  if (data.baru === data.lama) fail("Kata sandi baru harus berbeda.");
  const staff = await prisma.staff.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await verifyPassword(data.lama, staff.passwordHash))) fail("Kata sandi lama salah.");
  const passwordHash = await hashPassword(data.baru);
  await prisma.$transaction([
    prisma.staff.update({ where: { id: actor.id }, data: { passwordHash, mustChangePassword: false } }),
    prisma.staffSession.deleteMany({ where: { staffId: actor.id, NOT: { tokenHash: hashToken(currentToken) } } }),
  ]);
  await audit(actor.id, "Ganti kata sandi");
}

const profile = z.object({
  name: text("Nama", 80),
  role: z.string().refine(isRole, "Peran wajib dipilih."),
  branch: z.string().refine((v) => v === "" || (BRANCH_NAMES as string[]).includes(v), "Cabang tidak dikenal."),
});

const guardDirector = (actor: Actor, ...roles: string[]) => {
  if (roles.includes("DIREKTUR") && actor.role !== "DIREKTUR") fail("Akun Direktur hanya boleh diatur oleh Direktur.");
};

/** Mengembalikan kata sandi sementara, ditampilkan sekali. */
export async function createStaff(actor: Actor, input: unknown): Promise<string> {
  requirePermission(actor, "pengguna.atur");
  const data = parse(
    profile.extend({
      username: z
        .string({ error: "Nama pengguna wajib diisi." })
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9._-]{3,30}$/, "Nama pengguna 3-30 karakter: huruf kecil, angka, titik, strip."),
    }),
    input,
  );
  guardDirector(actor, data.role);
  if (await prisma.staff.findUnique({ where: { username: data.username } })) fail("Nama pengguna sudah dipakai.");
  const password = temporaryPassword();
  await prisma.staff.create({
    data: { ...data, branch: data.branch || null, passwordHash: await hashPassword(password) },
  });
  await audit(actor.id, "Buat akun", data.username, data.role);
  return password;
}

async function manageable(actor: Actor, id: string) {
  requirePermission(actor, "pengguna.atur");
  const staff = await prisma.staff.findUnique({ where: { id } });
  if (!staff) fail("Akun tidak ditemukan.");
  if (staff.id === actor.id) fail("Anda tidak boleh mengubah akun sendiri di sini.");
  guardDirector(actor, staff.role);
  return staff;
}

export async function updateStaff(actor: Actor, id: string, input: unknown) {
  const staff = await manageable(actor, id);
  const data = parse(profile.extend({ active: z.string().optional().transform((v) => v === "on") }), input);
  guardDirector(actor, data.role);
  if (!data.active || data.role !== staff.role) {
    const held = await prisma.jobStep.findFirst({
      where: { ownerId: id, status: "DIKERJAKAN", jobOrder: { status: "AKTIF" } },
      include: { jobOrder: true },
    });
    if (held) fail(`${staff.name} masih memegang ${held.jobOrder.number}. Leader harus menunjuk pengganti dulu.`);
  }
  await prisma.$transaction([
    prisma.staff.update({ where: { id }, data: { ...data, branch: data.branch || null } }),
    prisma.staffSession.deleteMany({ where: { staffId: id } }),
  ]);
  await audit(actor.id, "Ubah akun", staff.username, `${data.role}, ${data.active ? "aktif" : "nonaktif"}`);
}

export async function resetPassword(actor: Actor, id: string): Promise<string> {
  const staff = await manageable(actor, id);
  const password = temporaryPassword();
  await prisma.$transaction([
    prisma.staff.update({
      where: { id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLogins: 0, lockedUntil: null },
    }),
    prisma.staffSession.deleteMany({ where: { staffId: id } }),
  ]);
  await audit(actor.id, "Reset kata sandi", staff.username);
  return password;
}
