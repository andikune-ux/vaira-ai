import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useState } from "react";
import { Alert, AppState, Modal, NativeModules, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

export type ReleaseOffer = {
  version: string;
  build: number;
  abi: string;
  downloadUrl: string;
  sha256: string;
  size: number;
  headline: string;
  summary: string;
  changes: string[];
};

const RELEASE_API = "https://api.github.com/repos/andikune-ux/vaira-ai/releases/latest";
const RELEASE_FEED = "https://raw.githubusercontent.com/andikune-ux/vaira-ai/update-feed/latest.json";
const RELEASE_CACHE_KEY = "vaira:github-latest-release";
const RELEASE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
type NativeUpdateInstaller = {
  getInstalledAbi: () => Promise<string>;
  getInstalledBuild: () => Promise<number>;
  downloadAndInstall: (url: string, version: string, build: number, abi: string, sha256: string, size: number) => Promise<number>;
};

export async function downloadAndInstallRelease(offer: ReleaseOffer): Promise<void> {
  if (Platform.OS !== "android") {
    await WebBrowser.openBrowserAsync(offer.downloadUrl);
    return;
  }
  const installer = NativeModules.VairaUpdateInstaller as NativeUpdateInstaller | undefined;
  if (!installer?.downloadAndInstall) throw new Error("Modul pemasang APK belum tersedia. Pasang build Android VAIRA AI terbaru terlebih dahulu.");
  await installer.downloadAndInstall(offer.downloadUrl, offer.version, offer.build, offer.abi, offer.sha256, offer.size);
}

export function isOlderVersion(current: string, latest: string) {
  const currentParts = current.split(".").map((part) => Number(part) || 0);
  const latestParts = latest.split(".").map((part) => Number(part) || 0);
  for (let index = 0; index < Math.max(currentParts.length, latestParts.length); index += 1) {
    if ((currentParts[index] ?? 0) !== (latestParts[index] ?? 0)) return (currentParts[index] ?? 0) < (latestParts[index] ?? 0);
  }
  return false;
}

async function readCachedRelease(): Promise<ReleaseOffer | null> {
  try {
    const raw = await AsyncStorage.getItem(RELEASE_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as { savedAt?: number; offer?: ReleaseOffer };
    if (!cached.savedAt || Date.now() - cached.savedAt > RELEASE_CACHE_TTL_MS ||
      !cached.offer?.version || !cached.offer.downloadUrl || !cached.offer.sha256 || !cached.offer.abi) return null;
    return cached.offer;
  } catch {
    return null;
  }
}

function buildCode(version: string): number {
  const parts = version.split(".").map((part) => Number(part));
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !Number.isInteger(part) || part < 0 || part >= 1000)) {
    throw new Error("Format versi GitHub Release tidak valid.");
  }
  return parts.reduce((code, part) => code * 1000 + part, 0);
}

export async function isReleaseNewer(currentVersion: string, offer: ReleaseOffer): Promise<boolean> {
  if (isOlderVersion(currentVersion, offer.version)) return true;
  if (isOlderVersion(offer.version, currentVersion)) return false;
  if (Platform.OS !== "android") return false;
  const installer = NativeModules.VairaUpdateInstaller as NativeUpdateInstaller | undefined;
  if (!installer?.getInstalledBuild) return false;
  return offer.build > await installer.getInstalledBuild();
}

async function installedAbi(): Promise<string> {
  if (Platform.OS !== "android") throw new Error("Pemeriksaan varian APK hanya tersedia pada Android.");
  const installer = NativeModules.VairaUpdateInstaller as NativeUpdateInstaller | undefined;
  if (!installer?.getInstalledAbi) throw new Error("ABI APK VAIRA AI terpasang tidak dapat dibaca. Pemilihan APK dihentikan.");
  const abi = await installer.getInstalledAbi();
  if (abi !== "arm64-v8a" && abi !== "armeabi-v7a") throw new Error("ABI APK terpasang tidak didukung. Pemilihan APK dihentikan.");
  return abi;
}

async function fetchReleaseMetadata(url: string, accept: string): Promise<any> {
  const response = await fetch(url, { headers: { Accept: accept, "User-Agent": "VAIRA-AI-Updater", "X-GitHub-Api-Version": "2022-11-28" } });
  const body = await response.text();
  if (!response.ok) {
    const details = [
      response.headers.get("x-ratelimit-remaining") ? `rate-limit-remaining=${response.headers.get("x-ratelimit-remaining")}` : "",
      response.headers.get("x-ratelimit-reset") ? `rate-limit-reset=${response.headers.get("x-ratelimit-reset")}` : "",
      response.headers.get("retry-after") ? `retry-after=${response.headers.get("retry-after")}` : "",
      response.headers.get("x-github-request-id") ? `request-id=${response.headers.get("x-github-request-id")}` : "",
    ].filter(Boolean).join(", ");
    throw new Error(`HTTP ${response.status}${details ? ` (${details})` : ""}${body ? `: ${body.slice(0, 900)}` : ""}`);
  }
  return JSON.parse(body);
}

