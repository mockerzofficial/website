import { TextLink } from "@/components/erp/ui";

export default function NotFound() {
  return (
    <div className="py-16">
      <h1 className="font-display text-xl font-semibold">Halaman tidak tersedia</h1>
      <p className="mt-2 text-sm text-ink-soft">Data ini tidak ada atau bukan bagian dari akses peran Anda.</p>
      <p className="mt-4 text-sm">
        <TextLink href="/erp">Kembali ke tugas saya</TextLink>
      </p>
    </div>
  );
}
