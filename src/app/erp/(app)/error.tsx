"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <div className="py-16">
      <h1 className="font-display text-xl font-semibold">Halaman gagal dimuat</h1>
      <p className="mt-2 mb-4 text-sm text-ink-soft">Data yang sudah tersimpan tidak berubah.</p>
      <Button size="sm" onClick={() => window.location.reload()}>
        Muat ulang
      </Button>
    </div>
  );
}
