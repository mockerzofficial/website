# MOCKERZ — Custom Apparel Platform

A self-serve custom apparel e-commerce platform: browse products, design them online with a
real canvas editor, get a server-calculated price, and add to cart — without needing to talk to
an admin first.

The same repository also hosts the internal production ERP at `/erp`; see §13.

This README documents the architecture, what Phase 1 actually ships, and the roadmap for the
phases that follow. See `AGENTS.md`/`CLAUDE.md` for agent-facing repo conventions.

## 1. Architecture

```
┌─────────────┐     ┌──────────────────────┐     ┌─────────────────┐
│   Browser    │────▶│  Next.js App Router   │────▶│  SQLite (dev)    │
│  (React 19)  │◀────│  Server Components +  │◀────│  via Prisma ORM  │
│              │     │  Route Handlers (API) │     │  → Postgres (prod)│
└─────────────┘     └──────────────────────┘     └─────────────────┘
       │                        │
       │ client state           │ business logic lives here:
       │ (Zustand, localStorage)│ - pricing engine (src/lib/pricing.ts)
       │ - cart (Phase 1)       │ - catalog queries (src/lib/catalog.ts)
       │ - designer canvas      │ - validation (zod)
       ▼                        ▼
  Fabric.js canvas        Prisma Client (typed DB access)
```

**Principle: the frontend never computes a final price.** The designer, product page and cart
all call `POST /api/pricing` and render whatever the server returns. See §8.

## 2. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router, Server Components) | SSR catalog/SEO, route handlers double as the API layer, no separate backend needed for Phase 1–2 |
| Language | TypeScript | end-to-end type safety from DB to UI |
| Styling | Tailwind CSS v4 + a small custom design system (`src/components/ui`) | fast to build, still produces a distinct look (see §12) rather than a generic component-library skin |
| ORM / DB | Prisma 6 + SQLite (dev) | zero external services to run this locally; schema is Postgres-portable — swap the `provider` in `prisma/schema.prisma` and re-migrate for production |
| Design canvas | Fabric.js 7 | object model (text/image/shape, layers, transforms, JSON serialization) matches the designer spec almost 1:1 |
| Client state | Zustand (+ `persist` to localStorage) | cart state for Phase 1's guest flow; swaps for server-persisted cart in Phase 2 without changing the component API much |
| Validation | Zod | request validation at the API boundary |

## 3. Database schema

`prisma/schema.prisma` models the full system up front (Phase 1–4) so later phases don't require
re-architecture — but **only the Phase 1 tables are read/written by the current UI.** Everything
else (Order, Payment, Shipment, Design/DesignSide persisted to a user account, Promotion, …)
exists as schema, ready for Phase 2+.

Entity groups:

- **Identity** — `User`, `Customer` (role: CUSTOMER/ADMIN/STAFF/PRODUCTION/SUPER_ADMIN; customer
  type: RETAIL/COMMUNITY/CORPORATE/RESELLER)
- **Catalog** — `Category`, `Product`, `Color`, `Size`, `ProductVariant` (product × color × size),
  `ProductImage`
- **Designer assets** — `Mockup` (product × color × side → image, admin-editable), `PrintableArea`
  (product × side → x/y/width/height, admin-configurable, never hard-coded)
- **Printing & pricing** — `PrintingMethod`, `ProductPrintingMethod`, `PricingRule` (method × side
  → price), `QuantityTier` (qty range → discount), `CustomerTypePrice` (product × customer type →
  price override), `Promotion`
- **Designer persistence** — `Design`, `DesignSide` (canvas JSON per side), `DesignObject`
  (normalized per-object records for future server-side analytics/validation), `Template`
- **Cart & orders** — `Cart`/`CartItem`, `Order`/`OrderItem`, `Payment`, `Shipment`
- **Inventory** — `Inventory` (available/reserved/sold/damaged per variant), `InventoryTransaction`
  (audit trail)

SQLite has no native enum type, so status/role/type fields are `String`, constrained by the zod
schemas and constants in `src/lib/constants.ts` rather than the database. Swapping to Postgres in
production can optionally promote these to real `enum` types later without changing application
code.

