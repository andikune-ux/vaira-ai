import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("mekanisme update VAIRA AI mengikuti iOCLOUD", () => {
  it("menggunakan GitHub Releases API dan feed publik cadangan", () => {
    const prompt = read("components/app-update-prompt.tsx");
    expect(prompt).toContain("https://api.github.com/repos/andikune-ux/vaira-ai/releases/latest");
    expect(prompt).toContain("https://raw.githubusercontent.com/andikune-ux/vaira-ai/update-feed/latest.json");
    expect(prompt).toContain("fetchReleaseMetadata");
    expect(prompt).toContain("RELEASE_CACHE_TTL_MS");
    expect(prompt).toContain("readCachedRelease");
    expect(prompt).not.toContain("/releases/expanded_assets/");
    expect(prompt).not.toContain("fetchReleaseFromWeb");
  });

  it("memilih varian yang sama dengan ABI APK yang terpasang", () => {
    const prompt = read("components/app-update-prompt.tsx");
    const module = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateModule.kt");
    expect(prompt).toContain("getInstalledAbi");
    expect(prompt).toContain("app-${abi}-release.apk");
    expect(module).toContain("applicationInfo.sourceDir");
    expect(module).toContain("splitSourceDirs");
    expect(module).toContain("Never infer");
    expect(module).toContain("UPDATE_ABI_UNKNOWN");
  });

  it("memvalidasi checksum, ukuran, package, build, ABI, dan sertifikat sebelum instalasi", () => {
    const module = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateModule.kt");
    const receiver = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateReceiver.kt");
    expect(module).toContain("expected_sha256");
    expect(module).toContain("expected_size");
    expect(module).toContain("expected_build");
    expect(module).toContain("expected_abi");
    expect(receiver).toContain("Checksum SHA-256 tidak cocok");
    expect(receiver).toContain("Package ID APK tidak cocok");
    expect(receiver).toContain("Nomor build APK tidak cocok");
    expect(receiver).toContain("APK bukan varian");
    expect(receiver).toContain("Sertifikat APK berbeda");
  });

  it("membangun dan menerbitkan dua APK ABI serta feed setelah rilis tervalidasi", () => {
    const gradle = read("android/app/build.gradle");
    const ci = read(".github/workflows/android-ci.yml");
    const release = read(".github/workflows/publish-release.yml");
    expect(gradle).toContain("include 'arm64-v8a', 'armeabi-v7a'");
    expect(ci).toContain("app-$ABI-release.apk");
    expect(ci).toContain("app-*-release.apk");
    expect(release).toContain("app-arm64-v8a-release.apk");
    expect(release).toContain("app-armeabi-v7a-release.apk");
    expect(release).toContain("update-feed");
    expect(release).toContain("latest.json");
    expect(release).toContain("sha256:");
  });

  it("tetap menggunakan pemasang native dan mempertahankan pemeriksaan manual", () => {
    const prompt = read("components/app-update-prompt.tsx");
    const settings = read("app/settings.tsx");
    const manifest = read("android/app/src/main/AndroidManifest.xml");
    expect(prompt).toContain("installer.downloadAndInstall(offer.downloadUrl, offer.version, offer.build, offer.abi, offer.sha256, offer.size)");
    expect(settings).toContain("fetchLatestRelease, isOlderVersion");
    expect(settings).toContain('label="Cek update terbaru"');
    expect(settings).toContain("downloadAndInstallRelease(githubRelease)");
    expect(manifest).toContain(".VairaUpdateReceiver");
    expect(manifest).toContain("REQUEST_INSTALL_PACKAGES");
  });
});
