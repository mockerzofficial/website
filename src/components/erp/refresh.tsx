"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Antrian diperbarui tiap menit selama halaman terlihat; isian form tidak ikut berubah. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper print:hidden">
      Cetak
    </button>
  );
}
