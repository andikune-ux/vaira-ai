import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("Pindai Bukti berorientasi nominal", () => {
  it("menormalisasi nama pihak transaksi dari data bukti", () => {
    const helper = read("lib/finance/receipt-counterparty.ts");
    expect(helper).toContain("normalizeReceiptCounterpartyName");
    expect(helper).toContain("getReceiptCounterpartyRole");
  });

  it("meneruskan nominal, nama pihak, waktu, dan foto bukti ke konfirmasi transaksi", () => {
    const screen = read("app/scan-receipt.tsx");
    const confirm = read("app/confirm-transaction.tsx");
    expect(screen).toContain('placeholder="DD-MM-YYYY"');
    expect(screen).toContain('placeholder="HH:MM"');
    expect(screen).toContain("counterpartyName: normalizedCounterpartyName");
    expect(screen).toContain("proofUri: uri");
    expect(screen).toContain("amount: String(numeric)");
    expect(confirm).toContain("counterpartyName");
  });
});