function parseRelease(release: any, abi: string): ReleaseOffer {
  if (release?.draft || release?.prerelease) throw new Error("Rilis terbaru belum dipublikasikan secara stabil.");
  const tag = String(release?.tag_name ?? "");
  const tagMatch = tag.match(/^v?(\d+(?:\.\d+){1,2})(?:-build\.(\d+))?$/i);
  if (!tagMatch) throw new Error("Tag rilis VAIRA AI tidak valid.");
  const version = tagMatch[1];
  const runNumber = Number(tagMatch[2]) || 0;
  const build = Number(release?.build) || buildCode(version) * 1000 + runNumber;
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const asset = assets.find((item: any) => item?.name === `app-${abi}-release.apk`);
  if (!asset) throw new Error(`Rilis tidak menyediakan APK untuk ABI ${abi}.`);
  const downloadUrl = String(asset.browser_download_url ?? "");
  const sha256 = String(asset.digest ?? "").replace(/^sha256:/i, "").toLowerCase();
  const size = Number(asset.size);
  if (!/^https:\/\/github\.com\/andikune-ux\/vaira-ai\/releases\/download\//.test(downloadUrl) ||
      !/^[0-9a-f]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size <= 0) {
    throw new Error("URL, checksum SHA-256, atau ukuran APK pada metadata rilis tidak valid.");
  }
  const body = String(release.body ?? "");
  const changes = body.split(/\r?\n/).map((line: string) => line.replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean).slice(0, 30);
  return {
    version, build, abi, downloadUrl, sha256, size,
    headline: String(release.name ?? `V A I R A  A I ${version}`),
    summary: changes.slice(0, 2).join(" ") || "Pembaruan V A I R A  A I tersedia.",
    changes: changes.length ? changes : ["APK terbaru tersedia melalui GitHub Releases."],
  };
}

export async function fetchLatestRelease(): Promise<ReleaseOffer> {
  const abi = await installedAbi();
  let apiError = "";
  try {
    const release = await fetchReleaseMetadata(RELEASE_API, "application/vnd.github+json");
    const offer = parseRelease(release, abi);
    await AsyncStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), offer }));
    return offer;
  } catch (error) {
    apiError = error instanceof Error ? error.message : String(error);
  }
  try {
    const release = await fetchReleaseMetadata(RELEASE_FEED, "application/json");
    const offer = parseRelease(release, abi);
    await AsyncStorage.setItem(RELEASE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), offer }));
    return offer;
  } catch (feedError) {
    const cached = await readCachedRelease();
    if (cached?.abi === abi) return cached;
    const feedMessage = feedError instanceof Error ? feedError.message : String(feedError);
    throw new Error(`Sumber rilis utama gagal: ${apiError}. Feed cadangan gagal: ${feedMessage}. Belum ada metadata cache yang cocok untuk ABI ${abi}.`);
  }
}

