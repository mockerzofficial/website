"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Grid, SelectField, TextField } from "@/components/erp/ui";
import { DESIGN_LABELS } from "@/lib/erp/options";

const MAX_MB = 50;

async function send(jobId: string, label: string, file: File): Promise<string | undefined> {
  if (file.size > MAX_MB * 1024 * 1024) return `File lebih dari ${MAX_MB} MB.`;
  try {
    const response = await fetch(`/erp/berkas/${jobId}?${new URLSearchParams({ label, nama: file.name })}`, { method: "POST", body: file });
    if (response.ok) return undefined;
    const body: { error?: string } = await response.json().catch(() => ({}));
    return body.error ?? "File gagal diunggah.";
  } catch {
    return "Koneksi terputus. File belum tersimpan, coba lagi.";
  }
}

export function DesignUpload({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <form
      method="post"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        const file = data.get("file");
        if (!(file instanceof File) || file.size === 0) return;
        startTransition(async () => {
          const problem = await send(jobId, String(data.get("label")), file);
          startTransition(() => {
            setError(problem);
            if (!problem) router.refresh();
          });
          if (!problem) form.reset();
        });
      }}
    >
      <Grid>
        <SelectField label="Bagian" name="label" options={DESIGN_LABELS} />
        <TextField
          label="File desain"
          name="file"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.tif,.tiff,.pdf"
          hint={`PNG, JPG, WebP, TIFF, atau PDF, maksimal ${MAX_MB} MB`}
          className="[&_input]:py-2.5"
          required
        />
      </Grid>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          {pending ? "Mengunggah…" : "Unggah"}
        </Button>
        <p role="status" className="text-sm font-medium text-danger">
          {error}
        </p>
      </div>
    </form>
  );
}
