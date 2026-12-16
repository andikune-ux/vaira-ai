package dev.andikune.vairaio

import android.app.DownloadManager
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.util.zip.ZipFile

class VairaUpdateModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "VairaUpdateInstaller"

  @ReactMethod
  fun getInstalledBuild(promise: Promise) {
    try {
      val info = context.packageManager.getPackageInfo(context.packageName, 0)
      val build = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else {
        @Suppress("DEPRECATION") info.versionCode.toLong()
      }
      promise.resolve(build.toDouble())
    } catch (error: Exception) {
      promise.reject("UPDATE_BUILD_FAILED", error.message ?: "Gagal membaca build terpasang.", error)
    }
  }

  @ReactMethod
  fun getInstalledAbi(promise: Promise) {
    try {
      val apkPaths = buildList {
        add(context.applicationInfo.sourceDir)
        context.applicationInfo.splitSourceDirs?.let { addAll(it) }
      }.distinct()
      // Never infer the installed APK ABI from device or process bitness.
      val abis = apkPaths.flatMap { path ->
        runCatching {
          ZipFile(path).use { zip ->
            zip.entries().asSequence().mapNotNull { entry ->
              when {
                entry.name.startsWith("lib/arm64-v8a/") && entry.name.endsWith(".so") -> "arm64-v8a"
                entry.name.startsWith("lib/armeabi-v7a/") && entry.name.endsWith(".so") -> "armeabi-v7a"
                else -> null
              }
            }.toList()
          }
        }.getOrDefault(emptyList())
      }.toSet()
      if (abis.size == 1) {
        promise.resolve(abis.first())
        return
      }
      val nativePath = File(context.applicationInfo.nativeLibraryDir.orEmpty()).absolutePath.lowercase()
      val fallback = when {
        nativePath.contains("/arm64") || nativePath.endsWith("arm64-v8a") -> "arm64-v8a"
        nativePath.contains("/arm") || nativePath.endsWith("armeabi-v7a") -> "armeabi-v7a"
        else -> null
      }
      if (fallback != null) promise.resolve(fallback)
      else promise.reject("UPDATE_ABI_UNKNOWN", "ABI APK VAIRA AI terpasang tidak dapat dipastikan. Pemilihan APK dihentikan.")
    } catch (error: Exception) {
      promise.reject("UPDATE_ABI_FAILED", error.message ?: "Gagal membaca ABI APK terpasang.", error)
    }
  }

  @ReactMethod
  fun downloadAndInstall(url: String, version: String, build: Double, abi: String, sha256: String, size: Double, promise: Promise) {
    try {
      val uri = Uri.parse(url)
      if (uri.scheme != "https" || uri.host != "github.com" ||
        !uri.path.orEmpty().startsWith("/andikune-ux/vaira-ai/releases/download/")) {
        promise.reject("INVALID_UPDATE_URL", "Tautan APK bukan berasal dari GitHub Releases VAIRA AI.")
        return
      }
      if (abi !in setOf("arm64-v8a", "armeabi-v7a") ||
        !sha256.matches(Regex("^[0-9a-fA-F]{64}$")) || build <= 0 || size <= 0) {
        promise.reject("INVALID_UPDATE_METADATA", "Metadata ABI, build, ukuran, atau SHA-256 tidak valid.")
        return
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
        val intent = android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
        intent.data = Uri.parse("package:${context.packageName}")
        intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        promise.reject("INSTALL_PERMISSION_REQUIRED", "Izinkan pemasangan aplikasi dari sumber ini, lalu tekan Update kembali.")
        return
      }
      val request = DownloadManager.Request(uri)
        .setTitle("V A I R A  A I · v$version")
        .setDescription("Mengunduh dan memverifikasi APK $abi…")
        .setMimeType("application/vnd.android.package-archive")
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setAllowedOverMetered(true)
        .setAllowedOverRoaming(false)
        .setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, "VAIRA-AI-v$version-$abi.apk")
      val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
      val downloadId = manager.enqueue(request)
      context.getSharedPreferences("vaira_update", Context.MODE_PRIVATE).edit()
        .putLong("pending_download_id", downloadId)
        .putString("expected_sha256", sha256.lowercase())
        .putLong("expected_size", size.toLong())
        .putLong("expected_build", build.toLong())
        .putString("expected_abi", abi)
        .apply()
      promise.resolve(downloadId.toDouble())
    } catch (error: Exception) {
      promise.reject("UPDATE_DOWNLOAD_FAILED", error.message ?: "Unduhan pembaruan gagal.", error)
    }
  }
}
