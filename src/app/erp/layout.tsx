import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "ERP Produksi", template: "%s · ERP Produksi Mockerz" },
  description: "Sistem produksi internal Mockerz",
  robots: { index: false, follow: false },
};

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <div lang="id" className="flex min-h-dvh flex-1 flex-col">
      {children}
    </div>
  );
}