export function AppUpdatePrompt() {
  const currentVersion = Constants.expoConfig?.version ?? "1.0.0";
  const [release, setRelease] = useState<ReleaseOffer | null>(null);
  const [visible, setVisible] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const skipKey = useMemo(() => release ? `vaira:skipped-update:${release.version}:${release.build}` : "", [release?.version, release?.build]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const cached = await readCachedRelease();
      if (active && cached) setRelease(cached);
      try {
        const latest = await fetchLatestRelease();
        if (active) setRelease(latest);
      } catch {
        // Gunakan cache segar jika GitHub sedang tidak dapat dijangkau.
      }
    };
    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!release || !skipKey) {
      setVisible(false);
      return;
    }
    let active = true;
    void isReleaseNewer(currentVersion, release).then((available) => {
      if (!active || !available) { if (active) setVisible(false); return; }
      return AsyncStorage.getItem(skipKey).then((value) => { if (active) setVisible(!value); });
    }).catch(() => { if (active) setVisible(false); });
    return () => { active = false; };
  }, [currentVersion, release, skipKey]);

  const skip = async () => {
    if (skipKey) await AsyncStorage.setItem(skipKey, "1");
    setVisible(false);
  };
  const update = async () => {
    if (!release?.downloadUrl || downloading) return;
    setDownloading(true);
    try {
      await downloadAndInstallRelease(release);
      Alert.alert("Unduhan dimulai", "APK VAIRA AI sedang diunduh. Setelah selesai, Android akan membuka pemasang aplikasi.");
    } catch (error) {
      Alert.alert("Pembaruan belum dapat dipasang", error instanceof Error ? error.message : "Periksa koneksi dan izin pemasangan aplikasi, lalu coba kembali.");
    } finally {
      setDownloading(false);
    }
  };

  if (!release) return null;

  return <><Modal visible={visible} transparent animationType="fade" onRequestClose={() => { void skip(); }}><View style={styles.backdrop}><View style={styles.card}><Text style={styles.eyebrow}>PEMBARUAN TERSEDIA</Text><Text style={styles.title}>V A I R A  A I {release.version}</Text><Text style={styles.description}>{release.summary}</Text><View style={styles.changeList}>{release.changes.slice(0, 4).map((change) => <View key={change} style={styles.changeRow}><Text style={styles.bullet}>-</Text><Text numberOfLines={2} style={styles.changeText}>{change}</Text></View>)}</View><Pressable onPress={() => setDetailsOpen(true)} style={styles.detailButton}><Text style={styles.detailButtonText}>Lihat selengkapnya</Text></Pressable><View style={styles.actions}><Pressable onPress={() => { void skip(); }} style={styles.skip}><Text style={styles.skipText}>Skip</Text></Pressable><Pressable onPress={() => { void update(); }} disabled={downloading} style={[styles.update, downloading && { opacity: 0.65 }]}><Text style={styles.updateText}>{downloading ? "Memulai…" : "Download & Install"}</Text></Pressable></View></View></View></Modal><Modal visible={detailsOpen} transparent animationType="slide" onRequestClose={() => setDetailsOpen(false)}><View style={styles.backdrop}><View style={styles.detailCard}><Text style={styles.title}>Catatan pembaruan</Text><Text style={styles.description}>Perubahan pada versi {release.version}</Text><ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent}>{release.changes.map((change) => <View key={change} style={styles.changeRow}><Text style={styles.bullet}>-</Text><Text style={styles.changeText}>{change}</Text></View>)}</ScrollView><Pressable onPress={() => setDetailsOpen(false)} style={styles.update}><Text style={styles.updateText}>Kembali</Text></Pressable></View></View></Modal></>;
}

const styles = StyleSheet.create({ backdrop: { alignItems: "center", backgroundColor: "#020814B8", flex: 1, justifyContent: "center", padding: 22 }, card: { backgroundColor: "#0B1425", borderColor: "#36B7FF66", borderRadius: 18, borderWidth: 1, gap: 12, maxWidth: 460, padding: 18, width: "100%" }, detailCard: { backgroundColor: "#0B1425", borderColor: "#36B7FF66", borderRadius: 18, borderWidth: 1, gap: 12, maxHeight: "76%", maxWidth: 460, padding: 18, width: "100%" }, eyebrow: { color: "#36B7FF", fontSize: 10, fontWeight: "900", letterSpacing: 1 }, title: { color: "#F1F6FF", fontSize: 20, fontWeight: "900" }, description: { color: "#A6B9D3", fontSize: 12, lineHeight: 18 }, changeList: { gap: 7 }, changeRow: { flexDirection: "row", gap: 7 }, bullet: { color: "#36B7FF", fontSize: 13, fontWeight: "900" }, changeText: { color: "#DCE8F8", flex: 1, fontSize: 11, lineHeight: 16 }, detailButton: { alignSelf: "flex-start", paddingVertical: 3 }, detailButtonText: { color: "#8DEBFF", fontSize: 11, fontWeight: "900" }, actions: { flexDirection: "row", gap: 9, justifyContent: "flex-end", marginTop: 2 }, skip: { alignItems: "center", borderColor: "#5F738F", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 42, minWidth: 82, paddingHorizontal: 14 }, skipText: { color: "#B7C8DF", fontSize: 12, fontWeight: "900" }, update: { alignItems: "center", backgroundColor: "#36B7FF", borderRadius: 10, justifyContent: "center", minHeight: 42, minWidth: 92, paddingHorizontal: 14 }, updateText: { color: "#FFFFFF", fontSize: 12, fontWeight: "900" }, detailScroll: { maxHeight: 360 }, detailScrollContent: { gap: 9, paddingBottom: 6 } });
