import { z } from "zod";
import { fail } from "./errors";
import { isDay } from "./time";

export const text = (label: string, max = 200) =>
  z.string({ error: `${label} wajib diisi.` }).trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`);
/** Nomor dokumen Accurate, disimpan utuh; hanya spasi dan huruf besar yang diseragamkan. */
export const documentNumber = (label: string) =>
  text(label, 60).transform((v) => v.replace(/\s+/g, " ").toUpperCase());
export const optionalText = (max = 500) =>
  z.string().trim().max(max, "Isian terlalu panjang.").optional().transform((v) => v || null);
export const oneOf = (label: string, values: readonly string[]) =>
  z.string({ error: `${label} wajib dipilih.` }).refine((v) => values.includes(v), `${label} wajib dipilih.`);
export const checkbox = z.string().optional().transform((v) => v === "on");

const emptyIsZero = (v: unknown) => (v === "" || v === undefined || v === null ? 0 : v);
export const whole = (label: string, min = 0, max = 1_000_000_000) =>
  z.preprocess(
    emptyIsZero,
    z.coerce.number(`${label} harus angka.`).int(`${label} harus bilangan bulat.`).min(min, `${label} minimal ${min}.`).max(max, `${label} terlalu besar.`),
  );
export const decimal = (label: string, min = 0, max = 1_000_000) =>
  z.preprocess(
    emptyIsZero,
    z.coerce.number(`${label} harus angka.`).min(min, `${label} minimal ${min}.`).max(max, `${label} terlalu besar.`),
  );
export const day = (label: string) => z.string({ error: `${label} wajib diisi.` }).refine(isDay, `${label} wajib diisi.`);
export const localDateTime = (label: string) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, `${label} wajib diisi.`)
    .refine((v) => isDay(v.slice(0, 10)), `${label} tidak valid.`)
    .transform((v) => new Date(`${v}:00+08:00`));

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) fail(result.error.issues[0].message);
  return result.data as z.output<T>;
}
