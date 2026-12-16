import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (relativePath: string) => fs.readFileSync(path.join(root, relativePath), "utf8");

describe("ekspor keuangan", () => {
  it("menyediakan ekspor PDF dan Excel khusus untuk mutasi", () => {
    const exporter = read("lib/finance/report-export.ts");
    const transactions = read("app/transactions.tsx");
    expect(exporter).toContain("exportExcelTransactions");
    expect(exporter).toContain("exportPdfTransactions");
    expect(transactions).toContain("Ekspor Excel");
    expect(transactions).toContain("Ekspor PDF");
  });

  it("mengekspor laporan sesuai transaksi periode yang dipilih", () => {
    const report = read("app/report.tsx");
    expect(report).toContain("transactions: report.transactions");
    expect(report).toContain("periodLabel");
  });

  it("menyelaraskan PDF dan Excel dengan field form transaksi terbaru", () => {
    const exporter = read("lib/finance/report-export.ts");
    ["Metode Pembayaran", "Status Transfer", "Bank Pengirim", "Bank Penerima", "Nama Pengirim", "Nama Penerima", "Rekening Pengirim", "Rekening Penerima", "Referensi", "Tujuan Transaksi", "Nomor Urut", "transactionColumnWidths", "A1:U"].forEach((field) => expect(exporter).toContain(field));
  });

  it("tidak merender nama pengirim dan keterangan tambahan sebagai input terpisah di Pindai Bukti", () => {
    const scan = read("app/scan-receipt.tsx");
    expect(scan).not.toContain("Nama pengirim (opsional)");
    expect(scan).not.toContain("Keterangan tambahan (opsional)");
    expect(scan).not.toContain("Tambah nama atau keterangan lain");
  });
});

describe("wallet picker and target chicken icon", () => {
  it("uses a compact picker modal with search and manual fallback", () => {
    const source = read("app/wallets.tsx");
    expect(source).toContain("Pilih sumber dana");
    expect(source).toContain("Cari nama bank");
    expect(source).toContain("Pilih manual / isi sendiri");
    expect(source).toContain("setPickerVisible(false)");
  });

  it("maps only verified local brand assets and uses official domains for the remaining providers", () => {
    const source = read("app/wallets.tsx");
    expect(source).toContain('bca: require("@/assets/images/brands/bca-official.png")');
    expect(source).toContain('bri: require("@/assets/images/brands/bri-provider.png")');
    expect(source).toContain('bsi: require("@/assets/images/brands/bsi-provider.png")');
    expect(source).toContain("OFFICIAL_LOCAL_ASSETS");
    expect(source).toContain("OFFICIAL_DOMAINS");
    expect(source).toContain('jago: "bankjago.com"');
  });

  it("keeps the target icon in finance actions while the home status card stays focused on rotation", () => {
    const statusCard = read("components/aira-mode-status-card.tsx");
    const icon = read("components/chicken-icon.tsx");
    expect(statusCard).toContain("GestureDetector");
    expect(statusCard).not.toContain("manualNavigation");
    expect(icon).toContain("Ikon ayam VAIRA");
    expect(icon).toContain('vaira-chicken-target-transparent.webp');
    expect(icon).not.toContain('vaira-chicken-target-clean.webp');
    expect(icon).not.toContain('vaira-chicken-target.png');
  });
});

describe("target chicken icon coverage", () => {
  it("uses the shared ChickenIcon on the home target shortcut", () => {
    const home = read("app/(tabs)/index.tsx");
    expect(home).toContain('import { ChickenIcon } from "@/components/chicken-icon"');
    expect(home).toContain("chicken: true");
    expect(home).toContain("AiraModeStatusCard");
    expect(home).not.toContain('assetUri: "/manus-storage/vaira-chicken-target_e1b64891.png"');
  });
  it("uses ChickenIcon on the tab target shortcut and rute Rencana terpadu untuk formulir Target", () => {
    const plans = read("app/(tabs)/plans.tsx");
    const planForm = read("app/plan-form.tsx");
    const status = read("components/aira-mode-status-card.tsx");
    expect(plans).toContain("<ChickenIcon size={31} />");
    expect(planForm).toContain('["goal", "savings", "Target"]');
    expect(planForm).toContain('mode === "goal" ? "Target"');
    expect(status).toContain("GestureDetector");
  });
});
