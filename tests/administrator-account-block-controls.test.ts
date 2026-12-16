import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("kontrol blokir pengguna di menu admin", () => {
  it("menampilkan blokir dan buka blokir pada daftar akun", () => {
    const screen = read("app/administrator-accounts.tsx");
    expect(screen).toContain("const changeStatus =");
    expect(screen).toContain('changeStatus(account, "blocked"');
    expect(screen).toContain('changeStatus(account, "active"');
    expect(screen).toContain("Blokir pengguna");
    expect(screen).toContain("Buka blokir pengguna");
    expect(screen).toContain("seluruh sesi login aktifnya dicabut");
  });

  it("menggunakan endpoint administrator yang mencabut sesi untuk status terblokir", () => {
    const router = read("server/routers.ts");
    expect(router).toContain('input.status === "disabled" || input.status === "blocked"');
    expect(router).toContain("db.revokeManualAccountSessions(account.id)");
  });
});
