import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("pembaruan aplikasi melalui GitHub Releases", () => {
  it("memeriksa rilis publik terbaru dari repository VAIRA AI", () => {
    const prompt = read("components/app-update-prompt.tsx");
    expect(prompt).toContain("https://github.com/andikune-ux/vaira-ai/releases/latest");
    expect(prompt).not.toContain("api.github.com");
    expect(prompt).toContain("fetchReleaseFromWeb");
    expect(prompt).toContain("/releases/expanded_assets/");
    expect(prompt).toContain("releases\\/download");
    expect(prompt).toContain(".apk");
    expect(prompt).not.toContain("trpc.appUpdate.latest.useQuery");
    expect(prompt).not.toContain("manus.space/download");
  });

  it("menyimpan cache GitHub sementara dan mempertahankan Skip per versi", () => {
    const prompt = read("components/app-update-prompt.tsx");
    expect(prompt).toContain("RELEASE_CACHE_TTL_MS");
    expect(prompt).toContain("vaira:github-latest-release");
    expect(prompt).toContain("vaira:skipped-update:");
    expect(prompt).toContain("downloadAndInstallRelease(release)");
    expect(prompt).toContain("AppState.addEventListener");
  });

  it("mengirim URL APK rilis ke pemasang native dan menyediakan pengecekan manual", () => {
    const prompt = read("components/app-update-prompt.tsx");
    const settings = read("app/settings.tsx");
    expect(prompt).toContain("installer.downloadAndInstall(offer.downloadUrl, offer.version)");
    expect(settings).toContain("fetchLatestRelease, isOlderVersion");
    expect(settings).toContain('label="Cek update terbaru"');
    expect(settings).toContain("downloadAndInstallRelease(githubRelease)");
    expect(settings).toContain("Download & Install");
  });

  it("menyediakan pemasang APK native Android dan receiver unduhan", () => {
    const module = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateModule.kt");
    const receiver = read("android/app/src/main/java/dev/andikune/vairaio/VairaUpdateReceiver.kt");
    const manifest = read("android/app/src/main/AndroidManifest.xml");
    expect(module).toContain("DownloadManager");
    expect(module).toContain("canRequestPackageInstalls");
    expect(receiver).toContain("ACTION_DOWNLOAD_COMPLETE");
    expect(receiver).toContain("application/vnd.android.package-archive");
    expect(manifest).toContain("REQUEST_INSTALL_PACKAGES");
  });

  it("menggunakan versi aplikasi yang sama untuk Expo dan native Android", () => {
    const config = read("app.config.ts");
    const gradle = read("android/app/build.gradle");
    expect(config).toContain('version: process.env.APP_VERSION ?? "1.0.37"');
    expect(gradle).toContain('System.getenv("APP_VERSION") ?: "1.0.37"');
    expect(gradle).toContain("versionCode appVersionCode");
  });
});