## 4. Folder structure

```
prisma/
  schema.prisma        full data model (§3)
  seed.ts               seed script — see §9
src/
  app/                  routes (App Router)
    page.tsx             homepage
    produk/              catalog (+ [category], + [category]/[product])
    design/              designer picker (+ [product] = the editor)
    cart/                 cart
    about/ contact/ help/ content pages
    api/pricing/          pricing engine route handler
  components/
    ui/                  design-system primitives (Button, Card, Badge, Input, …)
    layout/              Header, Footer, cart indicator
    product/              ProductCard, ProductDetail, catalog filters/results, QuantitySelector
    designer/              DesignCanvas (CanvasStage), DesignToolbar, LayerPanel, PropertiesPanel,
                            OrderPanel, SideTabs, the useDesignerCanvas hook + orchestrating
                            Designer component
  lib/
    prisma.ts             Prisma client singleton
    catalog.ts             product/category query layer
    pricing.ts              pure pricing calculation (unit-testable, no DB import)
    pricing-client.ts        client helper that calls /api/pricing
    validation.ts             zod schemas
    cart-store.ts              Zustand cart store
    constants.ts                 shared "enum" constants + formatIDR
    design-types.ts               designer domain types
    designer/                     history stack, bounds/blur-detection helpers
    placeholder-art.ts             generates the seed's placeholder SVG mockups
public/placeholders/                 generated placeholder mockups/gallery images (seed output)
```

## 5. Main user flow (implemented in Phase 1)

```
Homepage → Browse catalog (search/filter/sort) → Product detail
  → [Design This Product] → Designer:
       pick color → pick side (front/back/sleeves) → add text/image/shapes
       → position/resize/rotate → pick printing method → pick quantity
       → server calculates price live → [Add to Cart]
  → Cart: review items, change quantity (re-priced live), remove items
       → (Phase 2: Checkout → Payment → Order → Tracking)
```

The product detail page also supports adding a **blank** (undesigned) product straight to cart,
per spec — same server pricing path, no printing method attached.

## 6. Admin flow

Not built in Phase 1 (see roadmap, §11) — the schema and pricing engine are already
admin-configuration-ready: `PrintableArea`, `Mockup`, `PricingRule`, `QuantityTier`, and
`CustomerTypePrice` are all plain data rows, not constants in code, specifically so an
`/admin/*` CRUD UI can be layered on in Phase 3 without touching the storefront or designer.

## 7. Designer architecture

