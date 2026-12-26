import { type Method } from "./options";
import { type Role } from "./roles";

// Alur JO menurut SOP-ADM-01. Setiap tahap punya satu pemilik; tahap berikutnya
// baru bisa diterima (paraf) setelah semua tahap sebelumnya selesai.

export const STEPS = {
  ORDER: "Data order",
  TERIMA: "Diterima Leader",
  DESAIN: "Desain",
  GUDANG: "Gudang",
  DTF: "Cetak DTF",
  PRESS: "Press & sablon",
  VENDOR: "Di vendor",
  QC: "QC & packing",
  SERAH: "Serah terima",
  TUTUP: "Dicocokkan Accounting",
} as const;
export type StepKey = keyof typeof STEPS;
export const STEP_KEYS = Object.keys(STEPS) as StepKey[];

export type StepStatus = "TERKUNCI" | "MENUNGGU" | "DIKERJAKAN" | "SELESAI";
export type StepState = { key: StepKey; status: StepStatus };

type Route = Partial<Record<StepKey, StepKey[]>>;

const ROUTES: Record<Method, Route> = {
  DTF: {
    ORDER: [],
    TERIMA: ["ORDER"],
    DESAIN: ["TERIMA"],
    GUDANG: ["TERIMA"],
    DTF: ["DESAIN"],
    PRESS: ["GUDANG", "DTF"],
    QC: ["PRESS"],
    SERAH: ["QC"],
    TUTUP: ["SERAH"],
  },
  SABLON: {
    ORDER: [],
    TERIMA: ["ORDER"],
    DESAIN: ["TERIMA"],
    GUDANG: ["TERIMA"],
    PRESS: ["GUDANG", "DESAIN"],
    QC: ["PRESS"],
    SERAH: ["QC"],
    TUTUP: ["SERAH"],
  },
  POLOS: {
    ORDER: [],
    TERIMA: ["ORDER"],
    GUDANG: ["TERIMA"],
    QC: ["GUDANG"],
    SERAH: ["QC"],
    TUTUP: ["SERAH"],
  },
  VENDOR: {
    ORDER: [],
    TERIMA: ["ORDER"],
    DESAIN: ["TERIMA"],
    GUDANG: ["TERIMA"],
    VENDOR: ["DESAIN", "GUDANG"],
    QC: ["VENDOR"],
    SERAH: ["QC"],
    TUTUP: ["SERAH"],
  },
};

export const routeSteps = (method: Method) =>
  STEP_KEYS.filter((key) => ROUTES[method][key] !== undefined);
export const needsOf = (method: Method, key: StepKey): StepKey[] => ROUTES[method][key] ?? [];

export function stepRoles(key: StepKey, delivery: string): Role[] {
  switch (key) {
    case "ORDER":
      return ["SALES"];
    case "TERIMA":
    case "VENDOR":
      return ["LEADER", "ASISTEN_LEADER"];
    case "DESAIN":
      return ["DESIGNER"];
    case "GUDANG":
      return ["GUDANG", "ASISTEN_LEADER"]; // Asisten Leader setelah Gudang tutup
    case "DTF":
      return ["OPERATOR_DTF"];
    case "PRESS":
    case "QC":
      return ["OPERATOR_PRESS"];
    case "SERAH":
      return delivery === "Dikirim" ? ["KURIR"] : ["SALES"];
    case "TUTUP":
      return ["ACCOUNTING"];
  }
}

export const initialSteps = (method: Method): StepState[] =>
  routeSteps(method).map((key) => ({ key, status: key === "ORDER" ? "DIKERJAKAN" : "TERKUNCI" }));

function unlock(method: Method, steps: StepState[]): StepState[] {
  const done = new Set(steps.filter((s) => s.status === "SELESAI").map((s) => s.key));
  return steps.map((s) =>
    s.status === "TERKUNCI" && needsOf(method, s.key).every((n) => done.has(n))
      ? { ...s, status: "MENUNGGU" }
      : s,
  );
}

export function finishStep(method: Method, steps: StepState[], key: StepKey): StepState[] {
  return unlock(
    method,
    steps.map((s) => (s.key === key ? { ...s, status: "SELESAI" } : s)),
  );
}

export function dependents(method: Method, key: StepKey): Set<StepKey> {
  const found = new Set<StepKey>();
  const visit = (k: StepKey) => {
    for (const candidate of routeSteps(method)) {
      if (needsOf(method, candidate).includes(k) && !found.has(candidate)) {
        found.add(candidate);
        visit(candidate);
      }
    }
  };
  visit(key);
  return found;
}

/** Membuka kembali tahap ke pemiliknya; semua tahap sesudahnya terkunci lagi. */
export function reopenSteps(method: Method, steps: StepState[], keys: StepKey[]): StepState[] {
  const locked = new Set(keys.flatMap((k) => [...dependents(method, k)]));
  const reopened = new Set(keys.filter((k) => !locked.has(k)));
  return steps.map((s) => {
    if (locked.has(s.key)) return { ...s, status: "TERKUNCI" };
    if (reopened.has(s.key)) return { ...s, status: "DIKERJAKAN" };
    return s;
  });
}

/** Tahap yang diulang setelah Leader memutus reject. Kosong = dibersihkan di QC. */
export function reworkSteps(method: Method, action: "REWORK" | "GANTI_BARU", reprintFilm: boolean): StepKey[] {
  if (method === "VENDOR") return action === "GANTI_BARU" ? ["GUDANG"] : ["VENDOR"];
  if (action === "REWORK") {
    if (method === "POLOS") return [];
    return method === "DTF" && reprintFilm ? ["DTF"] : ["PRESS"];
  }
  return method === "DTF" && reprintFilm ? ["GUDANG", "DTF"] : ["GUDANG"];
}
