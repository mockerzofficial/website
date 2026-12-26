"use client";

import { type ReactNode, useState, useTransition } from "react";
import { type ActionState } from "@/app/erp/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/** Isian tidak hilang saat server menolak; form dikosongkan hanya bila berhasil. */
export function ActionForm({
  action,
  submit,
  variant = "primary",
  confirm,
  clear = false,
  className,
  children,
}: {
  action: (form: FormData) => Promise<ActionState | void>;
  submit: string;
  variant?: "primary" | "accent" | "outline";
  confirm?: string;
  clear?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();

  return (
    <form
      method="post" // cegah isian masuk ke URL bila dikirim sebelum JavaScript siap
      className={cn("flex flex-col gap-3", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        startTransition(async () => {
          let result: ActionState;
          try {
            result = (await action(data)) ?? {};
          } catch (error) {
            // Pengalihan halaman dari server juga lewat sini dan harus diteruskan ke Next.
            if (error && typeof error === "object" && "digest" in error) throw error;
            result = { error: "Tidak tersambung ke server. Data belum tersimpan, coba lagi." };
          }
          startTransition(() => setState(result));
          if (clear && result.ok) form.reset();
        });
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" variant={variant} disabled={pending}>
          {pending ? "Menyimpan…" : submit}
        </Button>
        <p role="status" className={cn("text-sm", state.error ? "font-medium text-danger" : "text-success")}>
          {state.error ?? state.ok}
          {state.secret && <code className="ml-2 rounded bg-ink px-2 py-1 text-paper select-all">{state.secret}</code>}
        </p>
      </div>
    </form>
  );
}