- **Canvas**: a fixed 600×700 logical coordinate space (`CANVAS_WIDTH`/`CANVAS_HEIGHT` in
  `design-types.ts`) shared by the mockup image, the `PrintableArea` guide overlay, and the
  Fabric.js canvas — so DB-configured printable-area rectangles line up with canvas objects with
  no unit conversion. Responsive sizing is a CSS `transform: scale()` on the whole stack (mockup +
  guide + canvas together), computed from the container's width via `ResizeObserver`, and doubles
  as the zoom control — this keeps pointer coordinates correct at any display size (fabric
  compensates using the element's bounding rect) without touching Fabric's own zoom/viewport.
- **Per-side state**: each side (`FRONT`/`BACK`/`LEFT_SLEEVE`/`RIGHT_SLEEVE`) keeps its own
  Fabric `canvas.toJSON()` snapshot in memory; switching sides exports the outgoing side and loads
  the incoming one. Undo/redo is a snapshot stack scoped to the side currently being edited.
- **Validation**: live checks run on every canvas mutation — objects outside the printable area
  ("Part of your design is outside the printable area"), and a resolution heuristic that flags an
  image scaled up more than ~1.4× its native pixel size ("Your design may appear blurry when
  printed"). Upload is validated for file type (PNG/JPG/SVG) and a 15MB size cap before it ever
  reaches the canvas.
- **What's deferred to Phase 3** (marked as such rather than half-built): image crop, curved
  text, and the template gallery (`Template` table exists; no browse/apply UI yet).

## 8. Pricing architecture

`src/lib/pricing.ts` exports a pure `calculatePrice()` function (no DB import, easy to unit test)
that implements the spec's formula:

```
unit price  = productPrice(customerType) + Σ printPrice(method, side) for each printed side
            → apply the matching QuantityTier (percentage discount, or a tier-defined fixed price)
subtotal    = unit price × quantity
```

`POST /api/pricing` (`src/app/api/pricing/route.ts`) is the only place this ever runs for real:
it loads the product/printing method/quantity tiers from the database, validates the request with
zod, and returns the breakdown. The designer, product detail page, and cart all call this endpoint
— none of them compute or trust a client-side price. `PricingError` is thrown for the business
cases the spec calls out (below minimum quantity, printing method not enabled for this product,
side not configured for this method, no side selected).

## 9. Seed data

`pnpm db:seed` (also runs automatically after `prisma migrate dev` via the `prisma.seed` field in
`package.json`) creates:

- 5 products (Combed 24s T-Shirt, Oversize T-Shirt, Polo Shirt, Hoodie, Jacket) across 8 storefront
  categories (3 — Kids/Sport/Headwear — are intentionally seeded empty to exercise the catalog's
  real empty state rather than being faked with products that don't exist yet)
- 5 colors × 5 sizes → variants + per-variant `Inventory` rows
- 4 printing methods (DTF, Screen Printing, Embroidery, Sublimation) with per-side pricing rules
- 5 global quantity tiers (1–9 / 10–24 / 25–49 / 50–99 / 100+)
- Per-product `CustomerTypePrice` overrides for RESELLER/CORPORATE/COMMUNITY
- Product-appropriate `PrintableArea` rects per side
- Generated placeholder mockup + gallery SVGs (`src/lib/placeholder-art.ts`) — every single one is
  watermarked "MOCKERZ PLACEHOLDER MOCKUP" in the image itself, so nothing generated here could be
  mistaken for real product photography.

## 10. Running it locally

```bash
pnpm install
pnpm db:migrate   # applies prisma/migrations, or `prisma migrate dev` for a fresh migration
pnpm db:seed       # idempotent — safe to re-run, it clears and reseeds
pnpm dev
```

`pnpm build` runs a production build; `pnpm lint` runs ESLint (including the React Compiler
hooks rules that ship with `eslint-config-next` 16).

## 11. Roadmap (Phase 2 – 4)

Phase 1 (this build) deliberately stops before anything that would otherwise have to be faked.
What's next, in the order the master spec prioritizes it:

**Phase 2** — Authentication (roles already modeled: CUSTOMER/ADMIN/STAFF/PRODUCTION/SUPER_ADMIN),
saved designs tied to an account (`Design`/`DesignSide` already modeled — Phase 1 keeps design
JSON in the client-side cart item instead, since there's no account to own it yet), checkout
(shipping form, gateway-ready `Payment` model — provider field, not locked to one vendor), order
creation + status tracking (`Order`/`OrderItem`/`Shipment`, the NEW → … → COMPLETED status machine
is modeled), and the first `/admin` screens (orders + dashboard).

**Phase 3** — Template gallery (`Template` table exists, no UI yet), remaining admin CRUD
(products, categories, printable areas, mockups, pricing rules, quantity tiers), inventory
management UI on top of the existing `Inventory`/`InventoryTransaction` tables, image crop and
curved text in the designer.

**Phase 4** — Production/Accurate/n8n/WhatsApp-automation/shipping-API/payment-gateway
integrations, via an adapter/service-layer boundary rather than hard dependencies (e.g.
`Payment.provider` is already a plain string, not an enum locked to one gateway).

## 12. Design system

A small, original design system lives in `src/components/ui` and `src/app/globals.css`: an
ink/paper palette (`--color-ink`, `--color-paper`) with a single high-energy accent
(`--color-accent`, a print-culture orange) rather than a generic AI-purple gradient, `Space
Grotesk` for display headings paired with `Inter` for body text, and a consistent
button/card/badge/input vocabulary reused across every page instead of one-off styles.

## 13. ERP produksi (`/erp`)

Aplikasi internal untuk alur produksi, dari data order sampai JO dicocokkan Accounting. Terpisah
dari tampilan toko: layout, akun (`Staff`), dan sesi sendiri. Antarmukanya berbahasa Indonesia.

**Alur.** Data order → Diterima Leader → Desain dan Gudang → Cetak DTF → Press & sablon → QC &
packing → Serah terima → Dicocokkan Accounting. Rute mengikuti cara pengerjaan (DTF, sablon manual,
kaos polos, vendor) dan ditulis di satu tempat: `src/lib/erp/workflow.ts`. Penerima memaraf, lalu
tanggung jawab pindah kepadanya; tahap berikutnya terkunci sampai tahap sebelumnya selesai.

**Nomor JO** sama persis dengan nomor SO di Accurate, atau nomor Faktur bila order tidak punya SO.
Satu dokumen hanya boleh punya satu JO. JO dari SO mendapat nomor fakturnya saat ditutup
Accounting, dan keduanya bisa dicari di `/erp/jo`.

**File desain** (PNG, JPG, WebP, TIFF, PDF, maksimal 50 MB) diunggah Sales selama memegang data
order atau Designer selama memegang tahap Desain, lalu terkunci. File disimpan di `ERP_UPLOAD_DIR`,
di luar folder publik, dan hanya dilayani `/erp/berkas/[id]` setelah pemeriksaan akses.

**Hak akses.** `src/lib/erp/roles.ts` adalah satu-satunya sumber izin, dan `/erp/akses`
menampilkannya apa adanya. Setiap halaman memeriksa izin lewat `requirePage()`, setiap fungsi di
`src/lib/erp/service/` memeriksanya lagi sebelum menulis data.

| Lokasi | Isi |
|---|---|
| `src/lib/erp/service/` | Aturan bisnis dan transaksi database |
| `src/lib/erp/totals.ts` | Nilai order, sisa produksi, syarat penyerahan |
| `src/lib/erp/settings.ts` | Standar dan target, bisa diubah Direktur di `/erp/standar` |
| `src/app/erp/actions.ts` | Server action, hanya meneruskan ke service |
| `tests/erp/` | Tes alur dan hak akses (`pnpm test:erp`, memakai database sementara) |

**Menjalankan pertama kali**

```bash
cp .env.example .env     # isi ERP_ADMIN_USERNAME, ERP_ADMIN_NAME, ERP_ADMIN_PASSWORD
pnpm install && pnpm db:migrate
pnpm db:seed:erp         # mesin DTF dan akun Direktur pertama
pnpm dev                 # buka http://localhost:3000/erp
```

Akun lain dibuat Human Capital atau Direktur di `/erp/pengguna`. Untuk mencoba dengan data fiktif,
isi `ERP_DEMO_PASSWORD` lalu jalankan `pnpm db:seed:erp --demo` pada database kosong; satu akun
dibuat untuk tiap peran (`demo.leader`, `demo.gudang`, dan seterusnya).

**Sebelum dipakai sungguhan**

- Pindah ke Postgres (ganti `provider` di `prisma/schema.prisma`, buat ulang migrasi) dan pasang
  backup harian. SQLite hanya untuk pengembangan. Pencarian di `/erp/jo` akan membedakan huruf besar
  di Postgres sampai ditambah `mode: "insensitive"`.
- Arahkan `ERP_UPLOAD_DIR` ke folder tetap di server dan backup bersama database. Hosting tanpa disk
  tetap (serverless) akan kehilangan file desain. Batas unggah di reverse proxy minimal 50 MB.
- Jalankan lewat HTTPS. Cookie sesi tidak dikirim lewat HTTP biasa di mode produksi.
- Isi master barang dan stok awal. Kaos tidak bisa keluar untuk JO bila stoknya belum tercatat.
- Siapkan minimal dua operator press per shift, karena yang mengerjakan JO tidak boleh memeriksanya.
