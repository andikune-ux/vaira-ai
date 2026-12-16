import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("branding and API health", () => {
  it("preserves the original app title in the Expo configuration", () => {
    const config = readFileSync("app.config.ts", "utf8");
    expect(config).toContain('appName: "V A I R A  A I"');
  });

  it.skipIf(process.env.RUN_EXTERNAL_INTEGRATION_TESTS !== "1")("reaches the live health endpoint", async () => {
    const baseUrl = process.env.API_BASE_URL ?? process.env.EXPO_PUBLIC_API_BASE_URL;
    expect(baseUrl).toBeTruthy();
    const response = await fetch(new URL("/api/health", baseUrl));
    expect(response.status).toBe(200);
  });
});
