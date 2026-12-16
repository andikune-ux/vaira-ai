import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");
describe("mekanisme update VAIRA AI mengikuti iOCLOUD", () => {
  it("menggunakan API Releases dan feed fallback", () => {
    const p = read("components/app-update-prompt.tsx");
    expect(p).toContain("https://api.github.com/repos/andikune-ux/vaira-ai/releases/latest");
    expect(p).toContain("https://raw.githubusercontent.com/andikune-ux/vaira-ai/update-feed/latest.json");
    expect(p).toContain("RELEASE_CACHE_TTL_MS");
    expect(p).not.toContain("/releases/expanded_assets/");
  });
  it("memilih APK berdasarkan ABI APK terpasang, bukan kemampuan perangkat", () => {
    const p = read("components/app-update-prompt.tsx");
    const m = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateModule.kt");
    expect(p).toContain("getInstalledAbi");
    expect(p).toContain("app-${abi}-release.apk");
    expect(m).toContain("applicationInfo.sourceDir");
    expect(m).toContain("splitSourceDirs");
    expect(m).toContain("Never infer");
    expect(m).toContain("UPDATE_ABI_UNKNOWN");
  });
  it("mendeteksi build baru meskipun versionName sama", () => {
    const p = read("components/app-update-prompt.tsx");
    expect(p).toContain("isReleaseNewer");
    expect(p).toContain("getInstalledBuild");
    expect(p).toContain("-build\\.");
  });
  it("memvalidasi checksum, ukuran, package, build, ABI, dan sertifikat sebelum install", () => {
    const m = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateModule.kt");
    const r = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateReceiver.kt");
    for (const term of ["expected_sha256", "expected_size", "expected_build", "expected_abi"]) expect(m).toContain(term);
    for (const term of ["Checksum SHA-256 tidak cocok", "Package ID APK tidak cocok", "Nomor build APK tidak cocok", "APK bukan varian", "Sertifikat APK berbeda"]) expect(r).toContain(term);
  });
  it("membangun dua APK ABI dan menerbitkan feed setelah rilis tervalidasi", () => {
    const g = read("android/app/build.gradle"), ci = read(".github/workflows/android-ci.yml"), rel = read(".github/workflows/publish-release.yml");
    expect(g).toContain("include 'arm64-v8a', 'armeabi-v7a'");
    expect(g).toContain("appVersionCode * 1000 + appBuildNumber");
    expect(ci).toContain("app-$ABI-release.apk");
    expect(ci).toContain("app-*-release.apk");
    expect(rel).toContain("app-arm64-v8a-release.apk");
    expect(rel).toContain("app-armeabi-v7a-release.apk");
    expect(rel).toContain("update-feed");
    expect(rel).toContain("latest.json");
    expect(rel).toContain("sha256:");
    expect(rel).toContain('v${VERSION}-build.${RUN_NUMBER}');
  });
  it("mempertahankan pengecekan manual dan receiver pemasang", () => {
    const p = read("components/app-update-prompt.tsx"), settings = read("app/settings.tsx"), manifest = read("android/app/src/main/AndroidManifest.xml");
    expect(p).toContain("installer.downloadAndInstall(offer.downloadUrl, offer.version, offer.build, offer.abi, offer.sha256, offer.size)");
    expect(settings).toContain("fetchLatestRelease, isReleaseNewer");
    expect(settings).toContain('label="Cek update terbaru"');
    expect(settings).toContain("downloadAndInstallRelease(githubRelease)");
    expect(manifest).toContain(".VairaUpdateReceiver");
    expect(manifest).toContain("REQUEST_INSTALL_PACKAGES");
  });
});
